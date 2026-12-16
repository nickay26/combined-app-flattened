// Copies existing rows from the 8 old School Forms / Notary tables into the
// new `school_records` JSON table. Read-only on the old tables — nothing is
// deleted or altered there, so this is safe to run more than once (it skips
// a source row if a record_uid for it already exists in school_records).
//
// Run with:  node scripts/migrate-school-records-to-json.js
// (uses the same MYSQL_URL / DB_* vars from your .env as the app itself)
import "dotenv/config";
import mysql from "mysql2/promise";

const pool = process.env.MYSQL_URL
  ? mysql.createPool(process.env.MYSQL_URL)
  : mysql.createPool({
      host: process.env.DB_HOST || "localhost",
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "schoolformdb",
    });

async function tableExists(name) {
  const [rows] = await pool.query(
    "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?",
    [name]
  );
  return rows[0].n > 0;
}

async function alreadyMigrated(recordUid) {
  const [rows] = await pool.query("SELECT id FROM school_records WHERE record_uid = ?", [recordUid]);
  return rows.length > 0;
}

async function insertIfNew(recordUid, formType, data, createdAt) {
  if (await alreadyMigrated(recordUid)) return false;
  await pool.query(
    "INSERT INTO school_records (record_uid, form_type, data, created_at) VALUES (?, ?, ?, ?)",
    [recordUid, formType, JSON.stringify(data), createdAt || new Date()]
  );
  return true;
}

async function migrateSimple(table, formType, prefix, mapRow) {
  if (!(await tableExists(table))) {
    console.log(`  (skip) table "${table}" doesn't exist`);
    return 0;
  }
  const [rows] = await pool.query(`SELECT * FROM ${table}`);
  let n = 0;
  for (const row of rows) {
    const recordUid = `${prefix}-LEGACY-${row.id}`;
    const ok = await insertIfNew(recordUid, formType, mapRow(row), row.created_at);
    if (ok) n++;
  }
  console.log(`  ${table} -> school_records: ${n} of ${rows.length} row(s) copied`);
  return n;
}

async function migrateNrc() {
  if (!(await tableExists("nrc_records"))) {
    console.log('  (skip) table "nrc_records" doesn\'t exist');
    return 0;
  }
  const [records] = await pool.query("SELECT * FROM nrc_records");
  const [translations] = (await tableExists("nrc_translations"))
    ? await pool.query("SELECT * FROM nrc_translations")
    : [[]];

  let n = 0;
  for (const r of records) {
    const trans = translations.filter((t) => t.record_id === r.id);
    const en = trans.find((t) => t.lang_code === "en");
    const ja = trans.find((t) => t.lang_code === "ja");
    const data = {
      role_type: r.role_type,
      holder_name_my: r.holder_name_my,
      father_name_my: r.father_name_my,
      nrc_number_my: r.nrc_number_my,
      date_of_birth_my: r.date_of_birth_my,
      blood_type: r.blood_type,
      race_religion_my: r.race_religion_my,
      address_my: r.address_my,
      translations: en || ja ? { en: en || null, ja: ja || null } : null,
    };
    const ok = await insertIfNew(r.record_uid || `NRC-LEGACY-${r.id}`, "nrc", data, r.created_at);
    if (ok) n++;
  }
  console.log(`  nrc_records (+ nrc_translations) -> school_records: ${n} of ${records.length} row(s) copied`);
  return n;
}

async function migrateHousehold() {
  if (!(await tableExists("household_records"))) {
    console.log('  (skip) table "household_records" doesn\'t exist');
    return 0;
  }
  const [records] = await pool.query("SELECT * FROM household_records");
  const [members] = (await tableExists("household_members"))
    ? await pool.query("SELECT * FROM household_members")
    : [[]];

  let n = 0;
  for (const hh of records) {
    const hhMembers = members.filter((m) => m.household_id === hh.id);
    const data = { hh, members: hhMembers };
    const ok = await insertIfNew(hh.record_uid || `HH-LEGACY-${hh.id}`, "household", data, hh.created_at);
    if (ok) n++;
  }
  console.log(`  household_records (+ household_members) -> school_records: ${n} of ${records.length} row(s) copied`);
  return n;
}

async function main() {
  console.log("Migrating old typed tables into school_records (JSON)...");

  if (!(await tableExists("school_records"))) {
    console.error('ERROR: table "school_records" doesn\'t exist yet. Run school_records_json_table.sql first.');
    process.exit(1);
  }

  let total = 0;
  total += await migrateSimple("supporter_documents", "supporter_document", "SUP", (r) => ({
    nationality: r.nationality, applicant_name: r.applicant_name, dob: r.dob,
    reason_for_support: r.reason_for_support, supporter_name_inline: r.supporter_name_inline,
    tuition: r.tuition, living: r.living, method_of_support: r.method_of_support,
    date_year: r.date_year, date_month: r.date_month, date_day: r.date_day,
    address: r.address, phone: r.phone, supporter_name: r.supporter_name, relationship: r.relationship,
  }));
  total += await migrateSimple("myanmar_supporter_forms", "myanmar_form", "MYAN", (r) => ({
    reason_for_support: r.reason_for_support, method_of_support: r.method_of_support, signature: r.signature,
    supporter_name: r.supporter_name, relationship: r.relationship, address: r.address, phone: r.phone, form_date: r.form_date,
  }));
  total += await migrateSimple("tax_certificates", "tax_certificate", "TAXCERT", (r) => ({
    cert_lang: r.form_type, township: r.township, region: r.region, letter_short: r.letter_short,
    letter_code: r.letter_code, cert_date: r.cert_date, business_name: r.business_name, business_type: r.business_type,
    sponsor_name: r.sponsor_name, sponsor_nrc: r.sponsor_nrc, fy_phrase: r.fy_phrase,
    fy1_label: r.fy1_label, fy1_income: r.fy1_income, fy1_tax: r.fy1_tax,
    fy2_label: r.fy2_label, fy2_income: r.fy2_income, fy2_tax: r.fy2_tax,
    fy3_label: r.fy3_label, fy3_income: r.fy3_income, fy3_tax: r.fy3_tax,
    officer_name: r.officer_name, translator_info: r.translator_info,
  }));
  total += await migrateSimple("learning_period_certificates", "learning_cert", "LEARN", (r) => ({
    student_status: r.student_status, student_name: r.student_name, course_name: r.course_name,
    student_id: r.student_id, dob: r.dob, period_of_study: r.period_of_study, class_hours: r.class_hours,
    total_hours: r.total_hours, estimated_hours: r.estimated_hours, attendance_rate: r.attendance_rate,
    closed_days: r.closed_days, teaching_materials: r.teaching_materials, issued_date: r.issued_date,
    principal_name: r.principal_name, center_name: r.center_name,
  }));
  total += await migrateNrc();
  total += await migrateHousehold();

  console.log(`Done. ${total} record(s) copied in total. The old tables were not changed.`);
  await pool.end();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
