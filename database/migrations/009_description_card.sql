USE waypointgo;
ALTER TABLE delicacies ADD COLUMN IF NOT EXISTS description_card_path VARCHAR(255) NULL;
