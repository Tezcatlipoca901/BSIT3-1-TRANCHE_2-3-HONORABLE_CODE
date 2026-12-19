<?php
/*  Customer accounts.
      POST auth.php?action=register   { username, email, password }
      POST auth.php?action=login      { email, password }
      POST auth.php?action=logout
      GET  auth.php?action=me          -> { user: {...} | null }

    The ERD's users table has no username column, so the register form's
    "Username" is saved as the user's full_name.                                     */

require __DIR__ . '/_bootstrap.php';

$EMAIL_RE = '/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/';

switch (action()) {

    case 'me':
        respond(['user' => current_user()]);

    case 'register':
        $in    = body();
        $name  = str_in($in, 'username', 60);
        $email = strtolower(str_in($in, 'email', 254));
        $pass  = (string)($in['password'] ?? '');

        if ($name === '')                       fail('Please choose a username.');
        if (!preg_match($EMAIL_RE, $email))     fail('Enter a valid email address.');
        if (strlen($pass) < 8)                  fail('Password must be at least 8 characters.');

        if (q('SELECT 1 FROM users WHERE email = ?', [$email])->fetchColumn()) {
            fail('An account with this email already exists. Sign in instead.', 409);
        }
        try {
            q('INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
              [$name, $email, '', password_hash($pass, PASSWORD_DEFAULT), 'customer']);
        } catch (PDOException $e) {
            db_error($e);
        }
        $user = q('SELECT * FROM users WHERE user_id = ?', [db()->lastInsertId()])->fetch();
        sign_in($user);
        respond(['user' => current_user()], 201);

    case 'login':
        $in    = body();
        $email = strtolower(str_in($in, 'email', 254));
        $pass  = (string)($in['password'] ?? '');
        $user  = q('SELECT * FROM users WHERE email = ?', [$email])->fetch();

        if (!$user || !password_verify($pass, $user['password_hash'])) {
            fail('Incorrect email or password.', 401);
        }
        sign_in($user);
        respond(['user' => current_user()]);

    case 'logout':
        body();
        $_SESSION = [];
        session_destroy();
        respond([]);

    default:
        fail('Unknown action.', 404);
}
