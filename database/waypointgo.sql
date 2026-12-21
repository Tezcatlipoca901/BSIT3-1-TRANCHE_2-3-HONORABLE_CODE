-- =====================================================================
--  WaypointGO database - matches ERD v4 (WaypointGO_ERD_v4.drawio)
--  MySQL 8.x (Laragon).  Import with:
--    mysql -uroot -p < database/waypointgo.sql
--  or HeidiSQL: File > Run SQL file...
--
--  Re-running this file DROPS and rebuilds the whole `waypointgo` database.
--
--  Tables (13):
--    users, inquiries, tour_packages, departures, bookings, invoices,
--    invoice_items, passengers, featured_stops, itinerary_days, delicacies,
--    gallery_images, activity_logs
--
--  Helpers (not tables, so they are not on the ERD):
--    v_departure_availability  available seats = total_seats - travelers booked (ERD legend)
--                              Seats are held by confirmed bookings and by pending bookings that are still
--                              before their payment deadline. Once the deadline passes the seats go back on sale.
--    v_booking_summary         one row per booking for the My Bookings page
--    v_admin_kpis              the four KPI cards on the admin dashboard (ERD legend)
--    sp_create_booking         booking + invoice + invoice item in one transaction
--    sp_pay_invoice            marks an invoice paid and confirms the booking (customer or staff)
--    sp_cancel_booking         cancels a customer's booking before its departure date
--    trg_passengers_limit      passengers on a booking cannot exceed num_travelers
--
--  ERD rules and where they are enforced:
--    Invoice total = sum of its invoice_items amounts ..... sp_create_booking
--    return_date = departure_date + the package's nights .. seed data below
--    Passengers on a booking = num_travelers .............. trg_passengers_limit (never more)
--    Package/departure with bookings is deactivated,
--      not deleted ....................................... ON DELETE RESTRICT foreign keys
--    Card number, expiry, CVC and PayPal number are
--      never stored ...................................... no columns exist for them
-- =====================================================================

DROP DATABASE IF EXISTS waypointgo;
CREATE DATABASE waypointgo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE waypointgo;

-- ---------------------------------------------------------------------
--  users
-- ---------------------------------------------------------------------
CREATE TABLE users (
  user_id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name      VARCHAR(60)  NOT NULL,
  email          VARCHAR(254) NOT NULL,
  phone          VARCHAR(20)  NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,              -- PHP password_hash(), never plain text
  role           ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  tour_packages
-- ---------------------------------------------------------------------
CREATE TABLE tour_packages (
  package_id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nation_name       VARCHAR(30)   NOT NULL,
  package_name      VARCHAR(100)  NOT NULL,
  tagline           VARCHAR(150)  NOT NULL,
  description       TEXT          NOT NULL,
  price_per_person  DECIMAL(10,2) NOT NULL,
  duration_days     TINYINT UNSIGNED NOT NULL,
  duration_nights   TINYINT UNSIGNED NOT NULL,
  is_active         BOOLEAN       NOT NULL DEFAULT TRUE,
  cover_image_path  VARCHAR(255)  NULL,                -- package card picture (admin + home page)
  header_image_path VARCHAR(255) NULL,
  footer_image_path VARCHAR(255) NULL,
  map_image_path    VARCHAR(255) NULL,
  hotel_name        VARCHAR(100)  NULL,                -- the "base for the expedition" box on the nation page
  hotel_image_path  VARCHAR(255)  NULL,
  hotel_caption     VARCHAR(150)  NULL,
  updated_by        INT UNSIGNED  NULL,                -- admin who last edited it
  UNIQUE KEY uq_packages_nation (nation_name),
  CONSTRAINT fk_packages_updated_by FOREIGN KEY (updated_by)
    REFERENCES users (user_id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT chk_packages_price  CHECK (price_per_person > 0),
  CONSTRAINT chk_packages_days   CHECK (duration_days > 0)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  departures  (seat inventory: one row per departure date)
-- ---------------------------------------------------------------------
CREATE TABLE departures (
  departure_id    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id      INT UNSIGNED NOT NULL,
  departure_date  DATE NOT NULL,
  return_date     DATE NOT NULL,
  total_seats     SMALLINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_departure (package_id, departure_date),
  KEY idx_departures_date (departure_date),
  CONSTRAINT fk_departures_package FOREIGN KEY (package_id)
    REFERENCES tour_packages (package_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_departures_dates CHECK (return_date > departure_date),
  CONSTRAINT chk_departures_seats CHECK (total_seats > 0)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  inquiries  ("Ask a Question" / inquiry form; guests can send one too)
-- ---------------------------------------------------------------------
CREATE TABLE inquiries (
  inquiry_id    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NULL,
  full_name     VARCHAR(60)  NOT NULL,
  email         VARCHAR(254) NOT NULL,
  phone         VARCHAR(20)  NULL,
  package_id    INT UNSIGNED NULL,
  message       TEXT         NOT NULL,
  status        ENUM('new','replied','closed') NOT NULL DEFAULT 'new',
  submitted_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_inquiries_status (status),
  CONSTRAINT fk_inquiries_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_inquiries_package FOREIGN KEY (package_id)
    REFERENCES tour_packages (package_id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  bookings
-- ---------------------------------------------------------------------
CREATE TABLE bookings (
  booking_id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        INT UNSIGNED NOT NULL,
  departure_id   INT UNSIGNED NOT NULL,
  num_travelers  TINYINT UNSIGNED NOT NULL,
  notes          VARCHAR(300) NULL,                   -- "Special Request/s" on the booking form
  status         ENUM('pending','confirmed','cancelled') NOT NULL DEFAULT 'pending',
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bookings_user (user_id),
  KEY idx_bookings_departure (departure_id),
  KEY idx_bookings_status (status),
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_bookings_departure FOREIGN KEY (departure_id)
    REFERENCES departures (departure_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_bookings_travelers CHECK (num_travelers > 0)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  invoices  (exactly one per booking)
-- ---------------------------------------------------------------------
CREATE TABLE invoices (
  invoice_id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id      INT UNSIGNED NOT NULL,
  invoice_ref     VARCHAR(10)  NOT NULL,              -- INV-000001  (shown to the customer)
  total_amount    DECIMAL(10,2) NOT NULL,
  payment_method  ENUM('Credit Card','PayPal','Pay at Agency') NOT NULL,
  payment_status  ENUM('unpaid','paid') NOT NULL DEFAULT 'unpaid',
  payment_due_at  DATETIME     NOT NULL,              -- drives the My Bookings countdown
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_invoices_booking (booking_id),
  UNIQUE KEY uq_invoices_ref (invoice_ref),
  CONSTRAINT fk_invoices_booking FOREIGN KEY (booking_id)
    REFERENCES bookings (booking_id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  invoice_items  (itemized lines on the invoice)
-- ---------------------------------------------------------------------
CREATE TABLE invoice_items (
  item_id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id   INT UNSIGNED NOT NULL,
  description  VARCHAR(100) NOT NULL,
  quantity     SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  unit_price   DECIMAL(10,2) NOT NULL,
  amount       DECIMAL(10,2) AS (quantity * unit_price) STORED,
  KEY idx_items_invoice (invoice_id),
  CONSTRAINT fk_items_invoice FOREIGN KEY (invoice_id)
    REFERENCES invoices (invoice_id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_items_qty CHECK (quantity > 0)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  passengers
-- ---------------------------------------------------------------------
CREATE TABLE passengers (
  passenger_id  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id    INT UNSIGNED NOT NULL,
  full_name     VARCHAR(60)  NOT NULL,
  age           TINYINT UNSIGNED NOT NULL,
  note          VARCHAR(300) NULL,
  KEY idx_passengers_booking (booking_id),
  CONSTRAINT fk_passengers_booking FOREIGN KEY (booking_id)
    REFERENCES bookings (booking_id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_passengers_age CHECK (age <= 120)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  featured_stops  (the 3 map pins / photo cards on each nation page)
--  map_x / map_y are percentages of the map image (the page's --p1x/--p1y x 100)
-- ---------------------------------------------------------------------
CREATE TABLE featured_stops (
  stop_id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id   INT UNSIGNED NOT NULL,
  stop_name    VARCHAR(100) NOT NULL,
  description  TEXT         NOT NULL,
  image_path   VARCHAR(255) NOT NULL,
  map_x        DECIMAL(5,2) NOT NULL,
  map_y        DECIMAL(5,2) NOT NULL,
  display_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  KEY idx_stops_package (package_id),
  CONSTRAINT fk_stops_package FOREIGN KEY (package_id)
    REFERENCES tour_packages (package_id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  itinerary_days
-- ---------------------------------------------------------------------
CREATE TABLE itinerary_days (
  day_id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id       INT UNSIGNED NOT NULL,
  day_number       TINYINT UNSIGNED NOT NULL,
  title            VARCHAR(100) NOT NULL,
  description      TEXT         NOT NULL,
  overnight_hotel  VARCHAR(100) NULL,                 -- NULL on the last day (no overnight stay)
  UNIQUE KEY uq_itinerary_day (package_id, day_number),
  CONSTRAINT fk_days_package FOREIGN KEY (package_id)
    REFERENCES tour_packages (package_id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  delicacies
-- ---------------------------------------------------------------------
CREATE TABLE delicacies (
  description_card_path VARCHAR(255) NULL,
  delicacy_id  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id   INT UNSIGNED NOT NULL,
  dish_name    VARCHAR(100) NOT NULL,
  description  TEXT         NULL,                     -- the nation pages have no dish descriptions yet
  star_rating  TINYINT UNSIGNED NULL,                 -- 1-5; the pages have no ratings yet
  image_path   VARCHAR(255) NOT NULL,
  KEY idx_delicacies_package (package_id),
  CONSTRAINT fk_delicacies_package FOREIGN KEY (package_id)
    REFERENCES tour_packages (package_id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_delicacies_rating CHECK (star_rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  gallery_images  (the photo carousel on each nation page)
-- ---------------------------------------------------------------------
CREATE TABLE gallery_images (
  gallery_image_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id       INT UNSIGNED NOT NULL,
  image_path       VARCHAR(255) NOT NULL,
  caption          VARCHAR(150) NULL,
  display_order    TINYINT UNSIGNED NOT NULL DEFAULT 0,      -- 1, 2, 3 ... left to right in the carousel
  KEY idx_gallery_order (package_id, display_order),
  CONSTRAINT fk_gallery_package FOREIGN KEY (package_id)
    REFERENCES tour_packages (package_id) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- Admin Activity Log: one row per admin action, written by api/admin.php in the same request as the
-- action, so the time and the admin cannot be faked. Rows are kept when an admin account is removed.
CREATE TABLE activity_logs (
  log_id       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  admin_id     INT UNSIGNED NULL,                     -- NULL for a failed sign-in by an unknown email
  actor_name   VARCHAR(100) NOT NULL,                 -- name at the time (accounts can be renamed)
  category     ENUM('booking','package','passenger','team','signin','system','inquiry') NOT NULL,
  action       VARCHAR(60)  NOT NULL,                 -- e.g. Confirmed booking, Edited package
  title        VARCHAR(150) NOT NULL,
  detail       VARCHAR(255) NULL,
  target_type  ENUM('booking','package','passenger','inquiry','none') NOT NULL DEFAULT 'none',
  target_id    VARCHAR(30)  NULL,                     -- invoice ref, package id, passenger id or inquiry id
  changes      JSON         NULL,                     -- [{field, before, after}] for the Before/After view
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_activity_created (created_at),
  KEY idx_activity_admin (admin_id),
  CONSTRAINT fk_activity_admin FOREIGN KEY (admin_id)
    REFERENCES users (user_id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;


-- =====================================================================
--  VIEWS
-- =====================================================================

-- Package catalog + seat availability. Filter it with WHERE, e.g.
--   SELECT * FROM v_departure_availability
--   WHERE is_bookable = 1 AND nation_name = 'Liyue'
--     AND departure_date BETWEEN '2027-01-01' AND '2027-01-31'
--     AND price_per_person <= 16000 AND duration_days = 4 AND seats_available >= 2
--   ORDER BY departure_date;
CREATE VIEW v_departure_availability AS
SELECT
  d.departure_id,
  p.package_id,
  p.nation_name,
  p.package_name,
  p.tagline,
  p.description,
  p.duration_days,
  p.duration_nights,
  CONCAT(p.duration_days, ' Days / ', p.duration_nights, ' Nights') AS duration_label,
  p.price_per_person,
  d.departure_date,
  d.return_date,
  d.total_seats,
  COALESCE(b.booked, 0)                 AS seats_booked,
  d.total_seats - COALESCE(b.booked, 0) AS seats_available,
  (p.is_active = 1
     AND d.departure_date > CURDATE()
     AND d.total_seats - COALESCE(b.booked, 0) > 0) AS is_bookable
FROM departures d
JOIN tour_packages p ON p.package_id = d.package_id
LEFT JOIN (
  SELECT bk.departure_id, SUM(bk.num_travelers) AS booked
  FROM bookings bk
  JOIN invoices i ON i.booking_id = bk.booking_id
  WHERE bk.status = 'confirmed'
     OR (bk.status = 'pending' AND i.payment_due_at >= NOW())   -- an expired booking no longer holds seats
  GROUP BY bk.departure_id
) b ON b.departure_id = d.departure_id;

-- My Bookings page: one row per booking with its invoice and countdown.
--   SELECT * FROM v_booking_summary WHERE user_id = ? ORDER BY departure_date;
CREATE VIEW v_booking_summary AS
SELECT
  bk.booking_id,
  bk.user_id,
  u.full_name,
  u.email,
  bk.departure_id,
  p.nation_name,
  p.package_name,
  d.departure_date,
  d.return_date,
  bk.num_travelers,
  bk.notes,
  bk.status,
  bk.created_at,
  i.invoice_id,
  i.invoice_ref,
  i.total_amount,
  i.payment_method,
  i.payment_status,
  i.payment_due_at,
  CASE WHEN bk.status = 'pending' AND i.payment_status = 'unpaid'
       THEN GREATEST(TIMESTAMPDIFF(SECOND, NOW(), i.payment_due_at), 0)
  END AS seconds_to_deadline,
  (SELECT COUNT(*) FROM passengers ps WHERE ps.booking_id = bk.booking_id) AS passengers_entered
FROM bookings bk
JOIN users u         ON u.user_id      = bk.user_id
JOIN departures d    ON d.departure_id = bk.departure_id
JOIN tour_packages p ON p.package_id   = d.package_id
LEFT JOIN invoices i ON i.booking_id   = bk.booking_id;

-- Admin dashboard KPI cards.
CREATE VIEW v_admin_kpis AS
SELECT
  (SELECT COUNT(*) FROM bookings)                                     AS total_bookings,
  (SELECT COUNT(*) FROM bookings WHERE status = 'pending')            AS pending_bookings,
  (SELECT COUNT(*) FROM bookings WHERE status = 'confirmed')          AS confirmed_bookings,
  (SELECT COUNT(*) FROM tour_packages WHERE is_active = 1)            AS active_packages,
  (SELECT COALESCE(SUM(i.total_amount), 0)
     FROM invoices i JOIN bookings b ON b.booking_id = i.booking_id
    WHERE i.payment_status = 'paid' AND b.status <> 'cancelled')    AS total_revenue;


-- =====================================================================
--  TRIGGERS
-- =====================================================================
DELIMITER $$

-- Passengers on a booking cannot exceed num_travelers.
CREATE TRIGGER trg_passengers_limit
BEFORE INSERT ON passengers
FOR EACH ROW
BEGIN
  DECLARE v_travelers INT;
  DECLARE v_count INT;
  SELECT num_travelers INTO v_travelers FROM bookings WHERE booking_id = NEW.booking_id;
  SELECT COUNT(*) INTO v_count FROM passengers WHERE booking_id = NEW.booking_id;
  IF v_count >= v_travelers THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This booking already has a record for every traveler.';
  END IF;
END$$


-- =====================================================================
--  STORED PROCEDURES  (call these from PHP instead of raw INSERTs)
-- =====================================================================

-- Creates the booking, its invoice and the itemized package line in one transaction.
-- Locks the departure row so two people cannot take the last seat.
-- Payment due: 3 days after booking, or by the end of the day before departure if that is sooner.
-- Seats held by bookings whose payment deadline passed are free again.
--
--   CALL sp_create_booking(1, 20, 2, 'Vegetarian meals', 'PayPal', @booking_id, @invoice_ref);
--   SELECT @booking_id, @invoice_ref;
CREATE PROCEDURE sp_create_booking(
  IN  p_user_id        INT UNSIGNED,
  IN  p_departure_id   INT UNSIGNED,
  IN  p_num_travelers  TINYINT UNSIGNED,
  IN  p_notes          VARCHAR(300),
  IN  p_payment_method VARCHAR(20),
  OUT p_booking_id     INT UNSIGNED,
  OUT p_invoice_ref    VARCHAR(10)
)
BEGIN
  DECLARE v_seats   INT;
  DECLARE v_depart  DATE;
  DECLARE v_return  DATE;
  DECLARE v_price   DECIMAL(10,2);
  DECLARE v_nation  VARCHAR(30);
  DECLARE v_days    INT;
  DECLARE v_nights  INT;
  DECLARE v_active  TINYINT;
  DECLARE v_booked  INT;
  DECLARE v_invoice INT UNSIGNED;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_num_travelers IS NULL OR p_num_travelers < 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'At least one traveler is required.';
  END IF;

  START TRANSACTION;

  SELECT d.total_seats, d.departure_date, d.return_date,
         p.price_per_person, p.nation_name, p.duration_days, p.duration_nights, p.is_active
    INTO v_seats, v_depart, v_return,
         v_price, v_nation, v_days, v_nights, v_active
    FROM departures d
    JOIN tour_packages p ON p.package_id = d.package_id
   WHERE d.departure_id = p_departure_id
   FOR UPDATE;

  IF v_seats IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Departure not found.';
  END IF;
  IF v_active = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This package is not open for booking.';
  END IF;
  IF v_depart <= CURDATE() THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This departure date has already passed.';
  END IF;

  SELECT COALESCE(SUM(bk.num_travelers), 0) INTO v_booked
    FROM bookings bk
    JOIN invoices i ON i.booking_id = bk.booking_id
   WHERE bk.departure_id = p_departure_id
     AND (bk.status = 'confirmed' OR (bk.status = 'pending' AND i.payment_due_at >= NOW()));

  IF v_booked + p_num_travelers > v_seats THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Not enough seats left for this departure.';
  END IF;

  INSERT INTO bookings (user_id, departure_id, num_travelers, notes)
  VALUES (p_user_id, p_departure_id, p_num_travelers, NULLIF(TRIM(p_notes), ''));
  SET p_booking_id = LAST_INSERT_ID();

  SET p_invoice_ref = CONCAT('INV-', LPAD(p_booking_id, 6, '0'));
  INSERT INTO invoices (booking_id, invoice_ref, total_amount, payment_method, payment_due_at)
  VALUES (p_booking_id, p_invoice_ref, 0, p_payment_method,
          LEAST(NOW() + INTERVAL 3 DAY, TIMESTAMP(v_depart) - INTERVAL 1 SECOND));   -- 23:59:59 the day before
  SET v_invoice = LAST_INSERT_ID();

  INSERT INTO invoice_items (invoice_id, description, quantity, unit_price)
  VALUES (v_invoice,
          CONCAT(v_nation, ' Expedition ', v_days, 'D/', v_nights, 'N, ',
                 DATE_FORMAT(v_depart, '%b %e'), ' - ', DATE_FORMAT(v_return, '%b %e, %Y')),
          p_num_travelers, v_price);

  -- ERD rule: invoice total = sum of its invoice_items amounts
  UPDATE invoices
     SET total_amount = (SELECT SUM(amount) FROM invoice_items WHERE invoice_id = v_invoice)
   WHERE invoice_id = v_invoice;

  COMMIT;
END$$

-- Marks the invoice paid and confirms the booking.
--   p_by_staff = 0: the customer's "Pay Balance". Refused for Pay at Agency (paid at the office) and once
--                   the payment deadline (invoices.payment_due_at) has passed: the booking has expired.
--   p_by_staff = 1: an admin's "Confirm Booking". A late payment can still be confirmed before the trip
--                   departs, but only if its seats (released at the deadline) are still free.
--   CALL sp_pay_invoice(1, 0);
CREATE PROCEDURE sp_pay_invoice(IN p_booking_id INT UNSIGNED, IN p_by_staff TINYINT)
BEGIN
  DECLARE v_status    VARCHAR(10);
  DECLARE v_paid      VARCHAR(10);
  DECLARE v_due       DATETIME;
  DECLARE v_method    VARCHAR(20);
  DECLARE v_dep       INT UNSIGNED;
  DECLARE v_travelers INT;
  DECLARE v_depart    DATE;
  DECLARE v_seats     INT;
  DECLARE v_held      INT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  SELECT b.status, i.payment_status, i.payment_due_at, i.payment_method, b.departure_id, b.num_travelers
    INTO v_status, v_paid, v_due, v_method, v_dep, v_travelers
    FROM bookings b JOIN invoices i ON i.booking_id = b.booking_id
   WHERE b.booking_id = p_booking_id
   FOR UPDATE;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Booking not found.';
  END IF;
  IF v_status = 'cancelled' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This booking is cancelled.';
  END IF;
  IF v_paid = 'paid' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This invoice is already paid.';
  END IF;
  IF v_method = 'Pay at Agency' AND NOT p_by_staff THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This booking is paid at the WaypointGO office. Our staff will confirm it once you have paid there.';
  END IF;
  IF v_due < NOW() THEN
    IF NOT p_by_staff THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The payment deadline for this booking has passed, so it can no longer be paid. Please make a new booking.';
    END IF;
    -- Late payment confirmed by staff: its seats were released at the deadline, so take them back only if still free.
    SELECT departure_date, total_seats INTO v_depart, v_seats FROM departures WHERE departure_id = v_dep FOR UPDATE;
    IF v_depart <= CURDATE() THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This trip has already departed, so the booking can no longer be confirmed.';
    END IF;
    SELECT COALESCE(SUM(bk.num_travelers), 0) INTO v_held
      FROM bookings bk JOIN invoices i ON i.booking_id = bk.booking_id
     WHERE bk.departure_id = v_dep AND bk.booking_id <> p_booking_id
       AND (bk.status = 'confirmed' OR (bk.status = 'pending' AND i.payment_due_at >= NOW()));
    IF v_held + v_travelers > v_seats THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The payment deadline passed and its seats went to other travelers. This departure no longer has enough seats.';
    END IF;
  END IF;

  UPDATE invoices SET payment_status = 'paid' WHERE booking_id = p_booking_id;
  UPDATE bookings SET status = 'confirmed'    WHERE booking_id = p_booking_id;

  COMMIT;
END$$

-- A customer cancels their own booking; its seats go back to the departure automatically.
-- Pass the user_id so a customer can only cancel their own booking.
-- Refused from the departure date on: a trip that has started or ended cannot be cancelled online.
--   CALL sp_cancel_booking(1, 1);
CREATE PROCEDURE sp_cancel_booking(
  IN p_booking_id INT UNSIGNED,
  IN p_user_id    INT UNSIGNED
)
BEGIN
  DECLARE v_status VARCHAR(10);
  DECLARE v_depart DATE;

  SELECT b.status, d.departure_date INTO v_status, v_depart
    FROM bookings b JOIN departures d ON d.departure_id = b.departure_id
   WHERE b.booking_id = p_booking_id AND b.user_id = p_user_id;

  IF v_status IS NULL OR v_status NOT IN ('pending','confirmed') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Booking not found or it can no longer be cancelled.';
  END IF;
  IF v_depart <= CURDATE() THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This trip has already started or ended, so it can no longer be cancelled online. Please contact us.';
  END IF;

  UPDATE bookings SET status = 'cancelled'
   WHERE booking_id = p_booking_id AND user_id = p_user_id AND status IN ('pending','confirmed');
END$$

DELIMITER ;


-- =====================================================================
--  SEED DATA
-- =====================================================================

-- Demo accounts (test passwords, bcrypt-hashed):
--   customer@waypointgo.test / Client@123
--   admin@waypointgo.test    / Director@123
INSERT INTO users (full_name, email, phone, password_hash, role) VALUES
  ('Lumine Traveler', 'customer@waypointgo.test', '+63 917 555 0101',
   '$2y$10$oIoynwXQsKYg7TWhQnhldeI6xV1oUKZms4e0UEK47F7.mYgP49rpC', 'customer'),
  ('Katheryne', 'admin@waypointgo.test', '+01 019 099 1893',
   '$2y$10$OCOokFX10zCre1Ulk8EQv.gB.DTqqVMmHgbpAT8sXtxQviCIjzqie', 'admin');

-- Packages: price, duration and description from script/form.js; tagline from each nation page's hero.
INSERT INTO tour_packages (nation_name, package_name, tagline, description, price_per_person, duration_days, duration_nights) VALUES
  ('Mondstadt', 'Mondstadt Expedition', 'The City of Freedom Expedition',
   'Experience the romantic charm of windmills, rolling green hills, and historic stone architecture. Perfect for travelers looking for a relaxing nature getaway.',
   12500.00, 3, 2),
  ('Liyue', 'Liyue Expedition', 'The Harbor of Stone and Commerce',
   'A bustling port city tour blending breathtaking mountain ranges, ancient folklore, and world-class culinary adventures.',
   15000.00, 4, 3),
  ('Inazuma', 'Inazuma Expedition', 'The Realm of Eternal Thunder',
   'Discover a culturally rich archipelago featuring striking purple foliage, traditional shrines, and serene coastal views.',
   18000.00, 4, 3),
  ('Sumeru', 'Sumeru Expedition', 'The City of Wisdom & Rainforest Retreat',
   'A dual-environment journey taking you from the majestic halls of learning to the dense, mystical canopies of the rainforest.',
   14000.00, 3, 3),
  ('Natlan', 'Natlan Expedition', 'The Land of Ash, Hot Springs, and Valor',
   'An energetic adventure featuring dramatic volcanic landscapes, therapeutic thermal springs, and vibrant tribal festivals.',
   16500.00, 4, 3),
  ('Fontaine', 'Fontaine Expedition', 'The Capital of Justice, Steam, and Aquanics',
   'Step into a picturesque hub of art, fashion, and advanced clockwork engineering surrounded by pristine waters.',
   20000.00, 5, 4),
  ('Snezhnaya', 'Snezhnaya Expedition', 'The Eternal White Tundra',
   'A majestic winter expedition exploring frosted architectural marvels, grand palaces, and cozy alpine chalets under the aurora.',
   22000.00, 5, 4);

-- Package pictures and the hotel box shown on each nation page (images live in assets/).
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

-- Departures: dates and seat counts from SCHEDULE / DEFAULT_SLOTS / DATE_SLOT_OVERRIDES in script/form.js.
-- ERD rule: return_date = departure_date + the package's nights.
UPDATE tour_packages
SET header_image_path = CONCAT('assets/', IF(package_id = 2, 'Liyue', LOWER(nation_name)), ' hero section v2.png'),
    footer_image_path = CONCAT('assets/', IF(package_id = 2, 'Liyue', LOWER(nation_name)), ' footer v2.png')
WHERE (package_id, nation_name) IN ((1,'Mondstadt'),(2,'Liyue'),(3,'Inazuma'),(4,'Sumeru'),(5,'Natlan'),(6,'Fontaine'),(7,'Snezhnaya'));

UPDATE tour_packages SET map_image_path = CONCAT('assets/', LOWER(nation_name), '/map.png')
WHERE map_image_path IS NULL AND nation_name IN ('Mondstadt','Liyue','Inazuma','Sumeru','Natlan','Fontaine','Snezhnaya');

CREATE TEMPORARY TABLE tmp_departures (
  nation_name     VARCHAR(30),
  departure_date  DATE,
  total_seats     SMALLINT UNSIGNED
);

INSERT INTO tmp_departures (nation_name, departure_date, total_seats) VALUES
('Mondstadt', '2026-12-05', 9),
  ('Mondstadt', '2026-12-12', 8),
  ('Mondstadt', '2026-12-19', 6),
  ('Mondstadt', '2026-12-26', 5),
  ('Mondstadt', '2027-01-02', 12),
  ('Mondstadt', '2027-01-09', 12),
  ('Mondstadt', '2027-01-16', 12),
  ('Mondstadt', '2027-01-23', 12),
  ('Mondstadt', '2027-01-30', 12),
  ('Mondstadt', '2027-02-06', 12),
  ('Mondstadt', '2027-02-13', 12),
  ('Mondstadt', '2027-02-20', 12),
  ('Mondstadt', '2027-02-27', 12),
  ('Liyue', '2026-12-04', 7),
  ('Liyue', '2026-12-11', 5),
  ('Liyue', '2026-12-18', 4),
  ('Liyue', '2026-12-25', 3),
  ('Liyue', '2027-01-01', 10),
  ('Liyue', '2027-01-08', 10),
  ('Liyue', '2027-01-15', 10),
  ('Liyue', '2027-01-22', 10),
  ('Liyue', '2027-01-29', 10),
  ('Liyue', '2027-02-05', 10),
  ('Liyue', '2027-02-12', 10),
  ('Liyue', '2027-02-19', 10),
  ('Liyue', '2027-02-26', 10),
  ('Inazuma', '2026-12-03', 8),
  ('Inazuma', '2026-12-05', 8),
  ('Inazuma', '2026-12-10', 8),
  ('Inazuma', '2026-12-17', 8),
  ('Inazuma', '2026-12-24', 8),
  ('Inazuma', '2027-01-07', 8),
  ('Inazuma', '2027-01-14', 8),
  ('Inazuma', '2027-01-21', 8),
  ('Inazuma', '2027-01-28', 8),
  ('Inazuma', '2027-02-04', 8),
  ('Inazuma', '2027-02-11', 8),
  ('Inazuma', '2027-02-18', 8),
  ('Inazuma', '2027-02-25', 8),
  ('Sumeru', '2026-12-04', 10),
  ('Sumeru', '2026-12-06', 10),
  ('Sumeru', '2026-12-13', 10),
  ('Sumeru', '2026-12-20', 10),
  ('Sumeru', '2026-12-27', 10),
  ('Sumeru', '2027-01-03', 10),
  ('Sumeru', '2027-01-10', 10),
  ('Sumeru', '2027-01-17', 10),
  ('Sumeru', '2027-01-24', 10),
  ('Sumeru', '2027-01-31', 10),
  ('Sumeru', '2027-02-07', 10),
  ('Sumeru', '2027-02-14', 10),
  ('Sumeru', '2027-02-21', 10),
  ('Sumeru', '2027-02-28', 10),
  ('Natlan', '2026-12-05', 6),
  ('Natlan', '2026-12-12', 5),
  ('Natlan', '2026-12-19', 4),
  ('Natlan', '2026-12-26', 3),
  ('Natlan', '2027-01-02', 9),
  ('Natlan', '2027-01-09', 9),
  ('Natlan', '2027-01-16', 9),
  ('Natlan', '2027-01-23', 9),
  ('Natlan', '2027-01-30', 9),
  ('Natlan', '2027-02-06', 9),
  ('Natlan', '2027-02-13', 9),
  ('Natlan', '2027-02-20', 9),
  ('Natlan', '2027-02-27', 9),
  ('Fontaine', '2026-12-04', 4),
  ('Fontaine', '2026-12-11', 3),
  ('Fontaine', '2026-12-18', 2),
  ('Fontaine', '2026-12-25', 2),
  ('Fontaine', '2027-01-01', 6),
  ('Fontaine', '2027-01-08', 6),
  ('Fontaine', '2027-01-15', 6),
  ('Fontaine', '2027-01-22', 6),
  ('Fontaine', '2027-01-29', 6),
  ('Fontaine', '2027-02-05', 6),
  ('Fontaine', '2027-02-12', 6),
  ('Fontaine', '2027-02-19', 6),
  ('Fontaine', '2027-02-26', 6),
  ('Snezhnaya', '2026-12-03', 8),
  ('Snezhnaya', '2026-12-10', 8),
  ('Snezhnaya', '2026-12-17', 8),
  ('Snezhnaya', '2026-12-24', 8),
  ('Snezhnaya', '2027-01-07', 8),
  ('Snezhnaya', '2027-01-14', 8),
  ('Snezhnaya', '2027-01-21', 8),
  ('Snezhnaya', '2027-01-28', 8),
  ('Snezhnaya', '2027-02-04', 8),
  ('Snezhnaya', '2027-02-11', 8),
  ('Snezhnaya', '2027-02-18', 8),
  ('Snezhnaya', '2027-02-25', 8);

INSERT INTO departures (package_id, departure_date, return_date, total_seats)
SELECT p.package_id, t.departure_date, t.departure_date + INTERVAL p.duration_nights DAY, t.total_seats
FROM tmp_departures t
JOIN tour_packages p ON p.nation_name = t.nation_name;

DROP TEMPORARY TABLE tmp_departures;

-- Featured stops, itinerary days and delicacies: copied from template/<nation>.html.
-- The page's stop region is kept in brackets after the stop name.
CREATE TEMPORARY TABLE tmp_stops (nation_name VARCHAR(30), stop_name VARCHAR(100), description TEXT,
                                  image_path VARCHAR(255), map_x DECIMAL(5,2), map_y DECIMAL(5,2));
INSERT INTO tmp_stops VALUES
  ('Mondstadt', 'Windswept Wilderness (Windrise)', 'This plain bathes in an everlasting breeze. An ancient, monumental tree left behind by an ancient heroine speaks softly amidst the winds.', 'assets/mondstadt/spot-1.jpg', 42.56, 57.17),
  ('Mondstadt', 'The City of Wind (Cider Lake)', 'A natural freshwater lake. Its never-freezing waters are used to create drinks such as apple cider.', 'assets/mondstadt/spot-2.png', 31.72, 33.95),
  ('Mondstadt', 'Favonius Cathedral (Grand Cathedral of Mondstadt)', 'A holy place managed by the devoted adherents of the Anemo Archon. It was once a palatial estate from which the aristocracy flaunted their authority.', 'assets/mondstadt/spot-3.jpg', 30.98, 42.45),
  ('Liyue', 'Liyue Harbor (Harbor District)', 'A vibrant port where tradition meets commerce, with ornate buildings rising above the bustling docks and markets.', 'assets/liyue/spot-1.jpg', 43.83, 69.44),
  ('Liyue', 'Wangshu Inn (Dihua Marsh)', 'A tall timber structure standing alone in the wetlands, known for its spectacular sunset views and legendary cuisine.', 'assets/liyue/spot-2.png', 44.53, 11.51),
  ('Liyue', 'Mt. Aocang (Mountain Peak)', 'Towering peaks shrouded in mist, offering breathtaking views of the valley and ancient stone formations.', 'assets/liyue/spot-3.png', 23.55, 29.39),
  ('Inazuma', 'Narukami Island Grand Shrine (Mt. Yougou)', 'A sacred sanctuary nestled among ancient sakura trees, where tradition and spirituality converge under purple skies.', 'assets/inazuma/spot-3.png', 41.99, 16.78),
  ('Inazuma', 'Ritou Trading Port (Narukami Island)', 'The gateway to Inazuma, a bustling port where merchants from across Teyvat gather beneath traditional lanterns.', 'assets/inazuma/spot-1.jpg', 20.55, 22.69),
  ('Inazuma', 'Tenshukaku (Inazuma City)', 'The grand castle that stands as a testament to Inazuma''s eternal pursuit of eternity, with architecture that commands respect.', 'assets/inazuma/spot-2.jpg', 47.19, 71.56),
  ('Sumeru', 'Sumeru City Academy (Dharma Forest)', 'A city of scholars built into the canopy of a colossal tree, where knowledge flows as freely as the waterfalls around it.', 'assets/sumeru/spot-1.jpg', 48.65, 29.77),
  ('Sumeru', 'Gandharva Ville (Forest Ranger Outpost)', 'A vital settlement located on the periphery of Sumeru''s deep rainforest. Here, vigilant Forest Rangers watch over the local ecosystem and guide travelers venturing in from Sumeru City, ensuring their safety within the wild.', 'assets/sumeru/spot-2.jpg', 56.03, 44.13),
  ('Sumeru', 'Caravan Ribat (Ashavan Realm, Sumeru)', 'A lively desert-edge hub frequented by traveling merchants, Akademiya researchers, and Eremite mercenaries stocking up on supplies before braving the Great Red Sand.', 'assets/sumeru/spot-3.jpg', 24.75, 73.15),
  ('Natlan', 'Tepecac Stadium (Basin of Unnumbered Flames, Natlan)', 'The bustling heart of the nation of war, where warriors from all six tribes gather to compete for glory in the Pilgrimage of the Return of the Sacred Flame.', 'assets/natlan/spot-1.jpg', 43.51, 32.97),
  ('Natlan', 'Children of the Echoes Canyon (Natlan)', 'A deep canyon crossed by rope bridges, lit by warm light from the cliffs below.', 'assets/natlan/spot-2.jpg', 74.85, 11.57),
  ('Natlan', 'People of the Springs Basin (Natlan)', 'A coastal basin of hot springs and flowing waters, dotted with sail-like towers.', 'assets/natlan/spot-3.jpg', 43.73, 68.43),
  ('Fontaine', 'Court of Fontaine (Central Fontaine)', 'The grand courthouse and opera house at the heart of the nation, where elegance and justice flow together like water.', 'assets/fontaine/spot-1.jpg', 23.07, 33.90),
  ('Fontaine', 'Opera Epiclese (Erinnyes, Fontaine)', 'A grand, magnificent opera house where the people of Fontaine gather. It serves as both a stage for captivating theatrical performances and the highest court of law in the nation of justice.', 'assets/fontaine/spot-2.jpg', 38.68, 41.21),
  ('Fontaine', 'Lucine Fountain (Marcotte Station Plaza)', 'A magnificent grand fountain situated just outside the Opera Epiclese. Travelers and locals alike gather at its edge to toss a coin into the shimmering waters and make a wish before attending a performance.', 'assets/fontaine/spot-3.jpg', 41.84, 35.61),
  ('Snezhnaya', 'Zapolyarny Palace (Snezhnaya)', 'A palace of ice and starlight, glowing against the long polar night.', 'assets/snezhnaya/spot-1.jpg', 64.83, 14.65),
  ('Snezhnaya', 'Flamefeather Valley (Snezhnaya)', 'A startling contrast to the frozen tundra above, this hidden subterranean valley boasts vibrant crimson foliage. However, travelers often find that its unusual, lingering warmth feels strangely unnerving.', 'assets/snezhnaya/spot-2.png', 19.66, 34.91),
  ('Snezhnaya', 'Sretomorozsk (Snezhnaya)', 'A snow-covered settlement tucked between frozen ridges. Travelers braving the harsh Snezhnayan winters can reach this quiet, resilient village by navigating the icy railways.', 'assets/snezhnaya/spot-3.png', 37.46, 59.14);
INSERT INTO featured_stops (package_id, stop_name, description, image_path, map_x, map_y)
SELECT p.package_id, t.stop_name, t.description, t.image_path, t.map_x, t.map_y
FROM tmp_stops t JOIN tour_packages p ON p.nation_name = t.nation_name;
DROP TEMPORARY TABLE tmp_stops;

CREATE TEMPORARY TABLE tmp_days (nation_name VARCHAR(30), day_number TINYINT UNSIGNED, title VARCHAR(100),
                                 description TEXT, overnight_hotel VARCHAR(100));
INSERT INTO tmp_days VALUES
  ('Mondstadt', 1, 'Arrival at Mondstadt', 'Begin with a guided arrival and private hotel transfer, then head to Cider Lake. Enjoy a scenic boat ride and a relaxing afternoon feeding the ducks. Wind down in the evening with a regional dinner featuring Sticky Honey Roast.', 'Goth Grand Hotel'),
  ('Mondstadt', 2, 'Explore Windrise', 'Make your way to Windrise in the morning for a full day of signature scenery and local flavor. Take your supervised Gliding License exam and picnic under the giant oak tree. Return to the hotel in the evening for dinner at leisure.', 'Goth Grand Hotel'),
  ('Mondstadt', 3, 'Grand Cathedral of Mondstadt & Farewell', 'Take a guided architectural tour of the holy grounds and listen to the renowned choir. Spend the afternoon picking up souvenirs and enjoying a farewell lunch before your private departure transfer home.', NULL),
  ('Liyue', 1, 'Explore Mt. Aocang', 'Make your way to Mt. Aocang in the morning for a full day of signature scenery and local flavor. A safe, guided hike to view the breathtaking Adepti abodes from a designated distance. Return to the hotel in the evening for dinner at leisure.', 'Wangshu Inn'),
  ('Liyue', 2, 'The Gateway to Liyue', 'Check into the breathtaking Wangshu Inn and take the waterwheel elevator to the top deck for a panoramic view of Dihua Marsh and Guili Plains. In the evening, enjoy a rooftop dinner prepared by Chef Smiley Yanxiao — if you''re lucky, you might catch a glimpse of the Vigilant Yaksha, Xiao, resting on the balcony under the starlight.', 'Wangshu Inn'),
  ('Liyue', 3, 'Ascending the Peaks of the Adepti', 'Embark on an early morning trek to Mt. Aocang, a sacred mountain known for its stunning cloud seas and steep stone steps. Visit the serene mountaintop stone table where the Adepti gather and take a peaceful break by the clear mountain pool where Cloud Retainer makes her home. Head back down in the evening and return to the comfort of Wangshu Inn to rest your legs.', 'Wangshu Inn'),
  ('Liyue', 4, 'The Road of Prosperity', 'Depart Wangshu Inn and travel south, stopping by the Emerald Maple Inn for a quick tea break hosted by Mr. Zhu. Arrive at the bustling city gates of Liyue Harbor and check into your city accommodations. In the evening, walk through the vibrant lantern-lit streets of Feiyun Slope and grab a seafood dinner at Wanmin Restaurant or enjoy high-end dining at Xinyue Kiosk.', NULL),
  ('Inazuma', 1, 'Arrival in Inazuma', 'Begin with a guided arrival and private hotel transfer, then head to Narukami Island Grand Shrine. Draw your Omikuji fortunes and experience a shrine maiden guided tour. Wind down in the evening with a regional dinner featuring Tricolor Dango.', 'Komore Teahouse Suites'),
  ('Inazuma', 2, 'Explore Ritou Trading Port', 'Make your way to Ritou Trading Port in the morning for a full day of signature scenery and local flavor. Browse international merchant goods and experience a seamless border processing tour. Return to the hotel in the evening for dinner at leisure.', 'Komore Teahouse Suites'),
  ('Inazuma', 3, 'Ascend Mt. Yougou; The Grand Shrine', 'Journey to the sacred Grand Shrine on Mt. Yougou, walking through paths lined with electro crystals and sacred sakura. Participate in traditional prayers and witness the eternal beauty of the shrine.', 'Komore Teahouse Suites'),
  ('Inazuma', 4, 'Tenshukaku & Farewell', 'A grand exterior photography tour of the Raiden Shogun''s majestic residence. Spend the afternoon picking up souvenirs and enjoying a farewell lunch before your private departure transfer home.', NULL),
  ('Sumeru', 1, 'Arrival & Sumeru City Exploration', 'Begin with a guided arrival and private hotel transfer, then head into the heart of Sumeru City. Take part in a Darshan guided seminar tour and explore the House of Daena library, followed by a local spice tasting at the Grand Bazaar. Wind down in the evening with a regional dinner featuring Sabz Meat Stew.', 'Wikala Funduq'),
  ('Sumeru', 2, 'Gandharva Ville Eco-Retreat', 'Make your way to Gandharva Ville in the morning for a full day of rainforest exploration. Enjoy an Avidya Forest canopy trek, master Four-Leaf Sigil grappling, and participate in a botanical herbalism workshop with the forest rangers. Return to the city in the evening for dinner at leisure.', 'Wikala Funduq'),
  ('Sumeru', 3, 'Caravan Ribat Gateway & Departure', 'Travel south to the fortified border post of Caravan Ribat for a desert preparation briefing and a short Sumpter Beast pack-caravan ride along the canyon paths. Spend the afternoon picking up local souvenirs and enjoying a farewell oasis lunch before your private departure transfer home.', 'Wikala Funduq'),
  ('Natlan', 1, 'Arrival & Tepeacac Stadium', 'Begin with an energetic arrival greeted by local guides and a private transfer to the heart of Natlan. Head straight to the legendary Tepecac Stadium to witness a thrilling local exhibition match, tour the training grounds, and learn about the deep traditions of the local heroes. Wind down in the evening with a hearty regional feast.', 'Toyac Springs'),
  ('Natlan', 2, 'Children of the Echoes Canyon', 'Make your way to the rugged canyons of the Children of the Echoes in the morning. Experience an exhilarating guided tour navigating the stone-rich terrain, try your hand at rhythmic obsidian crafting workshops, and take in the dramatic volcanic landscapes. Return to the lodge in the evening for dinner at leisure.', 'Toyac Springs'),
  ('Natlan', 3, 'People of the Springs Basin', 'Spend a rejuvenating day down by the therapeutic thermal springs of the People of the Springs basin. Unwind with guided thermal bathing sessions, enjoy watersports along the vibrant riverbanks, and sample spicy, energy-boosting local cuisine.', 'Toyac Springs'),
  ('Natlan', 4, 'Volcanic Panorama & Farewell', 'A final morning taking in a breathtaking panoramic lookout over Natlan''s volcanic vistas. Spend the early afternoon picking up unique tribal handicrafts and mementos, followed by a celebratory farewell lunch before your private departure transfer home.', NULL),
  ('Fontaine', 1, 'Arrival in Fontaine & The Court', 'Begin with a scenic aquatic arrival via the Aquabus line and a private hotel transfer into the vibrant heart of the city. Take a guided walking tour exploring Fontaine''s stunning art galleries, haute couture fashion houses, and advanced clockwork engineering marvels. Wind down in the evening with a classic regional seafood dinner.', 'Hotel Bouffes d''Ete'),
  ('Fontaine', 2, 'The Grand Opera Epiclese', 'Make your way to the prestigious Opera Epiclese in the morning for a full day of dramatic flair and entertainment. Enjoy a behind-the-scenes architectural tour of the venue, witness a world-class theatrical performance or mock trial, and dine by the seaside cliffs overlooking the sparkling waters. Return to the city in the evening at leisure.', 'Hotel Bouffes d''Ete'),
  ('Fontaine', 3, 'Courtyard Elegance & Canals', 'Spend a leisurely day cruising the pristine waters of Fontaine''s canals. Explore local clockwork artisan boutiques, sample exquisite pastries at a café near the central plaza, and enjoy free time shopping for bespoke luxury souvenirs.', 'Hotel Bouffes d''Ete'),
  ('Fontaine', 4, 'The Lucine Fountain & Epiphany Choirs', 'Travel to the sacred grounds surrounding the Opera House to visit the mystical Lucine Fountain. Participate in a guided reflection ceremony, tossing in a token to witness its ambient hydro-resonant echoes, followed by a private afternoon high tea.', 'Hotel Bouffes d''Ete'),
  ('Fontaine', 5, 'Clockwork Wonders & Farewell', 'A final morning exploring the cutting-edge experimental workshops of Fontaine''s leading mechanics. Enjoy a grand farewell luncheon celebrating French-inspired local gastronomy before your private aquatic departure transfer home.', NULL),
  ('Snezhnaya', 1, 'Arrival & Volkodlak Tundra', 'Begin with a warm winter arrival via private ice-cruiser transfer into the vast Volkodlak Tundra and settle into your cozy alpine lodge. Take a gentle introductory stroll through the snow-draped village trails while sipping spiced hot berry tea under the emerging evening aurora.', 'Morepesok'),
  ('Snezhnaya', 2, 'Zapolyarny Palace Outskirts', 'Venture out toward the majestic capital area for a grand architectural tour around the outer courtyards of the legendary Zapolyarny Palace. Marvel at the soaring imperial spires and frosted fortifications, followed by an afternoon historical briefing on the nation''s heritage. Return to the chalet for a hearty fireside dinner.', 'Morepesok'),
  ('Snezhnaya', 3, 'Frost-Bound Valleys & Dog-Sled Trekking', 'Embark on an exhilarating full-day expedition into the deep Frost-bound Valleys of the northern interior. Experience traditional winter transit with a guided dog-sled team across glittering snowfields, try your hand at ice-fishing over frozen lakes, and photograph the breathtaking arctic landscapes.', 'Morepesok'),
  ('Snezhnaya', 4, 'Glacial Outposts of Fellfrost Peak', 'Travel toward the rugged alpine high-altitude outposts of Fellfrost Peak to meet local trackers and observe unique frost-resilient craftsmanship. Spend the afternoon unwinding completely with a traditional Snezhnayan hot-stone sauna and thermal spa experience to thaw out from the chill.', 'Morepesok'),
  ('Snezhnaya', 5, 'Aurora Panorama & Farewell', 'A final morning taking in a sweeping panoramic view of the endless northern lights and ice peaks. Enjoy a festive farewell feast of slow-cooked winter stews and pastries before your private departure transfer home.', NULL);
INSERT INTO itinerary_days (package_id, day_number, title, description, overnight_hotel)
SELECT p.package_id, t.day_number, t.title, t.description, t.overnight_hotel
FROM tmp_days t JOIN tour_packages p ON p.nation_name = t.nation_name;
DROP TEMPORARY TABLE tmp_days;

CREATE TEMPORARY TABLE tmp_dishes (nation_name VARCHAR(30), dish_name VARCHAR(100), image_path VARCHAR(255));
INSERT INTO tmp_dishes VALUES
  ('Mondstadt', 'Fisherman''s Toast', 'assets/mondstadt/dish-1.png'),
  ('Mondstadt', 'Sweet Madame', 'assets/mondstadt/dish-2.png'),
  ('Mondstadt', 'Sticky Honey Roast', 'assets/mondstadt/dish-3.png'),
  ('Mondstadt', 'Pile ''Em Up', 'assets/mondstadt/dish-4.png'),
  ('Liyue', 'Crystal Shrimp', 'assets/liyue/dish-1.png'),
  ('Liyue', 'Lotus Seed & Bird Egg Soup', 'assets/liyue/dish-2.png'),
  ('Liyue', 'Mora Meat', 'assets/liyue/dish-3.png'),
  ('Liyue', 'Black-Back Perch Stew', 'assets/liyue/dish-4.png'),
  ('Inazuma', 'Bird Egg Sushi', 'assets/inazuma/dish-3.png'),
  ('Inazuma', 'Omelette Rice', 'assets/inazuma/dish-4.png'),
  ('Inazuma', 'Sakura Mochi', 'assets/inazuma/dish-2.png'),
  ('Inazuma', 'Tri-Color Dango', 'assets/inazuma/dish-1.png'),
  ('Sumeru', 'Tahchin', 'assets/sumeru/dish-4.png'),
  ('Sumeru', 'Candied Ajilenakh Nut', 'assets/sumeru/dish-2.png'),
  ('Sumeru', 'Panipuri', 'assets/sumeru/dish-3.png'),
  ('Sumeru', 'Rose Custard', 'assets/sumeru/dish-1.png'),
  ('Natlan', 'Saurus Crackers', 'assets/natlan/dish-1.png'),
  ('Natlan', 'Grainfruit Chips', 'assets/natlan/dish-2.png'),
  ('Natlan', 'Tatacos', 'assets/natlan/dish-3.png'),
  ('Natlan', 'Blazed Meat Stew', 'assets/natlan/dish-4.png'),
  ('Fontaine', 'Coffee Bavarois', 'assets/fontaine/dish-2.png'),
  ('Fontaine', 'Fish and Chips', 'assets/fontaine/dish-3.png'),
  ('Fontaine', 'Fontinalia Mousse', 'assets/fontaine/dish-4.png'),
  ('Fontaine', 'Garlic Baguette', 'assets/fontaine/dish-1.png'),
  ('Snezhnaya', 'Podvorye Smoked Sausage', 'assets/snezhnaya/dish-1.png'),
  ('Snezhnaya', 'Glupov Rye Bread', 'assets/snezhnaya/dish-2.png'),
  ('Snezhnaya', 'Zharkoye', 'assets/snezhnaya/dish-3.png'),
  ('Snezhnaya', 'Medovik', 'assets/snezhnaya/dish-4.png');
INSERT INTO delicacies (package_id, dish_name, image_path)
SELECT p.package_id, t.dish_name, t.image_path
FROM tmp_dishes t JOIN tour_packages p ON p.nation_name = t.nation_name;
DROP TEMPORARY TABLE tmp_dishes;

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
FROM tmp_gallery t JOIN tour_packages p ON p.nation_name = t.nation_name;
DROP TEMPORARY TABLE tmp_gallery;

-- Sample data for the demo customer, created through the same procedures the app will use:
--   1) Liyue, 2 travelers, unpaid -> pending, shows the countdown
--   2) Inazuma, 1 traveler, paid  -> confirmed
SET @customer = (SELECT user_id FROM users WHERE email = 'customer@waypointgo.test');

SET @dep = (SELECT d.departure_id FROM departures d JOIN tour_packages p USING (package_id)
            WHERE p.nation_name = 'Liyue' AND d.departure_date = '2027-01-08');
CALL sp_create_booking(@customer, @dep, 2, 'Window seat if possible', 'PayPal', @b1, @i1);
INSERT INTO passengers (booking_id, full_name, age, note) VALUES
  (@b1, 'Lumine Traveler', 23, NULL),
  (@b1, 'Aether Traveler', 23, 'Vegetarian meals');

SET @dep = (SELECT d.departure_id FROM departures d JOIN tour_packages p USING (package_id)
            WHERE p.nation_name = 'Inazuma' AND d.departure_date = '2027-01-14');
CALL sp_create_booking(@customer, @dep, 1, NULL, 'Credit Card', @b2, @i2);
CALL sp_pay_invoice(@b2, 0);
INSERT INTO passengers (booking_id, full_name, age, note) VALUES
  (@b2, 'Lumine Traveler', 23, NULL);

INSERT INTO inquiries (user_id, full_name, email, phone, package_id, message) VALUES
  (@customer, 'Lumine Traveler', 'customer@waypointgo.test', '+63 917 555 0101',
   (SELECT package_id FROM tour_packages WHERE nation_name = 'Snezhnaya'),
   'Is the Snezhnaya expedition suitable for seniors? My grandmother wants to join.'),
  (NULL, 'Guest Visitor', 'guest@example.com', NULL, NULL,
   'Do you offer custom dates for groups of 10 or more?');
