USE waypointgo;
-- Seed only the original package IDs on first installation. Preserve later removals.
SET @install_banners = NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'tour_packages'
    AND column_name IN ('header_image_path','footer_image_path'));
ALTER TABLE tour_packages
    ADD COLUMN IF NOT EXISTS header_image_path VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS footer_image_path VARCHAR(255) NULL;
UPDATE tour_packages
SET header_image_path = CONCAT('assets/', IF(package_id = 2, 'Liyue', LOWER(nation_name)), ' hero section v2.png'),
    footer_image_path = CONCAT('assets/', IF(package_id = 2, 'Liyue', LOWER(nation_name)), ' footer v2.png')
WHERE (package_id, nation_name) IN ((1,'Mondstadt'),(2,'Liyue'),(3,'Inazuma'),(4,'Sumeru'),(5,'Natlan'),(6,'Fontaine'),(7,'Snezhnaya'))
AND @install_banners;
