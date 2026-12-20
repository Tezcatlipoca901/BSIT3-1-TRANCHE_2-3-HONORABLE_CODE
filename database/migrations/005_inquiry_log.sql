-- =====================================================================
--  Migration 005: Activity Log entries for the admin Inquiries page
--  For a waypointgo database imported BEFORE this change; keeps all data.
--  A fresh import of waypointgo.sql already includes it. Safe to run again.
--
--    mysql -uroot -p waypointgo < database/migrations/005_inquiry_log.sql
-- =====================================================================
USE waypointgo;

ALTER TABLE activity_logs
  MODIFY category    ENUM('booking','package','passenger','team','signin','system','inquiry') NOT NULL,
  MODIFY target_type ENUM('booking','package','passenger','inquiry','none') NOT NULL DEFAULT 'none';
