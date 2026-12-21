USE waypointgo;
ALTER TABLE tour_packages ADD COLUMN IF NOT EXISTS map_image_path VARCHAR(255) NULL AFTER cover_image_path;
ALTER TABLE featured_stops ADD COLUMN IF NOT EXISTS display_order TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER map_y;
UPDATE tour_packages SET map_image_path = CONCAT('assets/', LOWER(nation_name), '/map.png')
WHERE map_image_path IS NULL AND nation_name IN ('Mondstadt','Liyue','Inazuma','Sumeru','Natlan','Fontaine','Snezhnaya');
