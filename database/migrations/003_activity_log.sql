-- =====================================================================
--  Migration 003: admin activity log table (2026-12-21)
--  For a waypointgo database imported BEFORE this change; keeps all data.
--  A fresh import of waypointgo.sql already includes it.
--
--    mysql -uroot -p waypointgo < database/migrations/003_activity_log.sql
-- =====================================================================

CREATE TABLE IF NOT EXISTS activity_logs (
  log_id       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  admin_id     INT UNSIGNED NULL,                     -- NULL for a failed sign-in by an unknown email
  actor_name   VARCHAR(100) NOT NULL,                 -- name at the time (accounts can be renamed)
  category     ENUM('booking','package','passenger','team','signin','system') NOT NULL,
  action       VARCHAR(60)  NOT NULL,                 -- e.g. Confirmed booking, Edited package
  title        VARCHAR(150) NOT NULL,
  detail       VARCHAR(255) NULL,
  target_type  ENUM('booking','package','passenger','none') NOT NULL DEFAULT 'none',
  target_id    VARCHAR(30)  NULL,                     -- invoice ref, package id or passenger id
  changes      JSON         NULL,                     -- [{field, before, after}] for the Before/After view
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_activity_created (created_at),
  KEY idx_activity_admin (admin_id),
  CONSTRAINT fk_activity_admin FOREIGN KEY (admin_id)
    REFERENCES users (user_id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;
