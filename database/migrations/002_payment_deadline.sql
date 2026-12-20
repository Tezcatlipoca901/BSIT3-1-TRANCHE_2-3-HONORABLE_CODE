-- =====================================================================
--  Migration 002: no payment after the deadline (2026-12-21)
--  For a waypointgo database imported BEFORE this change; keeps all data.
--  A fresh import of waypointgo.sql already includes it.
--
--    mysql -uroot -p waypointgo < database/migrations/002_payment_deadline.sql
-- =====================================================================
DROP PROCEDURE IF EXISTS sp_pay_invoice;

DELIMITER $$
CREATE PROCEDURE sp_pay_invoice(IN p_booking_id INT UNSIGNED)
BEGIN
  DECLARE v_status VARCHAR(10);
  DECLARE v_paid   VARCHAR(10);
  DECLARE v_due    DATETIME;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  SELECT b.status, i.payment_status, i.payment_due_at INTO v_status, v_paid, v_due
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
  IF v_due < NOW() THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'The payment deadline for this booking has passed, so it can no longer be paid. Please make a new booking.';
  END IF;

  UPDATE invoices SET payment_status = 'paid' WHERE booking_id = p_booking_id;
  UPDATE bookings SET status = 'confirmed'    WHERE booking_id = p_booking_id;

  COMMIT;
END$$

DELIMITER ;
