-- Migration 004: fixes for bookings, payments and seats. Safe to run more than once.
-- Only needed for a database imported before this change; a fresh import of waypointgo.sql already has it.
--   In Laragon's Terminal:  mysql -uroot -p waypointgo < database/migrations/004_booking_fixes.sql
--
--  1. A booking for a trip that leaves tomorrow can be paid: the deadline is now 23:59:59 the day before
--     departure (it was midnight, which had already passed).
--  2. Pay at Agency bookings cannot be paid by the customer online; staff confirm them.
--  3. A pending booking whose payment deadline passed no longer holds seats.
--  4. Customers cannot cancel a trip on or after its departure date.
--  5. Staff can confirm a late payment before departure if its seats are still free.

USE waypointgo;

CREATE OR REPLACE VIEW v_departure_availability AS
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

DROP PROCEDURE IF EXISTS sp_create_booking;
DROP PROCEDURE IF EXISTS sp_pay_invoice;
DROP PROCEDURE IF EXISTS sp_cancel_booking;

DELIMITER $$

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
