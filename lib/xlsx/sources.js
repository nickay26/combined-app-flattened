// What a template cell can be filled with, and how the value is written.
const T = "text", D = "date", M = "month", N = "number";

const FIELD_GROUPS = [
  ["basic", "Applicant 基本情報", [
    ["basic.name", "Name 氏名", T], ["basic.nationality", "Nationality 国籍", T], ["basic.pob", "Place of birth 出生地", T], ["basic.dob", "Date of birth 生年月日", D],
    ["basic.sex", "Sex 性別 (男 / 女)", T], ["basic.married", "Marital status 配偶者 (有 / 無)", T], ["basic.addr", "Address 住所", T], ["basic.email", "E-mail", T],
    ["basic.tel", "Telephone 電話", T], ["basic.mobile", "Mobile 携帯電話", T], ["basic.ppno", "Passport number 旅券番号", T], ["basic.ppexp", "Passport expiry 有効期限", D],
    ["basic.course", "Course 志望学科", T], ["basic.from", "Study from 就学開始", M], ["basic.to", "Study to 就学終了", M], ["basic.visa", "Visa application place 査証申請予定地", T],
    ["basic.port", "Port of entry 上陸予定港", T], ["basic.crim", "Criminal record 犯罪歴 (有 / 無)", T], ["basic.depo", "Deportation 退去強制歴 (有 / 無)", T],
    ["basic.entry", "Past entry into Japan 出入国歴 (有 / 無)", T], ["basic.mil", "Military service 兵役 (有 / 無)", T], ["basic.jpfam", "Family or acquaintance in Japan 在日親族", T]]],
  ["last", "Last school 最終学歴", [
    ["last.status", "Status 在籍状況", T], ["last.type", "Last school type 最終学歴", T], ["last.grad", "Graduation date 卒業日", D], ["last.plan", "Plan after graduation 卒業後の予定", T]]],
  ["guarantor", "Guarantor / supporter 保証人", [
    ["guarantor", "Name 氏名", T], ["gRel", "Relationship 続柄", T], ["gDob", "Date of birth 生年月日", D], ["gNat", "Nationality 国籍", T], ["gTel", "Phone 電話", T], ["gAddr", "Address 住所", T],
    ["fin.tuition", "Tuition per year 学費", N], ["fin.living", "Living cost per month 生活費", N]]],
  ["other", "Other", [["motive", "Purpose of study 志望理由", T], ["today", "Today's date 今日の日付", D], ["signDate", "Signing date 署名日", D]]],
];
const LISTS = [ // [key, label, count, fields]
  ["edu", "Education 学歴", 6, [["school", "School 学校名", T], ["from", "From 開始", M], ["to", "To 終了", M], ["addr", "Address 住所", T], ["tel", "Phone 電話", T]]],
  ["work", "Work 職歴", 4, [["school", "Company 会社名", T], ["from", "From 開始", M], ["to", "To 終了", M], ["addr", "Address 住所", T], ["tel", "Phone 電話", T]]],
  ["other", "Other activity 空白期間", 4, [["from", "From 開始", M], ["to", "To 終了", M], ["desc", "Explanation 説明", T]]],
  ["jp", "Japanese study 日本語学習歴", 4, [["school", "School 学校名", T], ["from", "From 開始", M], ["to", "To 終了", M], ["addr", "Address 所在地", T], ["tel", "Phone 電話", T]]],
  ["cert", "Certification 資格", 8, [["name", "Test 試験名", T], ["level", "Grade 級", T], ["date", "Issued 発行日", D], ["result", "Result 合否", T], ["score", "Score 点数", T]]],
  ["fam", "Family member 家族", 4, [["name", "Name 氏名", T], ["rel", "Relationship 続柄", T], ["dob", "Date of birth 生年月日", D], ["nat", "Nationality 国籍", T], ["id", "ID number 身分証明書番号", T],
    ["tel", "Phone 電話", T], ["addr", "Address 住所", T], ["work", "Work or school 勤務先", T], ["email", "E-mail", T]]],
];

export function catalog() {
  const groups = FIELD_GROUPS.map(([id, label, items]) => ({ id, label, items: items.map(([key, l, kind]) => ({ key, label: l, kind })) }));
  for (const [key, label, count, fields] of LISTS) for (let i = 0; i < count; i++)
    groups.push({ id: `${key}${i}`, label: `${label} ${i + 1}`, items: fields.map(([f, l, kind]) => ({ key: `${key}.${i}.${f}`, label: l, kind })) });
  return { groups, formats: FORMATS };
}

// how a value is written into a cell
export const FORMATS = [
  { id: "raw", label: "As entered", kinds: [T, D, M, N] },
  { id: "ymd_ja", label: "2008年3月14日", kinds: [D, M] }, { id: "ym_ja", label: "2027年4月 (year and month)", kinds: [D, M] },
  { id: "y", label: "Year only (2008)", kinds: [D, M] }, { id: "m", label: "Month only (3)", kinds: [D, M] }, { id: "d", label: "Day only (14)", kinds: [D] },
  { id: "mm", label: "Month, 2 digits (03)", kinds: [D, M] }, { id: "dd", label: "Day, 2 digits (14)", kinds: [D] },
  { id: "ymd_slash", label: "2008/03/14", kinds: [D] }, { id: "ymd_dot", label: "2008.03.14", kinds: [D] }, { id: "ymd_iso", label: "2008-03-14", kinds: [D] },
  { id: "ym_slash", label: "2027/04 (year and month)", kinds: [D, M] }, { id: "en_dmy", label: "14 Mar 2008", kinds: [D] }, { id: "en_my", label: "Mar 2027 (month and year)", kinds: [D, M] },
  { id: "pad2", label: "2 digits (3 → 03)", kinds: [T, N] }, { id: "upper", label: "UPPER CASE", kinds: [T] }, { id: "lower", label: "lower case", kinds: [T] },
  { id: "num", label: "Number (a numeric cell)", kinds: [N, T] }, { id: "num_comma", label: "Number with commas (780,000)", kinds: [N, T] },
];
const FORMAT_IDS = new Set(FORMATS.map((f) => f.id));
const KINDS = new Map();
for (const g of catalog().groups) for (const it of g.items) KINDS.set(it.key, it.kind);
export const kindOf = (key) => KINDS.get(key);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const getPath = (data, path) => {
  let o = data;
  for (const k of String(path).split(".")) { if (o == null) return undefined; o = o[k]; }
  return o;
};

// The Guarantor (Dormitory Pledge + the Pledge of Support's own "Guarantor" section) and the Financial
// Supporter used to be three separate, unsynced field groups on the form, each with its own path. They
// now share one value under basic.guarantor* (see data-sync="guarantor*" in public/index.html), so a
// mapping saved before that change still carries one of the old path strings below - nothing writes to
// those paths any more, so without this the mapped cell would just come out blank from now on. This
// resolves an old path to where that value actually lives now, independently of whether anyone has
// reopened the template in the mapping screen (which also rewrites the stored mapping itself on save).
const PATH_ALIASES = {
  "dormPledge.dormGuarantorName": "basic.guarantorName", "finStudent.finGuarantorName": "basic.guarantorName", "finSupporter.supporterName": "basic.guarantorName",
  "dormPledge.dormGuarantorRelationship": "basic.guarantorRelationship", "finStudent.finGuarantorRelationship": "basic.guarantorRelationship",
  "dormPledge.dormGuarantorNationality": "basic.guarantorNationality", "finSupporter.supporterNationality": "basic.guarantorNationality",
  "dormPledge.dormGuarantorDOBYear": "basic.guarantorBirthYear", "finSupporter.supporterDOBYear": "basic.guarantorBirthYear",
  "dormPledge.dormGuarantorDOBMonth": "basic.guarantorBirthMonth", "finSupporter.supporterDOBMonth": "basic.guarantorBirthMonth",
  "dormPledge.dormGuarantorDOBDay": "basic.guarantorBirthDay", "finSupporter.supporterDOBDay": "basic.guarantorBirthDay",
  "dormPledge.dormGuarantorAddress": "basic.guarantorAddress", "finStudent.finGuarantorAddress": "basic.guarantorAddress", "finSupporter.supporterAddress": "basic.guarantorAddress",
  "dormPledge.dormGuarantorPhone": "basic.guarantorPhone", "finStudent.finGuarantorPhone": "basic.guarantorPhone", "finSupporter.supporterPhone": "basic.guarantorPhone",
};
export const resolveSource = (s) => PATH_ALIASES[s] || s;
const dateParts = (v) => { const m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/.exec(String(v ?? "")); return m ? { y: +m[1], m: +m[2], d: m[3] ? +m[3] : null } : null; };
const p2 = (n) => String(n).padStart(2, "0");

export function formatValue(raw, format = "raw") {
  const s = raw == null ? "" : String(raw);
  const dp = dateParts(s);
  const date = (f) => (dp ? f(dp) : s);
  switch (format) {
    case "ymd_ja": return date((x) => (x.d ? `${x.y}年${x.m}月${x.d}日` : `${x.y}年${x.m}月`));
    case "ym_ja": return date((x) => `${x.y}年${x.m}月`);
    case "y": return date((x) => String(x.y));
    case "m": return date((x) => String(x.m));
    case "d": return dp && dp.d ? String(dp.d) : dp ? "" : s;
    case "mm": return date((x) => p2(x.m));
    case "dd": return dp && dp.d ? p2(dp.d) : dp ? "" : s;
    case "ymd_slash": return date((x) => `${x.y}/${p2(x.m)}${x.d ? "/" + p2(x.d) : ""}`);
    case "ymd_dot": return date((x) => `${x.y}.${p2(x.m)}${x.d ? "." + p2(x.d) : ""}`);
    case "ymd_iso": return date((x) => `${x.y}-${p2(x.m)}${x.d ? "-" + p2(x.d) : ""}`);
    case "ym_slash": return date((x) => `${x.y}/${p2(x.m)}`);
    case "en_dmy": return date((x) => (x.d ? `${x.d} ${MON[x.m - 1]} ${x.y}` : `${MON[x.m - 1]} ${x.y}`));
    case "en_my": return date((x) => `${MON[x.m - 1]} ${x.y}`);
    case "pad2": return /^\d$/.test(s) ? "0" + s : s;
    case "upper": return s.toUpperCase();
    case "lower": return s.toLowerCase();
    case "num": case "num_comma": {
      const n = Number(s.replace(/[,\s¥円]/g, ""));
      if (s === "" || !Number.isFinite(n)) return s;
      return format === "num" ? n : n.toLocaleString("en-US");
    }
    default: return s;
  }
}

// Value for one mapping from one student's data. Returns { value, num? }; an empty value clears the cell.
export function valueFor(m, data, now = new Date()) {
  if (m.type === "text") { // fixed text; {basic.name} or {today} inside it is replaced by the data
    const v = String(m.text ?? "").replace(/\{([A-Za-z][A-Za-z0-9_.]*)\}/g, (x, p) => { const r = p === "today" ? now.toISOString().slice(0, 10) : getPath(data, resolveSource(p)); return r == null ? "" : String(r); });
    return { value: v };
  }
  const raw = m.source === "today" ? now.toISOString().slice(0, 10) : getPath(data, resolveSource(m.source));
  const s = raw == null ? "" : String(raw);
  if (m.type === "mark") {
    const op = m.op || "eq", eq = String(m.equals ?? ""), list = eq.split(",").map((x) => x.trim());
    const hit = op === "eq" ? s === eq : op === "ne" ? s !== eq && s !== "" : op === "in" ? list.includes(s) : op === "nonempty" ? s !== "" : s === "";
    return { value: hit ? (m.mark || "✓") : "" };
  }
  const out = formatValue(raw, m.format || "raw");
  return typeof out === "number" ? { value: String(out), num: out } : { value: out };
}

export function computeAssignments(mappings, data, now = new Date()) {
  return (mappings || []).map((m) => ({ sheet: m.sheet, cell: m.cell, ...valueFor(m, data, now) }));
}

const SRC = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+){0,3}$/, BAD = new Set(["__proto__", "constructor", "prototype"]);
export const goodSource = (s) => typeof s === "string" && s.length <= 80 && SRC.test(s) && !s.split(".").some((x) => BAD.has(x));
const CELL = /^[A-Z]{1,3}[1-9][0-9]{0,5}$/, OPS = new Set(["eq", "ne", "in", "nonempty", "empty"]);
// Accepts only well-formed mappings (one per sheet and cell; the last one wins).
export function validateMappings(list, sheetNames) {
  if (!Array.isArray(list) || list.length > 3000) throw Object.assign(new Error("bad_mappings"), { status: 400 });
  const names = new Set(sheetNames), by = new Map();
  for (const m of list) {
    if (!m || !names.has(m.sheet) || !CELL.test(String(m.cell))) continue;
    const type = ["value", "mark", "text"].includes(m.type) ? m.type : null; if (!type) continue;
    const o = { sheet: m.sheet, cell: m.cell, type };
    if (type === "text") o.text = String(m.text ?? "").slice(0, 500);
    else {
      if (m.source !== "today" && !goodSource(m.source)) continue;
      o.source = m.source;
      if (type === "value") { if (m.format && FORMAT_IDS.has(m.format) && m.format !== "raw") o.format = m.format; }
      else { o.op = OPS.has(m.op) ? m.op : "eq"; o.equals = String(m.equals ?? "").slice(0, 100); o.mark = String(m.mark || "✓").slice(0, 4); }
    }
    by.set(`${m.sheet}!${m.cell}`, o);
  }
  return [...by.values()];
}
