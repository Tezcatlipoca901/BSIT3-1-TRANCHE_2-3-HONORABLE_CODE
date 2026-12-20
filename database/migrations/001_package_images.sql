-- =====================================================================
--  Migration 001: package cover image and hotel box (2026-12-21)
--  For a waypointgo database imported BEFORE this change. It keeps all
--  your bookings and accounts. A fresh import of waypointgo.sql already
--  includes these columns, so skip this file in that case.
--
--    mysql -uroot -p waypointgo < database/migrations/001_package_images.sql
-- =====================================================================
ALTER TABLE tour_packages
  ADD COLUMN cover_image_path VARCHAR(255) NULL AFTER is_active,
  ADD COLUMN hotel_name       VARCHAR(100) NULL AFTER cover_image_path,
  ADD COLUMN hotel_image_path VARCHAR(255) NULL AFTER hotel_name,
  ADD COLUMN hotel_caption    VARCHAR(150) NULL AFTER hotel_image_path;

UPDATE tour_packages p
  JOIN (SELECT 'Mondstadt' AS n, 'Goth Grand Hotel' AS h, 'Your base for the expedition' AS c
        UNION ALL SELECT 'Liyue', 'Wangshu Inn', 'Your base for the expedition'
        UNION ALL SELECT 'Inazuma', 'Komore Teahouse Suites', 'Your base for the expedition'
        UNION ALL SELECT 'Sumeru', 'Wikala Funduq', 'Your base for the expedition'
        UNION ALL SELECT 'Natlan', 'Toyac Springs', 'Natlan'
        UNION ALL SELECT 'Fontaine', 'Hotel Bouffes d''Ete', 'Breakfast and Wi-Fi included'
        UNION ALL SELECT 'Snezhnaya', 'Moreposok', 'Frost-bound valleys') x ON x.n = p.nation_name
   SET p.cover_image_path = CONCAT('assets/', LOWER(p.nation_name), '.png'),
       p.hotel_name       = x.h,
       p.hotel_image_path = CONCAT('assets/', LOWER(p.nation_name), '/itinerary.jpg'),
       p.hotel_caption    = x.c;
