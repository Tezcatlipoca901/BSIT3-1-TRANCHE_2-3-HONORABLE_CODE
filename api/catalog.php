<?php
/*  Public package catalog and seat availability (no sign-in needed).
      GET catalog.php?action=departures[&nation=Liyue]
          -> { packages: [...], departures: [...] }
             Each departure: departure_id, nation, date (YYYY-MM-DD), return_date, seats_available, bookable
      GET catalog.php?action=package&nation=Liyue
          -> { package: { nation, tagline, description, price, days, nights, cover, hotel,
                          itinerary[], places[], delicacies[] } }   for the nation page
      Image paths are relative to the site root (e.g. assets/liyue/spot-1.jpg).  */

require __DIR__ . '/_bootstrap.php';

switch (action()) {

    case 'departures':
        $packages = q(
            'SELECT package_id, nation_name AS nation, package_name, tagline, description,
                    price_per_person AS price, duration_days AS days, duration_nights AS nights,
                    cover_image_path, hotel_image_path, nation_name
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
            $p['cover'] = package_images($p)['cover'];
            unset($p['cover_image_path'], $p['nation_name']);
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

    case 'package':
        $p = q('SELECT * FROM tour_packages WHERE nation_name = ? AND is_active = 1', [trim((string)($_GET['nation'] ?? ''))])->fetch();
        if (!$p) fail('Package not found.', 404);
        $id = (int)$p['package_id'];
        respond(['package' => [
            'nation'      => $p['nation_name'],
            'tagline'     => $p['tagline'],
            'description' => $p['description'],
            'price'       => (float)$p['price_per_person'],
            'days'        => (int)$p['duration_days'],
            'nights'      => (int)$p['duration_nights'],
            'header'      => $p['header_image_path'],
            'footer'      => $p['footer_image_path'],
            'map'         => $p['map_image_path'],
            'cover'       => package_images($p)['cover'],
            'hotel'       => package_images($p)['hotel'],
            'itinerary'   => q('SELECT day_number AS day, title, description, overnight_hotel AS hotel FROM itinerary_days
                                 WHERE package_id = ? ORDER BY day_number', [$id])->fetchAll(),
            'places'      => array_map(fn($s) => $s + ['x' => (float)$s['map_x'] / 100, 'y' => (float)$s['map_y'] / 100],
                                 q('SELECT stop_name AS name, description, image_path AS image, map_x, map_y FROM featured_stops
                                     WHERE package_id = ? ORDER BY display_order, stop_id', [$id])->fetchAll()),
            'delicacies'  => q('SELECT dish_name AS name, description, image_path AS image, description_card_path AS card_back FROM delicacies
                                 WHERE package_id = ? ORDER BY delicacy_id', [$id])->fetchAll(),
            // A gallery holds up to 6 photos (GALLERY_MAX in admin.php); only the first 6 are ever shown.
            'gallery'     => q('SELECT image_path AS image, caption FROM gallery_images
                                 WHERE package_id = ? ORDER BY display_order, gallery_image_id LIMIT 6', [$id])->fetchAll(),
        ]]);

    default:
        fail('Unknown action.', 404);
}
