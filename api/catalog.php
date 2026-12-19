<?php
/*  Public package catalog and seat availability (no sign-in needed).
      GET catalog.php?action=departures[&nation=Liyue]
          -> { packages: [...], departures: [...] }
             Each departure: departure_id, nation, date (YYYY-MM-DD), return_date, seats_available, bookable  */

require __DIR__ . '/_bootstrap.php';

switch (action()) {

    case 'departures':
        $packages = q(
            'SELECT package_id, nation_name AS nation, package_name, tagline, description,
                    price_per_person AS price, duration_days AS days, duration_nights AS nights
               FROM tour_packages
              WHERE is_active = 1
              ORDER BY package_id'
        )->fetchAll();

        $sql = 'SELECT departure_id, nation_name AS nation, departure_date AS date, return_date,
                       total_seats, seats_available, is_bookable AS bookable
                  FROM v_departure_availability
                 WHERE package_id IN (SELECT package_id FROM tour_packages WHERE is_active = 1)';
        $params = [];
        $nation = trim((string)($_GET['nation'] ?? ''));
        if ($nation !== '') {
            $sql .= ' AND nation_name = ?';
            $params[] = $nation;
        }
        $departures = q($sql . ' ORDER BY departure_date, nation_name', $params)->fetchAll();

        foreach ($packages as &$p) {
            $p['package_id'] = (int)$p['package_id'];
            $p['price'] = (float)$p['price'];
            $p['days'] = (int)$p['days'];
            $p['nights'] = (int)$p['nights'];
        }
        foreach ($departures as &$d) {
            $d['departure_id'] = (int)$d['departure_id'];
            $d['total_seats'] = (int)$d['total_seats'];
            $d['seats_available'] = max(0, (int)$d['seats_available']);
            $d['bookable'] = (bool)$d['bookable'];
        }
        respond(['packages' => $packages, 'departures' => $departures]);

    default:
        fail('Unknown action.', 404);
}
