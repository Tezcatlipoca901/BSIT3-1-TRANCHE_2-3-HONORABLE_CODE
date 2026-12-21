<?php
/*  Admin / Director side. Every action except login needs a signed-in user with role 'admin'.
      POST admin.php?action=login              { email, password }
      POST admin.php?action=logout
      GET  admin.php?action=me
      GET  admin.php?action=bookings           every booking (search/filter happens in the page)
      POST admin.php?action=booking_confirm    { booking_id }   marks the invoice paid (also a late payment, if seats are free)
      POST admin.php?action=booking_cancel     { booking_id, reason? }   not once the trip has ended
      GET  admin.php?action=packages           packages with departures, itinerary, places, delicacies and gallery
      POST admin.php?action=package_save       { package_id?, nation, subtitle, description, days, nights, price,
                                                 active, cover, hotel{name,image,caption},
                                                 departures[], itinerary[], places[], delicacies[],
                                                 gallery[]? {id?, image, caption} in carousel order (left out = unchanged) }
      POST admin.php?action=package_status     { package_id, active }
      POST admin.php?action=package_delete     { package_id }
      GET  admin.php?action=passengers
      POST admin.php?action=passenger_save     { passenger_id, full_name, age, note }
      POST admin.php?action=passenger_delete   { passenger_id }
      POST admin.php?action=account_save       { full_name, email, phone }   the signed-in admin's own details
      GET  admin.php?action=inquiries          questions from the "Ask a Question" form (newest first)
      POST admin.php?action=inquiry_status     { inquiry_id, status: new | replied | closed }
      GET  admin.php?action=activity           the Activity Log (newest first, last 2000 entries)
      POST admin.php?action=log                { action, title, detail?, changes? }   settings kept in the browser

    Activity Log: every action above that changes something writes one activity_logs row itself, with the
    signed-in admin and the server time. A request may add  log: { title?, detail?, changes? }  to describe
    the change for the Before/After view; the category, action and target are always set here.

    "expired" is not stored: it is a pending booking whose payment deadline has passed. It no longer holds seats.   */

/* Bookings that hold seats: confirmed, or pending and still before the payment deadline (b = bookings, i = invoices). */
const HOLDS_SEATS = "(b.status = 'confirmed' OR (b.status = 'pending' AND i.payment_due_at >= NOW()))";
/* Most photos one package gallery can hold (the nation page carousel). */
const GALLERY_MAX = 6;

require __DIR__ . '/_bootstrap.php';

/* ---------- Activity Log ---------- */
function clip($v, int $max): string
{
    return mb_substr(trim(preg_replace('/\s+/u', ' ', (string)(is_scalar($v) ? $v : ''))), 0, $max);
}
/* Writes one Activity Log row. $in is the request body: its optional "log" adds a description. A failure here is
   logged on the server but never undoes or fails the admin action, which has already been saved. */
function log_activity(?array $admin, string $category, string $action, string $title, ?string $detail = null,
                      string $targetType = 'none', $targetId = null, array $in = []): void
{
    $extra = is_array($in['log'] ?? null) ? $in['log'] : [];
    $title  = clip($extra['title'] ?? '', 150) ?: clip($title, 150);
    $detail = clip($extra['detail'] ?? '', 255) ?: clip((string)$detail, 255);
    $changes = [];
    foreach (array_slice(is_array($extra['changes'] ?? null) ? $extra['changes'] : [], 0, 40) as $c) {
        if (!is_array($c) || clip($c['field'] ?? '', 80) === '') continue;
        $changes[] = ['field' => clip($c['field'], 80), 'before' => clip($c['before'] ?? '', 300), 'after' => clip($c['after'] ?? '', 300)];
    }
    try {
        q('INSERT INTO activity_logs (admin_id, actor_name, category, action, title, detail, target_type, target_id, changes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [$admin['user_id'] ?? null, clip($admin['full_name'] ?? 'Unknown user', 100) ?: 'Unknown user', $category,
           clip($action, 60), $title !== '' ? $title : clip($action, 150), $detail !== '' ? $detail : null, $targetType,
           $targetId === null || $targetId === '' ? null : clip($targetId, 30),
           $changes ? json_encode($changes, JSON_UNESCAPED_UNICODE) : null]);
    } catch (Throwable $e) {
        error_log('activity log: ' . $e->getMessage());
    }
}

$act = action();

if ($act === 'login') {
    $in    = body();
    $email = strtolower(str_in($in, 'email', 254));
    $pass  = (string)($in['password'] ?? '');

    if ($email === '' || $pass === '') {
        fail('Please enter your email and password.', 400);
    }
    check_login_throttle('admin', $email);

    $user = q('SELECT user_id, full_name, email, phone, password_hash, role FROM users WHERE email = ?', [$email])->fetch() ?: null;
    $passwordOk = verify_password_constant_time($user, $pass);

    if (!$passwordOk || !$user || $user['role'] !== 'admin') {
        record_login_failure('admin', $email);
        // Anyone can type an admin's email, so a failed attempt is never shown as that admin.
        log_activity(['user_id' => null, 'full_name' => 'Unknown user'], 'signin', 'Failed sign-in', $email, 'Incorrect email or password');
        fail('Incorrect email or password.', 401);
    }
    clear_login_failures('admin', $email);
    sign_in($user);
    log_activity($user, 'signin', 'Signed in', $user['full_name'], 'Admin sign-in');
    respond(['user' => current_user(), 'csrf' => csrf_token()]);
}
if ($act === 'me') {
    $u = current_user();
    respond(['user' => ($u && $u['role'] === 'admin') ? $u : null, 'csrf' => csrf_token()]);
}

$admin = require_admin();

/* Booking rows in the shape the admin pages use. */
function booking_rows(string $where = '1=1', array $params = []): array
{
    $rows = q(
        "SELECT s.booking_id, s.invoice_ref, s.full_name, s.email, s.nation_name, s.package_name,
                s.departure_date, s.return_date, s.num_travelers, s.notes, s.status, s.total_amount,
                s.payment_method, s.payment_status, s.passengers_entered,
                UNIX_TIMESTAMP(s.created_at) * 1000     AS created_ms,
                UNIX_TIMESTAMP(s.payment_due_at) * 1000 AS due_ms,
                (s.status = 'pending' AND s.payment_due_at < NOW()) AS is_expired,
                s.departure_id, d.package_id, u.phone
           FROM v_booking_summary s
           JOIN departures d ON d.departure_id = s.departure_id
           JOIN users u      ON u.user_id = s.user_id
          WHERE $where
          ORDER BY s.created_at DESC, s.booking_id DESC",
        $params
    )->fetchAll();

    return array_map(fn($r) => [
        'booking_id'     => (int)$r['booking_id'],
        'id'             => $r['invoice_ref'],
        'client'         => $r['full_name'],
        'email'          => $r['email'],
        'phone'          => $r['phone'],
        'package_id'     => (int)$r['package_id'],
        'departure_id'   => (int)$r['departure_id'],
        'nation'         => $r['nation_name'],
        'title'          => $r['package_name'],
        'departure_date' => $r['departure_date'],
        'return_date'    => $r['return_date'],
        'pax'            => (int)$r['num_travelers'],
        'pax_entered'    => (int)$r['passengers_entered'],
        'notes'          => $r['notes'],
        'total'          => (float)$r['total_amount'],
        'method'         => $r['payment_method'],
        'payment_status' => $r['payment_status'],
        'status'         => $r['is_expired'] ? 'expired' : $r['status'],
        'createdAt'      => (int)$r['created_ms'],
        'deadlineAt'     => (int)$r['due_ms'],
        'expiresAt'      => $r['status'] === 'pending' ? (int)$r['due_ms'] : null,
    ], $rows);
}

/* Every package with what the package editor needs. Past departures without bookings are left out (history). */
function package_rows(): array
{
    $pkgs = [];
    foreach (q('SELECT * FROM tour_packages ORDER BY package_id') as $p) {
        $pkgs[(int)$p['package_id']] = [
            'id'          => (int)$p['package_id'],
            'nation'      => $p['nation_name'],
            'name'        => $p['package_name'],
            'subtitle'    => $p['tagline'],
            'description' => $p['description'],
            'price'       => (float)$p['price_per_person'],
            'days'        => (int)$p['duration_days'],
            'nights'      => (int)$p['duration_nights'],
            'active'      => (bool)$p['is_active'],
            'header'      => $p['header_image_path'],
            'footer'      => $p['footer_image_path'],
            'map'         => $p['map_image_path'],
            'cover'       => package_images($p)['cover'],
            'hotel'       => package_images($p)['hotel'],
            'departures'  => [], 'itinerary' => [], 'places' => [], 'delicacies' => [], 'gallery' => [],
        ];
    }
    foreach (q("SELECT d.departure_id, d.package_id, d.departure_date, d.return_date, d.total_seats,
                       COUNT(b.booking_id) AS n_bookings,
                       COALESCE(SUM(CASE WHEN " . HOLDS_SEATS . " THEN b.num_travelers END), 0) AS booked
                  FROM departures d LEFT JOIN bookings b ON b.departure_id = d.departure_id
                  LEFT JOIN invoices i ON i.booking_id = b.booking_id
                 GROUP BY d.departure_id
                HAVING d.departure_date >= CURDATE() OR n_bookings > 0
                 ORDER BY d.departure_date") as $d) {
        $pkgs[(int)$d['package_id']]['departures'][] = [
            'id' => (int)$d['departure_id'], 'start' => $d['departure_date'], 'end' => $d['return_date'],
            'seats' => (int)$d['total_seats'], 'booked' => (int)$d['booked'], 'bookings' => (int)$d['n_bookings'],
        ];
    }
    foreach (q('SELECT * FROM itinerary_days ORDER BY package_id, day_number') as $d) {
        $pkgs[(int)$d['package_id']]['itinerary'][] = [
            'title' => $d['title'], 'description' => $d['description'], 'hotel' => (string)$d['overnight_hotel'],
        ];
    }
    foreach (q('SELECT * FROM featured_stops ORDER BY package_id, display_order, stop_id') as $s) {
        $pkgs[(int)$s['package_id']]['places'][] = [
            'id' => (int)$s['stop_id'], 'x' => (float)$s['map_x'], 'y' => (float)$s['map_y'], 'name' => $s['stop_name'], 'description' => $s['description'], 'image' => $s['image_path'],
        ];
    }
    foreach (q('SELECT * FROM delicacies ORDER BY package_id, delicacy_id') as $s) {
        $pkgs[(int)$s['package_id']]['delicacies'][] = [
            'id' => (int)$s['delicacy_id'], 
            'name' => $s['dish_name'], 
            'description' => (string)$s['description'], 
            'image' => $s['image_path'],
            'card_back' => $s['description_card_path'],
        ];
    }
    foreach (q('SELECT * FROM gallery_images ORDER BY package_id, display_order, gallery_image_id') as $g) {
        $pkgs[(int)$g['package_id']]['gallery'][] = [
            'id' => (int)$g['gallery_image_id'], 'image' => $g['image_path'], 'caption' => (string)$g['caption'],
        ];
    }
    return array_values($pkgs);
}

/* An image from the editor: a path inside assets/ is kept, an uploaded JPG/PNG (data URL) is saved
   to assets/uploads/ under a random name. Anything else is dropped. */
function save_photo(string $src): string
{
    if (preg_match('#^assets/[A-Za-z0-9 _./()-]{1,240}$#', $src) && !str_contains($src, '..')) {   // e.g. assets/inazuma/ritou(1).jpg
        return $src;
    }
    if (!preg_match('#^data:image/(png|jpeg);base64,([A-Za-z0-9+/=]+)$#', $src, $m)) {
        return '';
    }
    $bytes = base64_decode($m[2], true);
    if ($bytes === false || strlen($bytes) > 3 * 1024 * 1024) fail('Each photo must be under 3 MB.');
    $info = @getimagesizefromstring($bytes);
    if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) fail('Photos must be JPG or PNG images.');
    $dir = dirname(__DIR__) . '/assets/uploads';
    if (!is_dir($dir) && !mkdir($dir, 0775, true)) fail('Could not save the photo on the server.', 500);
    $name = bin2hex(random_bytes(12)) . ($info[2] === IMAGETYPE_PNG ? '.png' : '.jpg');
    if (file_put_contents($dir . '/' . $name, $bytes) === false) fail('Could not save the photo on the server.', 500);
    return 'assets/uploads/' . $name;
}

/* Gallery photos (the carousel on the nation page), in the order given: update kept rows by id,
   add new ones, delete removed ones. A photo without an image is skipped. */
function save_gallery(int $pkgId, array $items): void
{
    $keep  = [];
    $order = 0;
    foreach ($items as $it) {
        if (!is_array($it)) continue;
        $img = save_photo((string)($it['image'] ?? ''));
        if ($img === '') continue;
        $id  = (int)($it['id'] ?? 0);
        $cap = mb_substr(trim((string)($it['caption'] ?? '')), 0, 150);
        $order++;
        if ($id && q('SELECT 1 FROM gallery_images WHERE gallery_image_id = ? AND package_id = ?', [$id, $pkgId])->fetchColumn()) {
            q('UPDATE gallery_images SET image_path = ?, caption = ?, display_order = ? WHERE gallery_image_id = ?',
              [$img, $cap === '' ? null : $cap, $order, $id]);
        } else {
            q('INSERT INTO gallery_images (package_id, image_path, caption, display_order) VALUES (?, ?, ?, ?)',
              [$pkgId, $img, $cap === '' ? null : $cap, $order]);
            $id = (int)db()->lastInsertId();
        }
        $keep[] = $id;
    }
    $ids = $keep ? implode(',', array_map('intval', $keep)) : '0';
    q("DELETE FROM gallery_images WHERE package_id = ? AND gallery_image_id NOT IN ($ids)", [$pkgId]);
}

/* Places (featured_stops) and delicacies: update kept rows by id, add new ones, delete removed ones. */
function save_items(int $pkgId, array $items, string $table, string $idCol, string $nameCol): void
{
    $keep = [];
    foreach ($items as $it) {
        if (!is_array($it)) continue;
        $id   = (int)($it['id'] ?? 0);
        $name = mb_substr(trim((string)($it['name'] ?? '')), 0, 100);
        $desc = mb_substr(trim((string)($it['description'] ?? '')), 0, 1000);
        $img  = save_photo((string)($it['image'] ?? ''));
        
        // For delicacies, also handle the card_back (description card) image
        $card_back = null;
        if ($table === 'delicacies' && isset($it['card_back'])) {
            $card_back = save_photo((string)$it['card_back']);
        }
        
        if ($name === '') continue;
        if ($id && q("SELECT 1 FROM $table WHERE $idCol = ? AND package_id = ?", [$id, $pkgId])->fetchColumn()) {
            if ($table === 'delicacies') {
                q("UPDATE delicacies SET dish_name = ?, description = ?, image_path = ?, description_card_path = ? WHERE delicacy_id = ?", 
                  [$name, $desc, $img, $card_back, $id]);
            } else {
                q("UPDATE $table SET $nameCol = ?, description = ?, image_path = ? WHERE $idCol = ?", [$name, $desc, $img, $id]);
            }
        } elseif ($table === 'featured_stops') {
            q('INSERT INTO featured_stops (package_id, stop_name, description, image_path, map_x, map_y) VALUES (?, ?, ?, ?, ?, ?)',
              [$pkgId, $name, $desc, $img, $it['x'], $it['y']]);
            $id = (int)db()->lastInsertId();
        } else {
            q('INSERT INTO delicacies (package_id, dish_name, description, image_path, description_card_path) VALUES (?, ?, ?, ?, ?)', 
              [$pkgId, $name, $desc, $img, $card_back]);
            $id = (int)db()->lastInsertId();
        }
        if ($table === 'featured_stops') {
            q('UPDATE featured_stops SET map_x = ?, map_y = ?, display_order = ? WHERE package_id = ? AND stop_id = ?',
              [$it['x'], $it['y'], count($keep), $pkgId, $id]);
        }
        $keep[] = $id;
    }
    $ids = $keep ? implode(',', array_map('intval', $keep)) : '0';
    q("DELETE FROM $table WHERE package_id = ? AND $idCol NOT IN ($ids)", [$pkgId]);
}

switch ($act) {

    case 'logout':
        body();
        log_activity($admin, 'signin', 'Signed out', $admin['full_name'], 'Admin sign-out');
        destroy_session();
        respond([]);

    case 'bookings':
        respond(['bookings' => booking_rows()]);

    case 'booking_confirm':
        $in = body();
        $id = int_in($in, 'booking_id');
        try {
            q('CALL sp_pay_invoice(?, 1)', [$id])->closeCursor();   // 1 = staff: Pay at Agency and late payments allowed
        } catch (PDOException $e) {
            db_error($e);
        }
        $row = booking_rows('s.booking_id = ?', [$id])[0] ?? null;
        log_activity($admin, 'booking', 'Confirmed booking', $row['id'] ?? "Booking $id", 'Invoice marked paid', 'booking', $row['id'] ?? null, $in);
        respond(['booking' => $row]);

    case 'booking_cancel':
        $in = body();
        $id = int_in($in, 'booking_id');
        $reason = clip($in['reason'] ?? '', 200);
        $ended = q('SELECT d.return_date < CURDATE() FROM bookings b JOIN departures d ON d.departure_id = b.departure_id
                     WHERE b.booking_id = ?', [$id])->fetchColumn();
        if ($ended) {
            fail('This trip has already ended, so the booking can no longer be cancelled.', 409);
        }
        $n = q("UPDATE bookings SET status = 'cancelled' WHERE booking_id = ? AND status IN ('pending','confirmed')", [$id])->rowCount();
        if (!$n) {
            fail('Booking not found or it can no longer be cancelled.', 409);
        }
        $row = booking_rows('s.booking_id = ?', [$id])[0] ?? null;
        log_activity($admin, 'booking', 'Cancelled booking', $row['id'] ?? "Booking $id",
                     $reason !== '' ? 'Reason: ' . $reason : 'Booking cancelled', 'booking', $row['id'] ?? null, $in);
        respond(['booking' => $row]);

    case 'packages':
        respond(['packages' => package_rows()]);

    case 'package_save':
        $in     = body();
        $pkgId  = int_in($in, 'package_id');
        $nation = str_in($in, 'nation', 30);
        $sub    = str_in($in, 'subtitle', 150);
        $desc   = str_in($in, 'description', 2000);
        $days   = int_in($in, 'days');
        $nights = int_in($in, 'nights');
        $price  = (float)($in['price'] ?? 0);
        $active = !empty($in['active']);
        $hotelIn = is_array($in['hotel'] ?? null) ? $in['hotel'] : [];
        $hName  = str_in($hotelIn, 'name', 100);
        $hCap   = str_in($hotelIn, 'caption', 150);
        $deps   = is_array($in['departures'] ?? null) ? $in['departures'] : [];
        $days_in   = is_array($in['itinerary'] ?? null) ? $in['itinerary'] : [];
        $places    = is_array($in['places'] ?? null) ? $in['places'] : [];
        $dishes    = is_array($in['delicacies'] ?? null) ? $in['delicacies'] : [];
        // Only an editor that sends a gallery changes it (an older, cached editor page leaves it alone).
        $gallery   = is_array($in['gallery'] ?? null) ? $in['gallery'] : null;

        if ($nation === '' || $sub === '')          fail('Enter a nation and subtitle first.');
        if ($days < 1 || $days > 30)                fail('Days must be 1 to 30.');
        if ($nights < 1 || $nights > 30)            fail('Nights must be 1 to 30 (the return date comes after departure).');
        if ($price <= 0)                            fail('Price per person must be more than 0.');
        if (count($deps) > 200 || count($days_in) > 30 || count($places) > 4 || count($dishes) > 4) fail('Too many items.');
        if ($gallery !== null && count($gallery) > GALLERY_MAX)   fail('A gallery can have up to ' . GALLERY_MAX . ' photos.');

        $map = (string)($in['map'] ?? '');
        if ($active && (!$map || !$places)) fail('Add a map and at least one waypoint before publishing.');
        foreach ($places as $place) {
            if (!$map || !trim((string)($place['name'] ?? ''))) fail('Add a map and name every waypoint.');
            foreach (['x', 'y'] as $axis) {
                $value = $place[$axis] ?? null;
                if (!is_numeric($value) || $value < 0 || $value > 100) fail('Position every waypoint on the map.');
            }
        }
        if ($map !== '') {
            $map = save_photo($map);
            if (!$map || !@getimagesize(dirname(__DIR__) . '/' . $map)) fail('Choose a valid map image.');
        }

        // Check every departure before touching the database.
        $clean = [];
        foreach ($deps as $d) {
            $date  = is_array($d) ? (string)($d['start'] ?? '') : '';
            $seats = is_array($d) ? (int)($d['seats'] ?? 0) : 0;
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !strtotime($date)) fail('Every departure needs a valid date.');
            if ($seats < 1 || $seats > 999)        fail('Seats must be 1 to 999 for every departure.');
            if (isset($clean[$date]))              fail('Departure ' . $date . ' is listed twice.');
            $clean[$date] = ['id' => (int)($d['id'] ?? 0), 'date' => $date, 'seats' => $seats];
        }

        // Cover and hotel photos: a kept path or a newly uploaded image (saved to assets/uploads/).
        $cover  = save_photo((string)($in['cover'] ?? ''));
        $hImage = save_photo((string)($hotelIn['image'] ?? ''));
        $null   = fn($v) => $v === '' ? null : $v;

        $pdo = db();
        try {
            $pdo->beginTransaction();
            if ($pkgId) {
                $old = q('SELECT duration_days, duration_nights FROM tour_packages WHERE package_id = ? FOR UPDATE', [$pkgId])->fetch();
                if (!$old) fail('Package not found.', 404);
                // Booked travelers keep the trip length they paid for: days and nights cannot change while
                // an upcoming or ongoing trip has an open booking.
                if ((int)$old['duration_days'] !== $days || (int)$old['duration_nights'] !== $nights) {
                    $open = (int)q("SELECT COUNT(*) FROM bookings b JOIN departures d ON d.departure_id = b.departure_id
                                     WHERE d.package_id = ? AND d.return_date >= CURDATE() AND b.status IN ('pending','confirmed')",
                                   [$pkgId])->fetchColumn();
                    if ($open) {
                        fail("This package has $open open booking(s) on upcoming trips, so its days and nights cannot change. "
                           . 'Keep ' . $old['duration_days'] . ' days / ' . $old['duration_nights'] . ' nights, or cancel those bookings first.', 409);
                    }
                }
                q('UPDATE tour_packages SET nation_name = ?, tagline = ?, description = ?, price_per_person = ?,
                          duration_days = ?, duration_nights = ?, is_active = ?, cover_image_path = ?,
                          hotel_name = ?, hotel_image_path = ?, hotel_caption = ?, updated_by = ? WHERE package_id = ?',
                  [$nation, $sub, $desc, $price, $days, $nights, $active ? 1 : 0, $null($cover),
                   $null($hName), $null($hImage), $null($hCap), $admin['user_id'], $pkgId]);
                // ERD rule: return_date = departure_date + nights, so keep upcoming departures in step (past ones are history).
                q('UPDATE departures SET return_date = departure_date + INTERVAL ? DAY WHERE package_id = ? AND departure_date >= CURDATE()',
                  [$nights, $pkgId]);
            } else {
                q('INSERT INTO tour_packages (nation_name, package_name, tagline, description, price_per_person,
                                              duration_days, duration_nights, is_active, cover_image_path,
                                              hotel_name, hotel_image_path, hotel_caption, updated_by)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                  [$nation, $nation . ' Expedition', $sub, $desc, $price, $days, $nights, $active ? 1 : 0, $null($cover),
                   $null($hName), $null($hImage), $null($hCap), $admin['user_id']]);
                $pkgId = (int)$pdo->lastInsertId();
            }

            foreach (['header', 'footer'] as $field) {
                if (!array_key_exists($field, $in)) continue;
                $photo = save_photo((string)$in[$field]);
                if ($photo === '' && $in[$field] !== '') fail('Choose a valid header or footer image.');
                q("UPDATE tour_packages SET {$field}_image_path = ? WHERE package_id = ?", [$null($photo), $pkgId]);
            }
            if ($map !== '') q('UPDATE tour_packages SET map_image_path = ? WHERE package_id = ?', [$map, $pkgId]);

            // Departures: update the ones kept, add new ones, remove upcoming ones that were taken off the list.
            $existing = [];
            foreach (q('SELECT d.departure_id, d.departure_date,
                               (SELECT COUNT(*) FROM bookings b WHERE b.departure_id = d.departure_id) AS n_bookings,
                               (SELECT COALESCE(SUM(b.num_travelers),0) FROM bookings b JOIN invoices i ON i.booking_id = b.booking_id
                                 WHERE b.departure_id = d.departure_id AND ' . HOLDS_SEATS . ') AS booked
                          FROM departures d WHERE d.package_id = ?', [$pkgId]) as $r) {
                $existing[(int)$r['departure_id']] = $r;
            }
            $kept = [];
            $today = date('Y-m-d');
            foreach ($clean as $d) {
                if ($d['id'] && isset($existing[$d['id']])) {
                    $old = $existing[$d['id']];
                    if ($old['departure_date'] < $today) {      // past departure: history, left exactly as it was
                        $kept[$d['id']] = true;
                        continue;
                    }
                    if ($d['date'] !== $old['departure_date'] && $d['date'] <= $today) {
                        fail('Departure dates must be after today (' . $d['date'] . ' is not).');
                    }
                    if ($d['seats'] < (int)$old['booked']) {
                        fail('Departure ' . $old['departure_date'] . ' has ' . $old['booked'] . ' travelers booked, so it needs at least that many seats.');
                    }
                    if ($old['n_bookings'] > 0 && $d['date'] !== $old['departure_date']) {
                        fail('Departure ' . $old['departure_date'] . ' has bookings, so its date cannot change.');
                    }
                    q('UPDATE departures SET departure_date = ?, return_date = ? + INTERVAL ? DAY, total_seats = ? WHERE departure_id = ?',
                      [$d['date'], $d['date'], $nights, $d['seats'], $d['id']]);
                    $kept[$d['id']] = true;
                } else {
                    if ($d['date'] <= $today) {
                        fail('Departure dates must be after today (' . $d['date'] . ' is not).');
                    }
                    q('INSERT INTO departures (package_id, departure_date, return_date, total_seats) VALUES (?, ?, ? + INTERVAL ? DAY, ?)',
                      [$pkgId, $d['date'], $d['date'], $nights, $d['seats']]);
                }
            }
            foreach ($existing as $id => $r) {
                // Past departures are history: they are not shown in the editor, so leave them alone.
                if (isset($kept[$id]) || $r['departure_date'] < $today) continue;
                if ($r['n_bookings'] > 0) fail('Departure ' . $r['departure_date'] . ' has bookings, so it cannot be removed.');
                q('DELETE FROM departures WHERE departure_id = ?', [$id]);
            }

            // Itinerary: one row per day, replaced as a whole.
            q('DELETE FROM itinerary_days WHERE package_id = ?', [$pkgId]);
            foreach (array_values($days_in) as $i => $d) {
                if (!is_array($d)) continue;
                $hotel = mb_substr(trim((string)($d['hotel'] ?? '')), 0, 100);
                q('INSERT INTO itinerary_days (package_id, day_number, title, description, overnight_hotel) VALUES (?, ?, ?, ?, ?)',
                  [$pkgId, $i + 1, mb_substr(trim((string)($d['title'] ?? '')), 0, 100),
                   mb_substr(trim((string)($d['description'] ?? '')), 0, 1000), $hotel === '' ? null : $hotel]);
            }

            // Places and delicacies keep their ids so map positions and ratings survive an edit.
            save_items($pkgId, $places, 'featured_stops', 'stop_id', 'stop_name');
            save_items($pkgId, $dishes, 'delicacies', 'delicacy_id', 'dish_name');
            if ($gallery !== null) save_gallery($pkgId, $gallery);

            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if (($e->errorInfo[1] ?? 0) === 1062) {
                fail(str_contains($e->getMessage(), 'uq_packages_nation')
                    ? "There is already a package for $nation." : 'Two departures share the same date.', 409);
            }
            db_error($e);
        }
        log_activity($admin, 'package', $in['package_id'] ?? 0 ? 'Edited package' : 'Created package', $nation,
                     $in['package_id'] ?? 0 ? 'Package updated' : 'Package created', 'package', $pkgId, $in);
        respond(['package_id' => $pkgId]);

    case 'package_status':
        $in = body();
        $id = int_in($in, 'package_id');
        $nation = q('SELECT nation_name FROM tour_packages WHERE package_id = ?', [$id])->fetchColumn();
        if ($nation === false) fail('Package not found.', 404);
        if (!empty($in['active']) && !q('SELECT 1 FROM tour_packages p JOIN featured_stops s USING (package_id)
            WHERE p.package_id = ? AND p.map_image_path IS NOT NULL LIMIT 1', [$id])->fetchColumn()) {
            fail('Add a map and at least one waypoint before publishing.');
        }
        q('UPDATE tour_packages SET is_active = ?, updated_by = ? WHERE package_id = ?', [!empty($in['active']) ? 1 : 0, $admin['user_id'], $id]);
        log_activity($admin, 'package', 'Changed package status', $nation,
                     !empty($in['active']) ? 'Package made active' : 'Package made inactive', 'package', $id, $in);
        respond([]);

    case 'package_delete':
        $in  = body();
        $id  = int_in($in, 'package_id');
        $nation = q('SELECT nation_name FROM tour_packages WHERE package_id = ?', [$id])->fetchColumn();
        $pdo = db();
        try {
            $pdo->beginTransaction();
            if ((int)q('SELECT COUNT(*) FROM bookings b JOIN departures d ON d.departure_id = b.departure_id WHERE d.package_id = ?', [$id])->fetchColumn()) {
                fail('This package has bookings, so it cannot be deleted. Make it inactive instead.', 409);
            }
            q('DELETE FROM departures WHERE package_id = ?', [$id]);
            $n = q('DELETE FROM tour_packages WHERE package_id = ?', [$id])->rowCount();   // stops, days, dishes cascade
            if (!$n) fail('Package not found.', 404);
            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            db_error($e);
        }
        log_activity($admin, 'package', 'Deleted package', (string)$nation, 'Package deleted', 'package', $id, $in);
        respond([]);

    case 'account_save':
        $in    = body();
        $name  = str_in($in, 'full_name', 60);
        $email = strtolower(str_in($in, 'email', 254));
        $phone = str_in($in, 'phone', 20);
        if ($name === '')                                  fail('Enter your name.');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL))    fail('Enter a valid email address.');
        try {
            q('UPDATE users SET full_name = ?, email = ?, phone = ? WHERE user_id = ?', [$name, $email, $phone, $admin['user_id']]);
        } catch (PDOException $e) {
            if (($e->errorInfo[1] ?? 0) === 1062) fail('Another account already uses that email.', 409);
            db_error($e);
        }
        $_SESSION['user'] = array_merge($_SESSION['user'] ?? [], ['full_name' => $name, 'email' => $email, 'phone' => $phone]);
        log_activity(array_merge($admin, ['full_name' => $name]), 'team', 'Account details updated', 'Account details updated',
                     null, 'none', null, $in);
        respond(['user' => current_user()]);

    case 'passengers':
        $rows = q(
            'SELECT ps.passenger_id, ps.full_name, ps.age, ps.note, s.booking_id, s.invoice_ref, s.full_name AS booker,
                    u.phone AS booker_phone, u.email AS booker_email, d.package_id, s.nation_name, s.package_name, s.departure_id, s.departure_date, s.status,
                    (s.status = \'pending\' AND s.payment_due_at < NOW()) AS is_expired
               FROM passengers ps
               JOIN v_booking_summary s ON s.booking_id = ps.booking_id
               JOIN users u ON u.user_id = s.user_id
               JOIN departures d ON d.departure_id = s.departure_id
              ORDER BY s.departure_date, s.booking_id, ps.passenger_id'
        )->fetchAll();
        respond(['passengers' => array_map(fn($r) => [
            'id'         => (int)$r['passenger_id'],
            'name'       => $r['full_name'],
            'age'        => (int)$r['age'],
            'notes'      => (string)$r['note'],
            'booking'    => $r['invoice_ref'],
            'booking_id' => (int)$r['booking_id'],
            'booker'     => $r['booker'],
            'phone'      => $r['booker_phone'],
            'email'      => $r['booker_email'],
            'package_id' => (int)$r['package_id'],
            'nation'     => $r['nation_name'],
            'title'      => $r['package_name'],
            'departure_id' => (int)$r['departure_id'],
            'date'       => $r['departure_date'],
            'status'     => $r['is_expired'] ? 'expired' : $r['status'],
        ], $rows)]);

    case 'passenger_save':
        $in   = body();
        $id   = int_in($in, 'passenger_id');
        $name = str_in($in, 'full_name', 60);
        $age  = filter_var($in['age'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 120]]);
        $note = str_in($in, 'note', 300);
        if ($name === '')   fail('Please enter the passenger\'s full name.');
        if ($age === false) fail('Enter a valid age (0-120).');
        if (!q('SELECT 1 FROM passengers WHERE passenger_id = ?', [$id])->fetchColumn()) fail('Passenger not found.', 404);
        q('UPDATE passengers SET full_name = ?, age = ?, note = ? WHERE passenger_id = ?', [$name, $age, $note === '' ? null : $note, $id]);
        log_activity($admin, 'passenger', 'Edited passenger', $name, 'Passenger details edited', 'passenger', $id, $in);
        respond([]);

    case 'passenger_delete':
        $in = body();
        $id = int_in($in, 'passenger_id');
        $p  = q('SELECT ps.full_name, i.invoice_ref FROM passengers ps JOIN invoices i ON i.booking_id = ps.booking_id
                  WHERE ps.passenger_id = ?', [$id])->fetch();
        if (!$p || !q('DELETE FROM passengers WHERE passenger_id = ?', [$id])->rowCount()) {
            fail('Passenger not found.', 404);
        }
        log_activity($admin, 'passenger', 'Removed passenger', $p['invoice_ref'], $p['full_name'] . ' removed', 'booking', $p['invoice_ref'], $in);
        respond([]);

    case 'inquiries':
        $rows = q('SELECT iq.inquiry_id, iq.user_id, iq.full_name, iq.email, iq.phone, iq.message, iq.status,
                          UNIX_TIMESTAMP(iq.submitted_at) * 1000 AS t, p.package_id, p.nation_name
                     FROM inquiries iq LEFT JOIN tour_packages p ON p.package_id = iq.package_id
                    ORDER BY iq.submitted_at DESC, iq.inquiry_id DESC LIMIT 2000')->fetchAll();
        respond(['inquiries' => array_map(fn($r) => [
            'id'         => (int)$r['inquiry_id'],
            't'          => (int)$r['t'],
            'name'       => $r['full_name'],
            'email'      => $r['email'],
            'phone'      => (string)$r['phone'],
            'member'     => $r['user_id'] !== null,          // sent while signed in to a customer account
            'package_id' => $r['package_id'] === null ? null : (int)$r['package_id'],
            'nation'     => (string)$r['nation_name'],
            'message'    => $r['message'],
            'status'     => $r['status'],
        ], $rows)]);

    case 'inquiry_status':
        $in     = body();
        $id     = int_in($in, 'inquiry_id');
        $status = (string)($in['status'] ?? '');
        if (!in_array($status, ['new', 'replied', 'closed'], true)) fail('Choose a valid status.');
        $iq = q('SELECT full_name, status FROM inquiries WHERE inquiry_id = ?', [$id])->fetch();
        if (!$iq) fail('Question not found.', 404);
        if ($iq['status'] !== $status) {
            q('UPDATE inquiries SET status = ? WHERE inquiry_id = ?', [$status, $id]);
            $labels = ['new' => 'Reopened question', 'replied' => 'Marked question replied', 'closed' => 'Closed question'];
            log_activity($admin, 'inquiry', $labels[$status], $iq['full_name'], 'Status: ' . $iq['status'] . ' → ' . $status,
                         'inquiry', $id, $in);
        }
        respond(['status' => $status]);

    case 'activity':
        $rows = q('SELECT log_id, actor_name, category, action, title, detail, target_type, target_id, changes,
                          UNIX_TIMESTAMP(created_at) * 1000 AS t
                     FROM activity_logs ORDER BY created_at DESC, log_id DESC LIMIT 2000')->fetchAll();
        respond(['log' => array_map(fn($r) => [
            'id'         => (int)$r['log_id'],
            't'          => (int)$r['t'],
            'type'       => $r['category'],
            'action'     => $r['action'],
            'title'      => $r['title'],
            'detail'     => (string)$r['detail'],
            'actor'      => $r['actor_name'],
            'role'       => $r['category'] === 'system' ? '' : 'Admin',
            'targetType' => $r['target_type'],
            'targetId'   => (string)$r['target_id'],
            'changes'    => $r['changes'] ? json_decode($r['changes'], true) : [],
        ], $rows)]);

    case 'log':   // settings that are still kept in the browser (booking rules, payment methods)
        $in = body();
        $action = clip($in['action'] ?? '', 60);
        if ($action === '') fail('Describe the change.');
        log_activity($admin, 'team', $action, clip($in['title'] ?? '', 150) ?: $action, clip($in['detail'] ?? '', 255), 'none', null,
                     ['log' => ['changes' => $in['changes'] ?? []]]);
        respond([]);

    default:
        fail('Unknown action.', 404);
}
