-- One JSON-based table replacing the 8 separate School Forms / Notary tables,
-- matching the same style Metro's own `students` table already uses.
-- Run this in phpMyAdmin's SQL tab, with kk_school_form selected.
-- Safe to re-run (IF NOT EXISTS). Does NOT touch or drop the old 8 tables.

CREATE TABLE IF NOT EXISTS school_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  record_uid VARCHAR(100) UNIQUE,
  form_type VARCHAR(50) NOT NULL,   -- 'supporter_document' | 'myanmar_form' | 'tax_certificate'
                                     -- | 'learning_cert' | 'nrc' | 'household'
  data JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_form_type (form_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
