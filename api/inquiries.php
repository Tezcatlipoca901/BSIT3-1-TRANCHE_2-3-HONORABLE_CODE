<?php
/*  "Ask a Question" inquiry form (guests can send one too).
      POST inquiries.php?action=create   { full_name, email, phone?, package?, message }
    At most 5 inquiries per 15 minutes from one IP address.   */

require __DIR__ . '/_bootstrap.php';

switch (action()) {

    case 'create':
        $in      = body();
        $name    = str_in($in, 'full_name', 60);
        $email   = strtolower(str_in($in, 'email', 254));
        $phone   = str_in($in, 'phone', 20);
        $nation  = str_in($in, 'package', 30);
        $message = trim((string)($in['message'] ?? ''));

        if ($name === '')                                              fail('Please enter your name.');
        if (!preg_match('/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/', $email))  fail('Enter a valid email address.');
        if ($message === '' || mb_strlen($message) > 2000)             fail('Please write your question (up to 2000 characters).');

        rate_limit('inquiry', 5, 900, 'You have sent several questions in a short time. Please wait a few minutes and try again.');

        $pkgId = $nation !== ''
            ? (q('SELECT package_id FROM tour_packages WHERE nation_name = ?', [$nation])->fetchColumn() ?: null)
            : null;
        $user = current_user();

        q('INSERT INTO inquiries (user_id, full_name, email, phone, package_id, message) VALUES (?, ?, ?, ?, ?, ?)',
          [$user['user_id'] ?? null, $name, $email, $phone === '' ? null : $phone, $pkgId, $message]);
        respond(['inquiry_id' => (int)db()->lastInsertId()], 201);

    default:
        fail('Unknown action.', 404);
}
