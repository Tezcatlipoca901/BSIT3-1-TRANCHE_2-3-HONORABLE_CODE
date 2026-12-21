-- =====================================================================
--  Migration 006: Gallery Images
--  Adds a table to store scenic gallery images for each tour package
--  instead of hardcoding image paths in JavaScript
-- =====================================================================

USE waypointgo;

-- ---------------------------------------------------------------------
--  gallery_images - Scenic location photos shown in the gallery carousel
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gallery_images (
  gallery_image_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id       INT UNSIGNED NOT NULL,
  image_path       VARCHAR(255) NOT NULL,
  caption          VARCHAR(150) NULL,
  display_order    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  KEY idx_gallery_package (package_id),
  KEY idx_gallery_order (package_id, display_order),
  CONSTRAINT fk_gallery_package FOREIGN KEY (package_id)
    REFERENCES tour_packages (package_id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- Seed gallery images for existing packages
-- Mondstadt
INSERT INTO gallery_images (package_id, image_path, caption, display_order)
SELECT package_id, 'assets/mondstadt/cathedral.jpg', 'Cathedral of Mondstadt', 1
FROM tour_packages WHERE nation_name = 'Mondstadt'
UNION ALL
SELECT package_id, 'assets/mondstadt/cathedral2.jpg', 'Cathedral Interior', 2
FROM tour_packages WHERE nation_name = 'Mondstadt'
UNION ALL
SELECT package_id, 'assets/mondstadt/city of wind (1).jpg', 'City of Wind', 3
FROM tour_packages WHERE nation_name = 'Mondstadt'
UNION ALL
SELECT package_id, 'assets/mondstadt/city of wind (2).jpg', 'City of Wind Vista', 4
FROM tour_packages WHERE nation_name = 'Mondstadt'
UNION ALL
SELECT package_id, 'assets/mondstadt/Windswerpt pt1.jpg', 'Windswept Plains', 5
FROM tour_packages WHERE nation_name = 'Mondstadt'
UNION ALL
SELECT package_id, 'assets/mondstadt/winswept pt2.jpg', 'Windswept Hills', 6
FROM tour_packages WHERE nation_name = 'Mondstadt';

-- Liyue
INSERT INTO gallery_images (package_id, image_path, caption, display_order)
SELECT package_id, 'assets/liyue/harbor.jpg', 'Liyue Harbor', 1
FROM tour_packages WHERE nation_name = 'Liyue'
UNION ALL
SELECT package_id, 'assets/liyue/harbor2.jpg', 'Harbor at Dusk', 2
FROM tour_packages WHERE nation_name = 'Liyue'
UNION ALL
SELECT package_id, 'assets/liyue/MT AOCANG.jpg', 'Mt. Aocang', 3
FROM tour_packages WHERE nation_name = 'Liyue'
UNION ALL
SELECT package_id, 'assets/liyue/MT AOCANG 2.jpg', 'Mt. Aocang Summit', 4
FROM tour_packages WHERE nation_name = 'Liyue'
UNION ALL
SELECT package_id, 'assets/liyue/wangzhu inn.jpg', 'Wangshu Inn', 5
FROM tour_packages WHERE nation_name = 'Liyue'
UNION ALL
SELECT package_id, 'assets/liyue/wangzhu inn2.jpg', 'Wangshu Inn at Night', 6
FROM tour_packages WHERE nation_name = 'Liyue';

-- Inazuma
INSERT INTO gallery_images (package_id, image_path, caption, display_order)
SELECT package_id, 'assets/inazuma/grand narukami shrine.jpg', 'Grand Narukami Shrine', 1
FROM tour_packages WHERE nation_name = 'Inazuma'
UNION ALL
SELECT package_id, 'assets/inazuma/narukami.jpg', 'Narukami Island', 2
FROM tour_packages WHERE nation_name = 'Inazuma'
UNION ALL
SELECT package_id, 'assets/inazuma/ritou.jpg', 'Ritou Port', 3
FROM tour_packages WHERE nation_name = 'Inazuma'
UNION ALL
SELECT package_id, 'assets/inazuma/ritou(1).jpg', 'Ritou Village', 4
FROM tour_packages WHERE nation_name = 'Inazuma'
UNION ALL
SELECT package_id, 'assets/inazuma/Tenshukaku.jpg', 'Tenshukaku', 5
FROM tour_packages WHERE nation_name = 'Inazuma'
UNION ALL
SELECT package_id, 'assets/inazuma/tenshukaku.jpg', 'Tenshukaku Castle', 6
FROM tour_packages WHERE nation_name = 'Inazuma';

-- Natlan
INSERT INTO gallery_images (package_id, image_path, caption, display_order)
SELECT package_id, 'assets/natlan/People of the Springs Basin.jpg', 'People of the Springs Basin', 1
FROM tour_packages WHERE nation_name = 'Natlan'
UNION ALL
SELECT package_id, 'assets/natlan/People of the Springs Basin 2.jpg', 'Springs Basin Vista', 2
FROM tour_packages WHERE nation_name = 'Natlan'
UNION ALL
SELECT package_id, 'assets/natlan/TEPEACAC 1.jpg', 'Tepeacac', 3
FROM tour_packages WHERE nation_name = 'Natlan'
UNION ALL
SELECT package_id, 'assets/natlan/TEPEACAC 2.jpg', 'Tepeacac Peak', 4
FROM tour_packages WHERE nation_name = 'Natlan'
UNION ALL
SELECT package_id, 'assets/natlan/Children of the Echoes Canyon.jpg', 'Children of the Echoes Canyon', 5
FROM tour_packages WHERE nation_name = 'Natlan'
UNION ALL
SELECT package_id, 'assets/natlan/Children of the Echoes Canyon 2.jpg', 'Echoes Canyon Vista', 6
FROM tour_packages WHERE nation_name = 'Natlan';

-- Sumeru
INSERT INTO gallery_images (package_id, image_path, caption, display_order)
SELECT package_id, 'assets/sumeru/caravan ribat.jpg', 'Caravan Ribat', 1
FROM tour_packages WHERE nation_name = 'Sumeru'
UNION ALL
SELECT package_id, 'assets/sumeru/caravan ribat2.jpg', 'Caravan Ribat Outpost', 2
FROM tour_packages WHERE nation_name = 'Sumeru'
UNION ALL
SELECT package_id, 'assets/sumeru/gandharva ville.jpg', 'Gandharva Ville', 3
FROM tour_packages WHERE nation_name = 'Sumeru'
UNION ALL
SELECT package_id, 'assets/sumeru/Ghandara ville.jpg', 'Gandharva Ville Canopy', 4
FROM tour_packages WHERE nation_name = 'Sumeru'
UNION ALL
SELECT package_id, 'assets/sumeru/sumeru city.jpg', 'Sumeru City', 5
FROM tour_packages WHERE nation_name = 'Sumeru'
UNION ALL
SELECT package_id, 'assets/sumeru/sumeru city2.jpg', 'Sumeru City Akademiya', 6
FROM tour_packages WHERE nation_name = 'Sumeru';

-- Snezhnaya
INSERT INTO gallery_images (package_id, image_path, caption, display_order)
SELECT package_id, 'assets/snezhnaya/Flamefeather Valley.jpg', 'Flamefeather Valley', 1
FROM tour_packages WHERE nation_name = 'Snezhnaya'
UNION ALL
SELECT package_id, 'assets/snezhnaya/Flamefeather Valley(1).jpg', 'Flamefeather Valley Peaks', 2
FROM tour_packages WHERE nation_name = 'Snezhnaya'
UNION ALL
SELECT package_id, 'assets/snezhnaya/Sretomiroresk.jpg', 'Sretomiroresk', 3
FROM tour_packages WHERE nation_name = 'Snezhnaya'
UNION ALL
SELECT package_id, 'assets/snezhnaya/Sretomiroresk(1).jpg', 'Sretomiroresk City', 4
FROM tour_packages WHERE nation_name = 'Snezhnaya'
UNION ALL
SELECT package_id, 'assets/snezhnaya/Zapolyarny Palace.jpg', 'Zapolyarny Palace', 5
FROM tour_packages WHERE nation_name = 'Snezhnaya'
UNION ALL
SELECT package_id, 'assets/snezhnaya/Zapolyarny Palace(1).jpg', 'Zapolyarny Palace Interior', 6
FROM tour_packages WHERE nation_name = 'Snezhnaya';

-- Fontaine
INSERT INTO gallery_images (package_id, image_path, caption, display_order)
SELECT package_id, 'assets/fontaine/court of fountain.png', 'Court of Fontaine', 1
FROM tour_packages WHERE nation_name = 'Fontaine'
UNION ALL
SELECT package_id, 'assets/fontaine/court of fountain2.png', 'Court of Fontaine Plaza', 2
FROM tour_packages WHERE nation_name = 'Fontaine'
UNION ALL
SELECT package_id, 'assets/fontaine/fontaine 3.png', 'Fontaine District', 3
FROM tour_packages WHERE nation_name = 'Fontaine'
UNION ALL
SELECT package_id, 'assets/fontaine/fontaine.jpg', 'Fontaine City', 4
FROM tour_packages WHERE nation_name = 'Fontaine'
UNION ALL
SELECT package_id, 'assets/fontaine/lucine fountain.jpg', 'Lucine Fountain', 5
FROM tour_packages WHERE nation_name = 'Fontaine'
UNION ALL
SELECT package_id, 'assets/fontaine/opera epiclese.jpg', 'Opera Epiclese', 6
FROM tour_packages WHERE nation_name = 'Fontaine';
