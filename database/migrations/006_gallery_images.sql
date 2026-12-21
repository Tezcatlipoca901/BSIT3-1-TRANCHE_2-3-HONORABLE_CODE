-- =====================================================================
--  Migration 006: Gallery Images
--  Adds the gallery_images table (the photo carousel on each nation page) to a database
--  that was imported before it existed. Keeps every booking, account and other data.
--
--  Safe to run more than once: it only adds the photos that are missing, and it removes
--  rows with the wrong file names that the first version of this file added.
--  A fresh import of database/waypointgo.sql already has this table: you don't need this file then.
-- =====================================================================

USE waypointgo;

CREATE TABLE IF NOT EXISTS gallery_images (
  gallery_image_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id       INT UNSIGNED NOT NULL,
  image_path       VARCHAR(255) NOT NULL,
  caption          VARCHAR(150) NULL,
  display_order    TINYINT UNSIGNED NOT NULL DEFAULT 0,      -- 1, 2, 3 ... left to right in the carousel
  KEY idx_gallery_order (package_id, display_order),
  CONSTRAINT fk_gallery_package FOREIGN KEY (package_id)
    REFERENCES tour_packages (package_id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- The first version of this file pointed 21 photos at file names that do not exist.
DELETE FROM gallery_images WHERE image_path COLLATE utf8mb4_bin IN (
  'assets/mondstadt/Windswerpt pt1.jpg',
  'assets/liyue/MT AOCANG.jpg',
  'assets/liyue/MT AOCANG 2.jpg',
  'assets/liyue/wangzhu inn.jpg',
  'assets/liyue/wangzhu inn2.jpg',
  'assets/inazuma/Tenshukaku.jpg',
  'assets/natlan/TEPEACAC 1.jpg',
  'assets/natlan/Children of the Echoes Canyon.jpg',
  'assets/natlan/Children of the Echoes Canyon 2.jpg',
  'assets/sumeru/caravan ribat.jpg',
  'assets/sumeru/caravan ribat2.jpg',
  'assets/sumeru/gandharva ville.jpg',
  'assets/sumeru/Ghandara ville.jpg',
  'assets/sumeru/sumeru city.jpg',
  'assets/sumeru/sumeru city2.jpg',
  'assets/snezhnaya/Flamefeather Valley.jpg',
  'assets/snezhnaya/Flamefeather Valley(1).jpg',
  'assets/snezhnaya/Sretomiroresk.jpg',
  'assets/snezhnaya/Sretomiroresk(1).jpg',
  'assets/snezhnaya/Zapolyarny Palace.jpg',
  'assets/snezhnaya/Zapolyarny Palace(1).jpg');

CREATE TEMPORARY TABLE tmp_gallery (nation_name VARCHAR(30), image_path VARCHAR(255), caption VARCHAR(150), display_order TINYINT UNSIGNED);
INSERT INTO tmp_gallery VALUES
  ('Mondstadt', 'assets/mondstadt/cathedral.jpg', 'Cathedral of Mondstadt', 1),
  ('Mondstadt', 'assets/mondstadt/cathedral2.jpg', 'Cathedral Interior', 2),
  ('Mondstadt', 'assets/mondstadt/city of wind (1).jpg', 'City of Wind', 3),
  ('Mondstadt', 'assets/mondstadt/city of wind (2).jpg', 'City of Wind Vista', 4),
  ('Mondstadt', 'assets/mondstadt/windswept-pt1.jpg', 'Windswept Plains', 5),
  ('Mondstadt', 'assets/mondstadt/winswept pt2.jpg', 'Windswept Hills', 6),
  ('Liyue', 'assets/liyue/harbor.jpg', 'Liyue Harbor', 1),
  ('Liyue', 'assets/liyue/harbor2.jpg', 'Harbor at Dusk', 2),
  ('Liyue', 'assets/liyue/MT AOCANG.png', 'Mt. Aocang', 3),
  ('Liyue', 'assets/liyue/MT_AOCANG 2.png', 'Mt. Aocang Summit', 4),
  ('Liyue', 'assets/liyue/wangshu inn.jpg', 'Wangshu Inn', 5),
  ('Liyue', 'assets/liyue/wangshu inn2.png', 'Wangshu Inn at Night', 6),
  ('Inazuma', 'assets/inazuma/grand narukami shrine.jpg', 'Grand Narukami Shrine', 1),
  ('Inazuma', 'assets/inazuma/narukami.jpg', 'Narukami Island', 2),
  ('Inazuma', 'assets/inazuma/ritou.jpg', 'Ritou Port', 3),
  ('Inazuma', 'assets/inazuma/ritou(1).jpg', 'Ritou Village', 4),
  ('Inazuma', 'assets/inazuma/Tenshukaku.png', 'Tenshukaku', 5),
  ('Inazuma', 'assets/inazuma/tenshukaku.jpg', 'Tenshukaku Castle', 6),
  ('Natlan', 'assets/natlan/People of the Springs Basin.jpg', 'People of the Springs Basin', 1),
  ('Natlan', 'assets/natlan/People of the Springs Basin 2.jpg', 'Springs Basin Vista', 2),
  ('Natlan', 'assets/natlan/TEPEACAC 1.png', 'Tepeacac', 3),
  ('Natlan', 'assets/natlan/TEPEACAC 2.jpg', 'Tepeacac Peak', 4),
  ('Natlan', 'assets/natlan/Children of the Echoes Canyon.jfif', 'Children of the Echoes Canyon', 5),
  ('Natlan', 'assets/natlan/Children of the Echoes Canyon 2.jpeg', 'Echoes Canyon Vista', 6),
  ('Sumeru', 'assets/sumeru/caravan ribat.png', 'Caravan Ribat', 1),
  ('Sumeru', 'assets/sumeru/caravan ribat2.png', 'Caravan Ribat Outpost', 2),
  ('Sumeru', 'assets/sumeru/gandharva ville.png', 'Gandharva Ville', 3),
  ('Sumeru', 'assets/sumeru/Ghandarva ville.jpg', 'Gandharva Ville Canopy', 4),
  ('Sumeru', 'assets/sumeru/sumeru city.png', 'Sumeru City', 5),
  ('Sumeru', 'assets/sumeru/sumeru city2.png', 'Sumeru City Akademiya', 6),
  ('Snezhnaya', 'assets/snezhnaya/Flamefeather Valley.png', 'Flamefeather Valley', 1),
  ('Snezhnaya', 'assets/snezhnaya/Flamefeather Valley(1).png', 'Flamefeather Valley Peaks', 2),
  ('Snezhnaya', 'assets/snezhnaya/Sretomorozsk.png', 'Sretomorozsk', 3),
  ('Snezhnaya', 'assets/snezhnaya/Sretomorozsk(1).png', 'Sretomorozsk City', 4),
  ('Snezhnaya', 'assets/snezhnaya/Zapolyarny Palace.png', 'Zapolyarny Palace', 5),
  ('Snezhnaya', 'assets/snezhnaya/Zapolyarny Palace(1).png', 'Zapolyarny Palace Interior', 6),
  ('Fontaine', 'assets/fontaine/court of fountain.png', 'Court of Fontaine', 1),
  ('Fontaine', 'assets/fontaine/court of fountain2.png', 'Court of Fontaine Plaza', 2),
  ('Fontaine', 'assets/fontaine/fontaine 3.png', 'Fontaine District', 3),
  ('Fontaine', 'assets/fontaine/fontaine.jpg', 'Fontaine City', 4),
  ('Fontaine', 'assets/fontaine/lucine fountain.jpg', 'Lucine Fountain', 5),
  ('Fontaine', 'assets/fontaine/opera epiclese.jpg', 'Opera Epiclese', 6);
INSERT INTO gallery_images (package_id, image_path, caption, display_order)
SELECT p.package_id, t.image_path, t.caption, t.display_order
FROM tmp_gallery t JOIN tour_packages p ON p.nation_name = t.nation_name
WHERE NOT EXISTS (SELECT 1 FROM gallery_images g
                  WHERE g.package_id = p.package_id AND g.image_path COLLATE utf8mb4_bin = t.image_path COLLATE utf8mb4_bin);
DROP TEMPORARY TABLE tmp_gallery;
