-- Converts the 4 School Forms tables to the same idea as Metro's own
-- `students` table: id, a single `data` column holding the whole record,
-- and a created_at timestamp. Whatever rows already exist are folded into
-- `data` first, so nothing is lost, then the old per-field columns are
-- dropped.
--
-- Unlike `students.data` (LONGTEXT, kept as plain text so the same code
-- works on MySQL or MariaDB), this uses MySQL's native JSON column type —
-- you're on MySQL 8.0.40 here, so you get real validation on write (a
-- malformed insert is rejected, not silently stored) plus the ability to
-- query inside it later with -> / ->>, e.g.
--   SELECT data->>'$.student_name' FROM learning_period_certificates;
--
-- Run once, against the kk_school_form database:
--   mysql -u root -p kk_school_form < school/migrations/001_json_data_columns.sql
--
-- Safe to run even if a table is empty — JSON_OBJECT() just has 0 rows to fill in.
-- Do NOT run this twice against the same table (the old columns won't be there
-- the second time). Back up the database first if these tables matter to you.

-- 1) supporter_documents  (keihishibenshyou.html)
ALTER TABLE supporter_documents
  ADD COLUMN data JSON NULL AFTER id;

UPDATE supporter_documents
SET data = JSON_OBJECT(
  'nationality', nationality,
  'applicant_name', applicant_name,
  'dob', dob,
  'reason_for_support', reason_for_support,
  'supporter_name_inline', supporter_name_inline,
  'tuition', tuition,
  'living', living,
  'method_of_support', method_of_support,
  'date_year', date_year,
  'date_month', date_month,
  'date_day', date_day,
  'address', address,
  'phone', phone,
  'supporter_name', supporter_name,
  'relationship', relationship
);

ALTER TABLE supporter_documents
  MODIFY COLUMN data JSON NOT NULL,
  ADD COLUMN created_at BIGINT NOT NULL DEFAULT (UNIX_TIMESTAMP() * 1000),
  DROP COLUMN nationality,
  DROP COLUMN applicant_name,
  DROP COLUMN dob,
  DROP COLUMN reason_for_support,
  DROP COLUMN supporter_name_inline,
  DROP COLUMN tuition,
  DROP COLUMN living,
  DROP COLUMN method_of_support,
  DROP COLUMN date_year,
  DROP COLUMN date_month,
  DROP COLUMN date_day,
  DROP COLUMN address,
  DROP COLUMN phone,
  DROP COLUMN supporter_name,
  DROP COLUMN relationship;

-- 2) myanmar_supporter_forms  (Supporterfull.html)
ALTER TABLE myanmar_supporter_forms
  ADD COLUMN data JSON NULL AFTER id;

UPDATE myanmar_supporter_forms
SET data = JSON_OBJECT(
  'reason_for_support', reason_for_support,
  'method_of_support', method_of_support,
  'signature', signature,
  'supporter_name', supporter_name,
  'relationship', relationship,
  'address', address,
  'phone', phone,
  'form_date', form_date
);

ALTER TABLE myanmar_supporter_forms
  MODIFY COLUMN data JSON NOT NULL,
  ADD COLUMN created_at BIGINT NOT NULL DEFAULT (UNIX_TIMESTAMP() * 1000),
  DROP COLUMN reason_for_support,
  DROP COLUMN method_of_support,
  DROP COLUMN signature,
  DROP COLUMN supporter_name,
  DROP COLUMN relationship,
  DROP COLUMN address,
  DROP COLUMN phone,
  DROP COLUMN form_date;

-- 3) tax_certificates  (tax_certificate_en.html / tax_certificate_jp.html)
ALTER TABLE tax_certificates
  ADD COLUMN data JSON NULL AFTER id;

UPDATE tax_certificates
SET data = JSON_OBJECT(
  'form_type', form_type,
  'township', township,
  'region', region,
  'letter_short', letter_short,
  'letter_code', letter_code,
  'cert_date', cert_date,
  'business_name', business_name,
  'business_type', business_type,
  'sponsor_name', sponsor_name,
  'sponsor_nrc', sponsor_nrc,
  'fy_phrase', fy_phrase,
  'fy1_label', fy1_label, 'fy1_income', fy1_income, 'fy1_tax', fy1_tax,
  'fy2_label', fy2_label, 'fy2_income', fy2_income, 'fy2_tax', fy2_tax,
  'fy3_label', fy3_label, 'fy3_income', fy3_income, 'fy3_tax', fy3_tax,
  'officer_name', officer_name,
  'translator_info', translator_info
);

ALTER TABLE tax_certificates
  MODIFY COLUMN data JSON NOT NULL,
  ADD COLUMN created_at BIGINT NOT NULL DEFAULT (UNIX_TIMESTAMP() * 1000),
  DROP COLUMN form_type,
  DROP COLUMN township,
  DROP COLUMN region,
  DROP COLUMN letter_short,
  DROP COLUMN letter_code,
  DROP COLUMN cert_date,
  DROP COLUMN business_name,
  DROP COLUMN business_type,
  DROP COLUMN sponsor_name,
  DROP COLUMN sponsor_nrc,
  DROP COLUMN fy_phrase,
  DROP COLUMN fy1_label, DROP COLUMN fy1_income, DROP COLUMN fy1_tax,
  DROP COLUMN fy2_label, DROP COLUMN fy2_income, DROP COLUMN fy2_tax,
  DROP COLUMN fy3_label, DROP COLUMN fy3_income, DROP COLUMN fy3_tax,
  DROP COLUMN officer_name,
  DROP COLUMN translator_info;

-- 4) learning_period_certificates  (learning_period_cert.html)
ALTER TABLE learning_period_certificates
  ADD COLUMN data JSON NULL AFTER id;

UPDATE learning_period_certificates
SET data = JSON_OBJECT(
  'student_status', student_status,
  'student_name', student_name,
  'course_name', course_name,
  'student_id', student_id,
  'dob', dob,
  'period_of_study', period_of_study,
  'class_hours', class_hours,
  'total_hours', total_hours,
  'estimated_hours', estimated_hours,
  'attendance_rate', attendance_rate,
  'closed_days', closed_days,
  'teaching_materials', teaching_materials,
  'issued_date', issued_date,
  'principal_name', principal_name,
  'center_name', center_name
);

ALTER TABLE learning_period_certificates
  MODIFY COLUMN data JSON NOT NULL,
  ADD COLUMN created_at BIGINT NOT NULL DEFAULT (UNIX_TIMESTAMP() * 1000),
  DROP COLUMN student_status,
  DROP COLUMN student_name,
  DROP COLUMN course_name,
  DROP COLUMN student_id,
  DROP COLUMN dob,
  DROP COLUMN period_of_study,
  DROP COLUMN class_hours,
  DROP COLUMN total_hours,
  DROP COLUMN estimated_hours,
  DROP COLUMN attendance_rate,
  DROP COLUMN closed_days,
  DROP COLUMN teaching_materials,
  DROP COLUMN issued_date,
  DROP COLUMN principal_name,
  DROP COLUMN center_name;
