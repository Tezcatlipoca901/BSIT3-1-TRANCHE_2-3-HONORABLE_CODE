-- =====================================================================
--  Migration 001: package cover image and hotel box (2026-12-21)
--  For a waypointgo database imported BEFORE this change. It keeps all
--  your bookings and accounts, and it is safe to run more than once:
--  it adds only the columns that are missing and fills in only the
--  pictures that are still empty (a cover you changed is kept).
--  A fresh import of waypointgo.sql already includes all of this.
--
--    mysql -uroot -p waypointgo < database/migrations/001_package_images.sql
-- =====================================================================

-- Adds a tour_packages column only if it is not there yet.
DROP PROCEDURE IF EXISTS tmp_add_package_column;
DELIMITER $$
CREATE PROCEDURE tmp_add_package_column(IN p_column VARCHAR(64), IN p_definition VARCHAR(200))
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tour_packages' AND COLUMN_NAME = p_column) THEN
    SET @ddl = CONCAT('ALTER TABLE tour_packages ADD COLUMN ', p_column, ' ', p_definition);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$
DELIMITER ;

CALL tmp_add_package_column('cover_image_path', 'VARCHAR(255) NULL AFTER is_active');
CALL tmp_add_package_column('hotel_name',       'VARCHAR(100) NULL AFTER cover_image_path');
CALL tmp_add_package_column('hotel_image_path', 'VARCHAR(255) NULL AFTER hotel_name');
CALL tmp_add_package_column('hotel_caption',    'VARCHAR(150) NULL AFTER hotel_image_path');
DROP PROCEDURE tmp_add_package_column;

-- Default pictures from assets/ (the same values as waypointgo.sql), only where still empty.
UPDATE tour_packages p
  JOIN (SELECT 'Mondstadt' AS n, 'Goth Grand Hotel' AS h, 'Your base for the expedition' AS c
        UNION ALL SELECT 'Liyue', 'Wangshu Inn', 'Your base for the expedition'
        UNION ALL SELECT 'Inazuma', 'Komore Teahouse Suites', 'Your base for the expedition'
        UNION ALL SELECT 'Sumeru', 'Wikala Funduq', 'Your base for the expedition'
        UNION ALL SELECT 'Natlan', 'Toyac Springs', 'Natlan'
        UNION ALL SELECT 'Fontaine', 'Hotel Bouffes d''Ete', 'Breakfast and Wi-Fi included'
        UNION ALL SELECT 'Snezhnaya', 'Moreposok', 'Frost-bound valleys') x ON x.n = p.nation_name
   SET p.cover_image_path = COALESCE(NULLIF(p.cover_image_path, ''), CONCAT('assets/', LOWER(p.nation_name), '.png')),
       p.hotel_name       = COALESCE(NULLIF(p.hotel_name, ''), x.h),
       p.hotel_image_path = COALESCE(NULLIF(p.hotel_image_path, ''), CONCAT('assets/', LOWER(p.nation_name), '/itinerary.jpg')),
       p.hotel_caption    = COALESCE(NULLIF(p.hotel_caption, ''), x.c);
