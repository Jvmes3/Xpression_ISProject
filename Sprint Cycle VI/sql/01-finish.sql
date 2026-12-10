-- Sprint Cycle VI. Adds the last columns and the message table.
-- Safe to run more than once. The site also adds these the first time it runs.

USE xpression;

SET @add_removed = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE creative_work ADD COLUMN removed TINYINT NOT NULL DEFAULT 0',
    'SELECT ''removed already present'''
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'xpression' AND TABLE_NAME = 'creative_work' AND COLUMN_NAME = 'removed'
);
PREPARE add_removed_stmt FROM @add_removed;
EXECUTE add_removed_stmt;
DEALLOCATE PREPARE add_removed_stmt;

SET @add_status = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE opportunity ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT ''open''',
    'SELECT ''status already present'''
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'xpression' AND TABLE_NAME = 'opportunity' AND COLUMN_NAME = 'status'
);
PREPARE add_status_stmt FROM @add_status;
EXECUTE add_status_stmt;
DEALLOCATE PREPARE add_status_stmt;

SET @add_active = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE category ADD COLUMN active TINYINT NOT NULL DEFAULT 1',
    'SELECT ''active already present'''
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = 'xpression' AND TABLE_NAME = 'category' AND COLUMN_NAME = 'active'
);
PREPARE add_active_stmt FROM @add_active;
EXECUTE add_active_stmt;
DEALLOCATE PREPARE add_active_stmt;

CREATE TABLE IF NOT EXISTS direct_message (
  message_id INT NOT NULL AUTO_INCREMENT,
  sender_id INT NOT NULL,
  recipient_id INT NOT NULL,
  body TEXT NOT NULL,
  sent_at DATETIME NOT NULL,
  PRIMARY KEY (message_id)
);
