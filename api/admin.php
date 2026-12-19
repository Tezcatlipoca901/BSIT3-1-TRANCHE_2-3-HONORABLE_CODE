<?php
/*  Admin / Director side. Every action except login needs a signed-in user with role 'admin'.
      POST admin.php?action=login              { email, password }
      POST admin.php?action=logout
      GET  admin.php?action=me
      GET  admin.php?action=dashboard          KPI cards, bookings per nation, earnings, pending queue, seat fill
      GET  admin.php?action=bookings           every booking (search/filter happens in the page)
      POST admin.php?action=booking_confirm    { booking_id }   marks the invoice paid
      POST admin.php?action=booking_cancel     { booking_id }
      GET  admin.php?action=departures         packages + their departures with seats booked
      POST admin.php?action=departure_save     { departure_id?, nation, package_name, date, days, price, seats, active }
      POST admin.php?action=departure_delete   { departure_id }
      GET  admin.php?action=passengers
      POST admin.php?action=passenger_save     { passenger_id, full_name, age, note }
      POST admin.php?action=passenger_delete   { passenger_id }

    "expired" is not stored: it is a pending booking whose payment deadline has passed.   */

require __DIR__ . '/_bootstrap.php';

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
        fail('Incorrect email or password.', 401);
    }
    clear_login_failures('admin', $email);
    sign_in($user);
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
                (s.status = 'pending' AND s.payment_due_at < NOW()) AS is_expired
           FROM v_booking_summary s
          WHERE $where
          ORDER BY s.created_at DESC, s.booking_id DESC",
        $params
    )->fetchAll();

    return array_map(fn($r) => [
        'booking_id'     => (int)$r['booking_id'],
        'id'             => $r['invoice_ref'],
        'client'         => $r['full_name'],
        'email'          => $r['email'],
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
        'expiresAt'      => $r['status'] === 'pending' ? (int)$r['due_ms'] : null,
    ], $rows);
}

switch ($act) {

    case 'logout':
        body();
        destroy_session();
        respond([]);

    case 'dashboard':
        $kpis = q('SELECT * FROM v_admin_kpis')->fetch();

        $nations = q('SELECT nation_name FROM tour_packages ORDER BY package_id')->fetchAll(PDO::FETCH_COLUMN);
        $periods = [];
        foreach (['day' => 1, 'week' => 7, 'month' => 30] as $key => $days) {
            $from = date('Y-m-d 00:00:00', strtotime('-' . ($days - 1) . ' days'));
            $counts = array_fill_keys($nations, 0);
            foreach (q("SELECT nation_name, COUNT(*) AS n FROM v_booking_summary
                         WHERE status = 'confirmed' AND created_at >= ? GROUP BY nation_name", [$from]) as $r) {
                $counts[$r['nation_name']] = (int)$r['n'];
            }
            // Earnings per day (paid, not cancelled), used for the trend line.
            $byDay = [];
            foreach (q("SELECT DATE(i.created_at) AS d, SUM(i.total_amount) AS amt
                          FROM invoices i JOIN bookings b ON b.booking_id = i.booking_id
                         WHERE i.payment_status = 'paid' AND b.status <> 'cancelled' AND i.created_at >= ?
                         GROUP BY DATE(i.created_at)", [$from]) as $r) {
                $byDay[$r['d']] = (float)$r['amt'];
            }
            $trend = [];
            $running = 0.0;
            for ($i = $days - 1; $i >= 0; $i--) {
                $d = date('Y-m-d', strtotime("-$i days"));
                $running += $byDay[$d] ?? 0;
                $trend[] = $running;
            }
            $periods[$key] = [
                'nations' => array_keys($counts),
                'vals'    => array_values($counts),
                'earned'  => $running,
                'trend'   => $trend,
                'from'    => substr($from, 0, 10),
                'to'      => date('Y-m-d'),
            ];
        }

        $pending = booking_rows("s.status = 'pending'");
        $awaiting = array_sum(array_column($pending, 'total'));

        $packages = q(
            "SELECT p.package_id, p.nation_name, p.package_name, p.is_active,
                    COALESCE(SUM(a.total_seats), 0) AS seats, COALESCE(SUM(a.seats_booked), 0) AS booked
               FROM tour_packages p
               LEFT JOIN v_departure_availability a ON a.package_id = p.package_id AND a.departure_date > CURDATE()
              WHERE p.is_active = 1
              GROUP BY p.package_id ORDER BY p.package_id"
        )->fetchAll();

        respond([
            'kpis'     => array_map(fn($v) => (float)$v, $kpis),
            'periods'  => $periods,
            'pending'  => $pending,
            'awaiting' => $awaiting,
            'packages' => array_map(fn($p) => [
                'title' => $p['package_name'], 'nation' => $p['nation_name'],
                'seats' => (int)$p['seats'], 'booked' => (int)$p['booked'],
            ], $packages),
        ]);

    case 'bookings':
        respond(['bookings' => booking_rows()]);

    case 'booking_confirm':
        $id = int_in(body(), 'booking_id');
        try {
            q('CALL sp_pay_invoice(?)', [$id])->closeCursor();
        } catch (PDOException $e) {
            db_error($e);
        }
        respond(['booking' => booking_rows('s.booking_id = ?', [$id])[0] ?? null]);

    case 'booking_cancel':
        $id = int_in(body(), 'booking_id');
        $n = q("UPDATE bookings SET status = 'cancelled' WHERE booking_id = ? AND status IN ('pending','confirmed')", [$id])->rowCount();
        if (!$n) {
            fail('Booking not found or it can no longer be cancelled.', 409);
        }
        respond(['booking' => booking_rows('s.booking_id = ?', [$id])[0] ?? null]);

    case 'departures':
        $rows = q(
            'SELECT a.departure_id, a.package_id, a.nation_name, a.package_name, a.departure_date, a.return_date,
                    a.duration_days, a.duration_nights, a.price_per_person, a.total_seats, a.seats_booked,
                    p.is_active
               FROM v_departure_availability a
               JOIN tour_packages p ON p.package_id = a.package_id
              ORDER BY a.departure_date, a.nation_name'
        )->fetchAll();
        respond(['departures' => array_map(fn($r) => [
            'id'         => (int)$r['departure_id'],
            'package_id' => (int)$r['package_id'],
            'title'      => $r['package_name'],
            'nation'     => $r['nation_name'],
            'date'       => $r['departure_date'],
            'return'     => $r['return_date'],
            'days'       => (int)$r['duration_days'],
            'nights'     => (int)$r['duration_nights'],
            'price'      => (float)$r['price_per_person'],
            'seats'      => (int)$r['total_seats'],
            'booked'     => (int)$r['seats_booked'],
            'archived'   => !$r['is_active'],
        ], $rows)]);

    case 'departure_save':
        $in     = body();
        $depId  = int_in($in, 'departure_id');
        $nation = str_in($in, 'nation', 30);
        $title  = str_in($in, 'title', 100);
        $date   = str_in($in, 'date', 10);
        $days   = int_in($in, 'days');
        $price  = (float)($in['price'] ?? 0);
        $seats  = int_in($in, 'seats');
        $active = !empty($in['active']);

        if ($nation === '' || $title === '')                    fail('Please enter the package title and nation.');
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date))        fail('Please pick a departure date.');
        if ($days < 1 || $days > 30)                            fail('Duration must be 1 to 30 days.');
        if ($price <= 0)                                        fail('Price per pax must be more than 0.');
        if ($seats < 1 || $seats > 999)                         fail('Total seats must be 1 to 999.');

        $pdo = db();
        try {
            $pdo->beginTransaction();

            $pkg = q('SELECT * FROM tour_packages WHERE nation_name = ?', [$nation])->fetch();
            if ($pkg) {
                // Same nation = same package: price, title, duration and visibility apply to all its departures.
                $nights = ((int)$pkg['duration_days'] === $days) ? (int)$pkg['duration_nights'] : $days - 1;
                q('UPDATE tour_packages SET package_name = ?, price_per_person = ?, duration_days = ?, duration_nights = ?,
                          is_active = ?, updated_by = ? WHERE package_id = ?',
                  [$title, $price, $days, $nights, $active ? 1 : 0, $admin['user_id'], $pkg['package_id']]);
                $pkgId = (int)$pkg['package_id'];
                if ($nights !== (int)$pkg['duration_nights']) {
                    // ERD rule: return_date = departure_date + nights, so keep every departure in step.
                    q('UPDATE departures SET return_date = departure_date + INTERVAL ? DAY WHERE package_id = ?', [$nights, $pkgId]);
                }
            } else {
                $nights = $days - 1;
                q('INSERT INTO tour_packages (nation_name, package_name, tagline, description, price_per_person,
                                              duration_days, duration_nights, is_active, updated_by)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                  [$nation, $title, $title, '', $price, $days, $nights, $active ? 1 : 0, $admin['user_id']]);
                $pkgId = (int)$pdo->lastInsertId();
            }

            if ($depId) {
                $booked = (int)q('SELECT COALESCE(SUM(num_travelers),0) FROM bookings WHERE departure_id = ? AND status <> \'cancelled\'',
                                 [$depId])->fetchColumn();
                if ($seats < $booked) {
                    fail("This departure already has $booked travelers booked, so it needs at least $booked seats.");
                }
                q('UPDATE departures SET package_id = ?, departure_date = ?, return_date = ? + INTERVAL ? DAY, total_seats = ?
                    WHERE departure_id = ?', [$pkgId, $date, $date, $nights, $seats, $depId]);
            } else {
                q('INSERT INTO departures (package_id, departure_date, return_date, total_seats) VALUES (?, ?, ? + INTERVAL ? DAY, ?)',
                  [$pkgId, $date, $date, $nights, $seats]);
                $depId = (int)$pdo->lastInsertId();
            }
            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if (($e->errorInfo[1] ?? 0) === 1062) {
                fail("$nation already has a departure on that date.", 409);
            }
            db_error($e);
        }
        respond(['departure_id' => $depId]);

    case 'departure_delete':
        $id = int_in(body(), 'departure_id');
        try {
            $n = q('DELETE FROM departures WHERE departure_id = ?', [$id])->rowCount();
        } catch (PDOException $e) {
            db_error($e);
        }
        if (!$n) fail('Departure not found.', 404);
        respond([]);

    case 'passengers':
        $rows = q(
            'SELECT ps.passenger_id, ps.full_name, ps.age, ps.note, s.booking_id, s.invoice_ref, s.full_name AS booker,
                    u.phone AS booker_phone, s.nation_name, s.package_name, s.departure_id, s.departure_date, s.status,
                    (s.status = \'pending\' AND s.payment_due_at < NOW()) AS is_expired
               FROM passengers ps
               JOIN v_booking_summary s ON s.booking_id = ps.booking_id
               JOIN users u ON u.user_id = s.user_id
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
        q('UPDATE passengers SET full_name = ?, age = ?, note = ? WHERE passenger_id = ?', [$name, $age, $note === '' ? null : $note, $id]);
        respond([]);

    case 'passenger_delete':
        $id = int_in(body(), 'passenger_id');
        if (!q('DELETE FROM passengers WHERE passenger_id = ?', [$id])->rowCount()) {
            fail('Passenger not found.', 404);
        }
        respond([]);

    default:
        fail('Unknown action.', 404);
}
