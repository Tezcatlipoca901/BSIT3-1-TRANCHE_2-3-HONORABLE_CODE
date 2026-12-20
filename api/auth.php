<?php
/*  Customer accounts.
      POST auth.php?action=register   { username, email, password }   at most 5 sign-ups per hour per IP address
      POST auth.php?action=login      { email, password }
      POST auth.php?action=logout
      GET  auth.php?action=me          -> { user: {...} | null }

    The ERD's users table has no username column, so the register form's
    "Username" is saved as the user's full_name.                                     */

require __DIR__ . '/_bootstrap.php';

$EMAIL_RE = '/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/';

switch (action()) {

    case 'csrf':
        respond(['csrf' => csrf_token()]);

    case 'me':
        respond(['user' => current_user(), 'csrf' => csrf_token()]);

    case 'register':
        $in    = body();
        $name  = str_in($in, 'username', 60);
        $email = strtolower(str_in($in, 'email', 254));
        $pass  = (string)($in['password'] ?? '');

        if ($name === '')                       fail('Please choose a username.');
        if (!preg_match($EMAIL_RE, $email))     fail('Enter a valid email address.');
        if (strlen($pass) < 8)                  fail('Password must be at least 8 characters.');
        if (strlen($pass) > 72)                 fail('Password must be 72 characters or fewer.');

        rate_limit('register', 5, 3600, 'Too many accounts were created from this connection. Please try again later.');
        if (q('SELECT 1 FROM users WHERE email = ?', [$email])->fetchColumn()) {
            fail('An account with this email already exists. Sign in instead.', 409);
        }
        try {
            q('INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
              [$name, $email, '', password_hash($pass, PASSWORD_DEFAULT), 'customer']);
        } catch (PDOException $e) {
            db_error($e);
        }
        $user = q('SELECT user_id, full_name, email, phone, role FROM users WHERE user_id = ?', [db()->lastInsertId()])->fetch();
        sign_in($user);
        respond(['user' => current_user(), 'csrf' => csrf_token()], 201);

    case 'login':
        $in    = body();
        $email = strtolower(str_in($in, 'email', 254));
        $pass  = (string)($in['password'] ?? '');

        if ($email === '' || $pass === '') {
            fail('Please enter your email and password.', 400);
        }
        check_login_throttle('customer', $email);

        $user = q('SELECT user_id, full_name, email, phone, password_hash, role FROM users WHERE email = ?', [$email])->fetch() ?: null;

        if (!verify_password_constant_time($user, $pass)) {
            record_login_failure('customer', $email);
            fail('Incorrect email or password.', 401);
        }
        clear_login_failures('customer', $email);
        sign_in($user);
        respond(['user' => current_user(), 'csrf' => csrf_token()]);

    case 'logout':
        body();
        destroy_session();
        respond([]);

    default:
        fail('Unknown action.', 404);
}
