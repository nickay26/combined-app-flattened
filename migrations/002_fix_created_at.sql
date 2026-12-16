-- Fixes the created_at column on the 4 School Forms tables.
--
-- 001_json_data_columns.sql added created_at as BIGINT (matching how Metro's
-- own code stores timestamps, as epoch milliseconds). In practice these
-- tables ended up with created_at as DATETIME/TIMESTAMP instead — so Node's
-- `Date.now()` value gets rejected ("Incorrect datetime value") whenever a
-- form is saved.
--
-- Rather than depend on Node to format a number in whatever shape this
-- column happens to be, this makes created_at a real MySQL TIMESTAMP that
-- fills itself in on every insert. routes.js no longer sends a value for
-- it at all (see the matching change there).
--
-- Safe to run whether created_at is currently BIGINT, DATETIME, or TIMESTAMP.
-- Run once:
--   mysql -u root -p kk_school_form < school/migrations/002_fix_created_at.sql
-- or paste its contents into your DB tool's query editor and run it there.

ALTER TABLE supporter_documents
  MODIFY COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE myanmar_supporter_forms
  MODIFY COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE tax_certificates
  MODIFY COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE learning_period_certificates
  MODIFY COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
