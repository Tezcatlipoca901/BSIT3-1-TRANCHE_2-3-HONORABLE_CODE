<?php
/*  Shared setup for every API file: settings, database connection, session, JSON helpers.
    Every endpoint answers with JSON:  { "ok": true, ... }  or  { "ok": false, "error": "message" }   */

declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('session.use_strict_mode', '1');
date_default_timezone_set('Asia/Manila');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$config = file_exists(__DIR__ . '/config.local.php')
    ? require __DIR__ . '/config.local.php'
    : require __DIR__ . '/config.sample.php';

$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || ((string)($_SERVER['SERVER_PORT'] ?? '') === '443');

session_name('wpg_sid');
session_set_cookie_params([
    'lifetime' => 0,
    'path'     => '/',
    'secure'   => $isHttps,
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();

/* ---------- responses ---------- */
function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode(['ok' => $status < 400] + $data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $message, int $status = 400): never
{
    respond(['error' => $message], $status);
}

/* ---------- database ---------- */
function db(): PDO
{
    static $pdo = null;
    global $config;
    if ($pdo === null) {
        try {
            $pdo = new PDO(
                "mysql:host={$config['db_host']};port={$config['db_port']};dbname={$config['db_name']};charset=utf8mb4",
                $config['db_user'],
                $config['db_pass'],
                [
                    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES   => false,
                    PDO::MYSQL_ATTR_INIT_COMMAND => "SET time_zone = '+08:00'",   // Philippine time, same as PHP
                ]
            );
        } catch (PDOException $e) {
            error_log('WaypointGO DB connect: ' . $e->getMessage());
            fail('Cannot connect to the database. Check api/config.local.php and that MySQL is running.', 500);
        }
    }
    return $pdo;
}

/* Runs a query with ? placeholders and returns the statement. */
function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

/* Turns a database error into a JSON answer. Messages raised by our own
   procedures and triggers (SQLSTATE 45000) are safe to show to the user. */
function db_error(PDOException $e): never
{
    $info = $e->errorInfo ?? [];
    if (($info[0] ?? '') === '45000' && !empty($info[2])) {
        fail($info[2], 409);
    }
    if (($info[1] ?? 0) === 1451) {
        fail('This record is still used by bookings, so it cannot be deleted. Deactivate it instead.', 409);
    }
    error_log('WaypointGO DB: ' . $e->getMessage());
    fail('Something went wrong while saving. Please try again.', 500);
}

/* ---------- request ---------- */
function action(): string
{
    return (string)($_GET['action'] ?? '');
}

/* Reads the JSON body of a POST. Requiring JSON and a CSRF token blocks cross-site requests. */
function body(): array
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        fail('Use POST for this action.', 405);
    }
    if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
        fail('Send the request as JSON.', 415);
    }
    require_csrf();
    $data = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($data)) {
        fail('The request body is not valid JSON.');
    }
    return $data;
}

/* ---------- CSRF ---------- */
function csrf_token(): string
{
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function rotate_csrf(): void
{
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}

function require_csrf(): void
{
    $sent = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    $expected = csrf_token();
    if ($sent === '' || !hash_equals($expected, $sent)) {
        respond(['error' => 'Invalid or expired security token. Please refresh and try again.', 'csrf' => $expected], 403);
    }
}

/* ---------- password & login throttling ---------- */
/* Constant-work check against a dummy bcrypt hash (cost 10) when user is missing. */
const DUMMY_BCRYPT_HASH = '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';

function verify_password_constant_time(?array $user, string $password): bool
{
    if ($password === '' || strlen($password) > 4096) {
        password_verify('invalid', DUMMY_BCRYPT_HASH);
        return false;
    }
    $hash = ($user && !empty($user['password_hash'])) ? (string)$user['password_hash'] : DUMMY_BCRYPT_HASH;
    $ok = password_verify($password, $hash);
    return ($user !== null && !empty($user['password_hash'])) && $ok;
}

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_SECS  = 900; // 15 minutes

function throttle_file(string $scope, string $identifier): string
{
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $key = hash('sha256', $scope . '|' . $ip . '|' . strtolower(trim($identifier)));
    return sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'wpg_login_' . $key . '.json';
}

function prune_attempts(array $attempts, int $now): array
{
    return array_values(array_filter($attempts, fn($t) => is_int($t) && ($now - $t) < LOGIN_WINDOW_SECS));
}

function check_login_throttle(string $scope, string $identifier): void
{
    $file = throttle_file($scope, $identifier);
    if (!is_file($file)) {
        return;
    }
    $raw = @file_get_contents($file);
    $attempts = is_string($raw) ? (json_decode($raw, true) ?: []) : [];
    $now = time();
    $recent = prune_attempts(is_array($attempts) ? $attempts : [], $now);
    if (count($recent) >= LOGIN_MAX_ATTEMPTS) {
        $retryAfter = max(1, LOGIN_WINDOW_SECS - ($now - min($recent)));
        header('Retry-After: ' . $retryAfter);
        fail('Too many failed sign-in attempts. Please wait a few minutes and try again.', 429);
    }
}

function record_login_failure(string $scope, string $identifier): void
{
    $file = throttle_file($scope, $identifier);
    $fp = @fopen($file, 'c+');
    if (!$fp) {
        return;
    }
    if (flock($fp, LOCK_EX)) {
        $raw = stream_get_contents($fp);
        $attempts = is_string($raw) ? (json_decode($raw, true) ?: []) : [];
        $now = time();
        $recent = prune_attempts(is_array($attempts) ? $attempts : [], $now);
        $recent[] = $now;
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($recent));
        fflush($fp);
        flock($fp, LOCK_UN);
    }
    fclose($fp);
}

function clear_login_failures(string $scope, string $identifier): void
{
    $file = throttle_file($scope, $identifier);
    if (is_file($file)) {
        @unlink($file);
    }
}

/* Rate limit for public forms (inquiries, sign-ups): at most $max uses per $window seconds per IP address.
   Counts this use, or stops with 429 when the limit is reached. */
function rate_limit(string $scope, int $max, int $window, string $message): void
{
    $ip   = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $file = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'wpg_rate_' . hash('sha256', $scope . '|' . $ip) . '.json';
    $fp   = @fopen($file, 'c+');
    if (!$fp) {
        return;
    }
    $now = time();
    $blocked = 0;
    if (flock($fp, LOCK_EX)) {
        $raw  = stream_get_contents($fp);
        $hits = array_values(array_filter(is_string($raw) ? (json_decode($raw, true) ?: []) : [],
                                          fn($t) => is_int($t) && $now - $t < $window));
        if (count($hits) >= $max) {
            $blocked = max(1, $window - ($now - min($hits)));
        } else {
            $hits[] = $now;
            ftruncate($fp, 0);
            rewind($fp);
            fwrite($fp, json_encode($hits));
            fflush($fp);
        }
        flock($fp, LOCK_UN);
    }
    fclose($fp);
    if ($blocked) {
        header('Retry-After: ' . $blocked);
        fail($message, 429);
    }
}

function str_in(array $in, string $key, int $max = 255): string
{
    $v = trim((string)($in[$key] ?? ''));
    return mb_substr(preg_replace('/\s+/u', ' ', $v), 0, $max);
}

function int_in(array $in, string $key): int
{
    return (int)filter_var($in[$key] ?? 0, FILTER_VALIDATE_INT, ['options' => ['default' => 0]]);
}

/* ---------- session ---------- */
function current_user(): ?array
{
    return $_SESSION['user'] ?? null;
}

function require_login(): array
{
    $u = current_user();
    if (!$u) {
        fail('Please sign in first.', 401);
    }
    return $u;
}

function require_admin(): array
{
    $u = current_user();
    if (!$u || $u['role'] !== 'admin') {
        fail('Admin sign-in required.', 401);
    }
    return $u;
}

function sign_in(array $user): void
{
    session_regenerate_id(true);
    rotate_csrf();
    $_SESSION['user'] = [
        'user_id'   => (int)$user['user_id'],
        'full_name' => $user['full_name'],
        'email'     => $user['email'],
        'phone'     => $user['phone'],
        'role'      => $user['role'],
    ];
}

function destroy_session(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires'  => time() - 42000,
            'path'     => $params['path'],
            'domain'   => $params['domain'],
            'secure'   => $params['secure'],
            'httponly' => $params['httponly'],
            'samesite' => $params['samesite'] ?? 'Lax',
        ]);
    }
    session_destroy();
}

const PAYMENT_METHODS = ['Credit Card', 'PayPal', 'Pay at Agency'];

/* Package pictures with a fallback: a database that was set up without the picture columns filled in
   (for example an old import plus a hand-made fix) still shows each nation's default artwork from assets/,
   and the admin package editor can still save. Paths are relative to the project root. */
function package_images(array $p): array
{
    $slug  = strtolower(preg_replace('/[^A-Za-z]/', '', (string)$p['nation_name']));
    $root  = dirname(__DIR__) . '/';
    $or    = fn($path, $default) => trim((string)$path) !== '' ? (string)$path : (is_file($root . $default) ? $default : '');
    return [
        'cover' => $or($p['cover_image_path'] ?? '', "assets/$slug.png"),
        'hotel' => [
            'name'    => (string)($p['hotel_name'] ?? ''),
            'image'   => $or($p['hotel_image_path'] ?? '', "assets/$slug/itinerary.jpg"),
            'caption' => trim((string)($p['hotel_caption'] ?? '')) !== '' ? (string)$p['hotel_caption'] : 'Your base for the expedition',
        ],
    ];
}
