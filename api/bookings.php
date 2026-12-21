<?php
/*  The signed-in customer's bookings.
      GET  bookings.php?action=mine
      POST bookings.php?action=create      { nation, departure_date, travelers, phone, notes, method }
      POST bookings.php?action=pay         { booking_id }   not for Pay at Agency (staff confirm those)
      POST bookings.php?action=cancel      { booking_id }   only before the departure date
      POST bookings.php?action=passengers  { booking_id, passengers: [{ passenger_id?, full_name, age, note }] }

    Card numbers, expiry, CVC and PayPal numbers are never sent here or stored (ERD rule).   */

require __DIR__ . '/_bootstrap.php';

$user = require_login();
$uid  = $user['user_id'];

/* Loads one of this user's bookings or stops with 404. */
function own_booking(int $bookingId, int $uid): array
{
    $b = q('SELECT * FROM bookings WHERE booking_id = ? AND user_id = ?', [$bookingId, $uid])->fetch();
    if (!$b) {
        fail('Booking not found.', 404);
    }
    return $b;
}

switch (action()) {

    case 'mine':
        $rows = q(
            'SELECT s.*, UNIX_TIMESTAMP(s.payment_due_at) * 1000 AS due_ms,
                    p.cover_image_path, p.hotel_image_path
               FROM v_booking_summary s
               LEFT JOIN tour_packages p ON p.nation_name = s.nation_name
              WHERE s.user_id = ?
              ORDER BY s.departure_date, s.booking_id',
            [$uid]
        )->fetchAll();

        $pax = [];
        if ($rows) {
            $ids = array_column($rows, 'booking_id');
            $in  = implode(',', array_fill(0, count($ids), '?'));
            foreach (q("SELECT passenger_id, booking_id, full_name, age, note FROM passengers
                         WHERE booking_id IN ($in) ORDER BY passenger_id", $ids) as $p) {
                $pax[$p['booking_id']][] = [
                    'passenger_id' => (int)$p['passenger_id'],
                    'full_name'    => $p['full_name'],
                    'age'          => (int)$p['age'],
                    'note'         => $p['note'],
                ];
            }
        }

        $today = date('Y-m-d');
        $out = [];
        foreach ($rows as $r) {
            $status = $r['status'];
            if ($status === 'confirmed' && $r['return_date'] < $today) {
                $status = 'completed';                         // display only: trip is over
            }
            $unpaid = $r['payment_status'] === 'unpaid' && $r['status'] === 'pending';
            if ($unpaid && (int)$r['due_ms'] < time() * 1000) {
                $status = 'expired';                           // display only: payment deadline passed
            }
            $out[] = [
                'booking_id'     => (int)$r['booking_id'],
                'ref'            => $r['invoice_ref'],
                'nation'         => $r['nation_name'],
                'departure_date' => $r['departure_date'],
                'return_date'    => $r['return_date'],
                'travelers'      => (int)$r['num_travelers'],
                'notes'          => $r['notes'],
                'total'          => (float)$r['total_amount'],
                'balance'        => $unpaid ? (float)$r['total_amount'] : 0.0,
                'due'            => $unpaid ? (int)$r['due_ms'] : 0,
                'method'         => $r['payment_method'],
                'payment_status' => $r['payment_status'],
                'status'         => $status,
                'can_pay'        => $unpaid && $status !== 'expired' && $r['payment_method'] !== 'Pay at Agency',
                'can_cancel'     => in_array($r['status'], ['pending', 'confirmed'], true) && $r['departure_date'] > $today,
                'passengers'     => $pax[$r['booking_id']] ?? [],
            ];
        }
        respond(['bookings' => $out]);

    case 'create':
        $in        = body();
        $nation    = str_in($in, 'nation', 30);
        $date      = str_in($in, 'departure_date', 10);
        $travelers = int_in($in, 'travelers');
        $phone     = str_in($in, 'phone', 20);
        $notes     = str_in($in, 'notes', 300);
        $method    = str_in($in, 'method', 20);

        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) fail('Pick an available departure date.');
        if ($travelers < 1 || $travelers > 50)          fail('Choose how many travelers are coming.');
        if (!in_array($method, PAYMENT_METHODS, true))  fail('Choose a payment method.');

        $dep = q('SELECT d.departure_id FROM departures d JOIN tour_packages p ON p.package_id = d.package_id
                   WHERE p.nation_name = ? AND d.departure_date = ?', [$nation, $date])->fetchColumn();
        if (!$dep) {
            fail('That departure date is not available for ' . $nation . '.', 404);
        }

        try {
            q('CALL sp_create_booking(?, ?, ?, ?, ?, @bid, @ref)', [$uid, (int)$dep, $travelers, $notes, $method])->closeCursor();
            $res = q('SELECT @bid AS booking_id, @ref AS invoice_ref')->fetch();
        } catch (PDOException $e) {
            db_error($e);
        }

        // Keep the phone number from the booking form on the account if it has none yet.
        if ($phone !== '' && ($user['phone'] ?? '') === '') {
            q('UPDATE users SET phone = ? WHERE user_id = ?', [$phone, $uid]);
            $_SESSION['user']['phone'] = $phone;
        }

        $inv = q('SELECT total_amount, UNIX_TIMESTAMP(payment_due_at) * 1000 AS due_ms FROM invoices WHERE booking_id = ?',
                 [$res['booking_id']])->fetch();
        respond([
            'booking_id' => (int)$res['booking_id'],
            'ref'        => $res['invoice_ref'],
            'total'      => (float)$inv['total_amount'],
            'due'        => (int)$inv['due_ms'],
        ], 201);

    case 'pay':
        $in = body();
        $b  = own_booking(int_in($in, 'booking_id'), $uid);
        try {
            q('CALL sp_pay_invoice(?, 0)', [(int)$b['booking_id']])->closeCursor();   // 0 = the customer, not staff
        } catch (PDOException $e) {
            db_error($e);
        }
        respond([]);

    case 'cancel':
        $in = body();
        $b  = own_booking(int_in($in, 'booking_id'), $uid);
        try {
            q('CALL sp_cancel_booking(?, ?)', [(int)$b['booking_id'], $uid])->closeCursor();
        } catch (PDOException $e) {
            db_error($e);
        }
        respond([]);

    case 'passengers':
        $in   = body();
        $b    = own_booking(int_in($in, 'booking_id'), $uid);
        $list = is_array($in['passengers'] ?? null) ? $in['passengers'] : [];

        if ($b['status'] === 'cancelled')               fail('This booking is cancelled.', 409);
        if (count($list) > (int)$b['num_travelers'])    fail('This booking is for ' . $b['num_travelers'] . ' traveler(s) only.');

        $clean = [];
        foreach ($list as $i => $p) {
            $name = str_in((array)$p, 'full_name', 60);
            $age  = filter_var($p['age'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 120]]);
            if ($name === '')    fail('Enter the full name of traveler ' . ($i + 1) . '.');
            if ($age === false)  fail('Enter a valid age (0-120) for ' . $name . '.');
            $note = str_in((array)$p, 'note', 300);
            $clean[] = ['id' => int_in((array)$p, 'passenger_id'), 'name' => $name, 'age' => $age, 'note' => $note === '' ? null : $note];
        }

        $pdo = db();
        try {
            $pdo->beginTransaction();
            $keep = array_filter(array_column($clean, 'id'));
            $existing = q('SELECT passenger_id FROM passengers WHERE booking_id = ?', [$b['booking_id']])->fetchAll(PDO::FETCH_COLUMN);
            foreach ($existing as $pid) {
                if (!in_array((int)$pid, $keep, true)) {
                    q('DELETE FROM passengers WHERE passenger_id = ?', [$pid]);
                }
            }
            foreach ($clean as $p) {
                if ($p['id'] && in_array($p['id'], array_map('intval', $existing), true)) {
                    q('UPDATE passengers SET full_name = ?, age = ?, note = ? WHERE passenger_id = ? AND booking_id = ?',
                      [$p['name'], $p['age'], $p['note'], $p['id'], $b['booking_id']]);
                } else {
                    q('INSERT INTO passengers (booking_id, full_name, age, note) VALUES (?, ?, ?, ?)',
                      [$b['booking_id'], $p['name'], $p['age'], $p['note']]);
                }
            }
            $pdo->commit();
        } catch (PDOException $e) {
            $pdo->rollBack();
            db_error($e);
        }
        respond([]);

    default:
        fail('Unknown action.', 404);
}
