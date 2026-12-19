<?php
/*  Shared setup for every API file: settings, database connection, session, JSON helpers.
    Every endpoint answers with JSON:  { "ok": true, ... }  or  { "ok": false, "error": "message" }   */

declare(strict_types=1);

ini_set('display_errors', '0');
date_default_timezone_set('Asia/Manila');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$config = file_exists(__DIR__ . '/config.local.php')
    ? require __DIR__ . '/config.local.php'
    : require __DIR__ . '/config.sample.php';

session_name('wpg_sid');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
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

/* Reads the JSON body of a POST. Requiring JSON also blocks plain cross-site form posts. */
function body(): array
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        fail('Use POST for this action.', 405);
    }
    if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
        fail('Send the request as JSON.', 415);
    }
    $data = json_decode(file_get_contents('php://input') ?: '', true);
    if (!is_array($data)) {
        fail('The request body is not valid JSON.');
    }
    return $data;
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
    $_SESSION['user'] = [
        'user_id'   => (int)$user['user_id'],
        'full_name' => $user['full_name'],
        'email'     => $user['email'],
        'phone'     => $user['phone'],
        'role'      => $user['role'],
    ];
}

const PAYMENT_METHODS = ['Credit Card', 'PayPal', 'Pay at Agency'];
