import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unzip, zip } from "../lib/xlsx/zip.js";
import { Workbook } from "../lib/xlsx/workbook.js";
import { formatValue, valueFor, validateMappings, computeAssignments } from "../lib/xlsx/sources.js";
import { createApp } from "../server.js";

const SAMPLE = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "sample.xlsx"));
const cellText = (wb, sheet, ref) => { const g = wb.grid(wb.sheets.findIndex((s) => s.name === sheet)); const m = /^([A-Z]+)(\d+)$/.exec(ref); const c = [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0); return (g.cells.find((x) => x[0] === Number(m[2]) && x[1] === c) || [])[3]; };
const hasLibreOffice = (() => { try { execFileSync("soffice", ["--version"], { stdio: "ignore", timeout: 20000 }); return true; } catch { return false; } })();

test("zip: write then read gives the same files", () => {
  const files = new Map([["a.txt", Buffer.from("hello 日本語")], ["dir/b.bin", Buffer.alloc(5000, 7)]]);
  const back = unzip(zip(files));
  assert.deepEqual([...back.keys()], ["a.txt", "dir/b.bin"]);
  assert.equal(back.get("a.txt").toString(), "hello 日本語");
  assert.equal(back.get("dir/b.bin").length, 5000);
  assert.throws(() => unzip(Buffer.from("not a zip")), /zip/);
});

test("workbook: sheets, merged cells and grid for the mapping screen", () => {
  const wb = new Workbook(SAMPLE);
  assert.deepEqual(wb.sheets.map((s) => s.name), ["Form A", "Form B"]);
  const g = wb.grid(0);
  assert.ok(g.merges.includes("B3:G3") && g.merges.includes("A1:G1"));
  assert.equal(cellText(wb, "Form A", "A3"), "Name 氏名");
  assert.equal(cellText(wb, "Form A", "B7"), "OLD SAMPLE TEXT");
  assert.ok(g.colPx.length >= 7 && g.rowPx.length >= 7);
  assert.ok(g.styles.some((s) => s.b) && g.styles.some((s) => s.bl) && g.styles.some((s) => s.bg === "#DDEEFF"));
  assert.throws(() => new Workbook(zip(new Map([["x.txt", Buffer.from("x")]]))), /Excel/);
});

test("workbook: fill keeps everything else, handles merges, symbols, numbers and clearing", () => {
  const wb = new Workbook(SAMPLE);
  wb.fill([
    { sheet: "Form A", cell: "D3", value: `Aye <Thu> & "Co" ’ 日本語\nline2` }, // inside merge B3:G3, goes to B3
    { sheet: "Form A", cell: "B4", value: "2008" }, { sheet: "Form A", cell: "D4", value: "3" }, { sheet: "Form A", cell: "F4", value: "14" },
    { sheet: "Form A", cell: "B5", value: "✓" }, { sheet: "Form A", cell: "D5", value: "" },
    { sheet: "Form A", cell: "B6", value: "780,000", num: 780000 },
    { sheet: "Form A", cell: "B7", value: "" },
    { sheet: "Form A", cell: "J20", value: "new row and cell" },
    { sheet: "Form B", cell: "B3", value: "Mother" },
    { sheet: "No such sheet", cell: "A1", value: "ignored" },
  ]);
  const out = new Workbook(wb.toBuffer());
  assert.equal(cellText(out, "Form A", "B3"), `Aye <Thu> & "Co" ’ 日本語\nline2`);
  assert.equal(cellText(out, "Form A", "F4"), "14");
  assert.equal(cellText(out, "Form A", "B5"), "✓");
  assert.equal(cellText(out, "Form A", "B6"), "780000");
  assert.equal(cellText(out, "Form A", "B7"), undefined); // cleared (the styled empty cell is not listed)
  assert.equal(cellText(out, "Form A", "J20"), "new row and cell");
  assert.equal(cellText(out, "Form B", "B3"), "Mother");
  assert.equal(cellText(out, "Form A", "A3"), "Name 氏名");          // untouched label
  assert.ok(out.grid(0).merges.includes("B3:G3"));                 // merges kept
  assert.ok(out.grid(0).styles.some((s) => s.b), "styles kept");
  const xml = out.text(out.sheets[0].path);
  assert.match(xml, /<c r="B6" s="\d+"><v>780000<\/v><\/c>/);       // numeric cell keeps its style
});

test("workbook: macro workbook becomes a normal .xlsx, other sheets can be hidden, scale is set", () => {
  const files = unzip(SAMPLE);
  files.set("xl/vbaProject.bin", Buffer.from("fake macro"));
  files.set("[Content_Types].xml", Buffer.from(files.get("[Content_Types].xml").toString()
    .replace("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml", "application/vnd.ms-excel.sheet.macroEnabled.main+xml")
    .replace("</Types>", '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>')));
  files.set("xl/_rels/workbook.xml.rels", Buffer.from(files.get("xl/_rels/workbook.xml.rels").toString()
    .replace("</Relationships>", '<Relationship Id="rId99" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/></Relationships>')));
  const wb = new Workbook(zip(files));
  assert.equal(wb.isMacro, true);
  wb.toXlsx().hideExcept(["Form B"]).setScale(93);
  const out = unzip(wb.toBuffer());
  assert.ok(!out.has("xl/vbaProject.bin"));
  assert.ok(!/vba|macro/i.test(out.get("[Content_Types].xml").toString()));
  assert.ok(!/vba/i.test(out.get("xl/_rels/workbook.xml.rels").toString()));
  const wbx = out.get("xl/workbook.xml").toString();
  assert.match(wbx, /<sheet state="hidden"[^>]*name="Form A"/);
  assert.match(wbx, /activeTab="1"/);
  assert.match(out.get("xl/worksheets/sheet1.xml").toString(), /<pageSetup[^>]*scale="93"/);
  assert.equal(new Workbook(wb.toBuffer()).isMacro, false);
});

test("values: dates split into parts, marks, numbers, text", () => {
  assert.equal(formatValue("2008-03-14", "ymd_ja"), "2008年3月14日");
  assert.equal(formatValue("2008-03-14", "y"), "2008"); assert.equal(formatValue("2008-03-14", "m"), "3"); assert.equal(formatValue("2008-03-14", "d"), "14");
  assert.equal(formatValue("2008-03-04", "dd"), "04"); assert.equal(formatValue("2008-03-14", "ymd_slash"), "2008/03/14");
  assert.equal(formatValue("2027-04", "ym_ja"), "2027年4月"); assert.equal(formatValue("2027-04", "d"), ""); assert.equal(formatValue("2008-03-14", "en_dmy"), "14 Mar 2008");
  assert.equal(formatValue("", "y"), ""); assert.equal(formatValue("free text", "y"), "free text");
  assert.equal(formatValue("780,000", "num"), 780000); assert.equal(formatValue("780000", "num_comma"), "780,000"); assert.equal(formatValue("abc", "upper"), "ABC");
  const data = { basic: { sex: "男", crim: "無", name: "A" }, last: { plan: "大学" } };
  assert.equal(valueFor({ type: "mark", source: "basic.sex", equals: "男" }, data).value, "✓");
  assert.equal(valueFor({ type: "mark", source: "basic.sex", equals: "女" }, data).value, "");
  assert.equal(valueFor({ type: "mark", source: "last.plan", op: "in", equals: "大学, 専門学校", mark: "○" }, data).value, "○");
  assert.equal(valueFor({ type: "mark", source: "basic.married", op: "empty" }, data).value, "✓"); // blank by default
  assert.equal(valueFor({ type: "text", text: "N/A" }, data).value, "N/A");
  assert.equal(formatValue("3", "pad2"), "03"); assert.equal(formatValue("12", "pad2"), "12");
  assert.equal(valueFor({ type: "text", text: "{basic.birthYear}年{basic.birthMonth}月{basic.birthDay}日 [{nope}] {today}" }, { basic: { birthYear: "2008", birthMonth: "3", birthDay: "14" } }, new Date("2026-11-13T00:00:00Z")).value, "2008年3月14日 [] 2026-11-13");
  assert.equal(valueFor({ type: "value", source: "edu.3.school" }, data).value, "");
  assert.equal(valueFor({ type: "value", source: "today", format: "y" }, data, new Date("2026-11-12T00:00:00Z")).value, "2026");
  const m = computeAssignments([{ sheet: "S", cell: "A1", type: "value", source: "basic.name" }], data);
  assert.deepEqual(m, [{ sheet: "S", cell: "A1", value: "A" }]);
});

test("mappings: only well-formed ones are kept", () => {
  const ok = validateMappings([
    { sheet: "Form A", cell: "B3", type: "value", source: "basic.name", format: "upper" },
    { sheet: "Form A", cell: "B3", type: "value", source: "basic.nationality" },      // same cell: last wins
    { sheet: "Form A", cell: "B5", type: "mark", source: "basic.sex", equals: "男", op: "bogus" },
    { sheet: "Form B", cell: "A1", type: "text", text: "Hello" },
    { sheet: "Nope", cell: "A1", type: "text", text: "x" }, { sheet: "Form A", cell: "b3", type: "text", text: "x" },
    { sheet: "Form A", cell: "A9", type: "value", source: "basic.__proto__" }, { sheet: "Form A", cell: "A9", type: "value", source: "a b" }, { sheet: "Form A", cell: "C9", type: "value", source: "appForm.birthPlace" }, { sheet: "Form A", cell: "A9", type: "weird" }, null,
  ], ["Form A", "Form B"]);
  assert.equal(ok.length, 4); assert.ok(ok.find((m) => m.source === "appForm.birthPlace"));
  assert.equal(ok.find((m) => m.cell === "B3").source, "basic.nationality");
  assert.equal(ok.find((m) => m.cell === "B5").op, "eq");
  assert.throws(() => validateMappings("x", ["A"]), /bad_mappings/);
});

async function start(env = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "metro-xl-"));
  const app = await createApp({ DATA_DIR: dir, ...env });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const call = async (method, p, body, headers = {}, raw) => {
    const r = await fetch(base + p, { method, headers: raw ? headers : { "content-type": "application/json", ...headers }, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
    const type = r.headers.get("content-type") || "";
    return [r.status, type.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()), r.headers];
  };
  return { app, call, done: async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); } };
}
const STUDENT = { basic: { name: "Aye Chan", sex: "男", dob: "2008-03-14" }, guarantor: "Mother K", fin: { tuition: "780,000" } };
const MAPPINGS = [
  { sheet: "Form A", cell: "B3", type: "value", source: "basic.name" },
  { sheet: "Form A", cell: "B4", type: "value", source: "basic.dob", format: "y" }, { sheet: "Form A", cell: "D4", type: "value", source: "basic.dob", format: "m" },
  { sheet: "Form A", cell: "F4", type: "value", source: "basic.dob", format: "d" },
  { sheet: "Form A", cell: "B5", type: "mark", source: "basic.sex", equals: "男" }, { sheet: "Form A", cell: "D5", type: "mark", source: "basic.sex", equals: "女" },
  { sheet: "Form A", cell: "B6", type: "value", source: "fin.tuition", format: "num" }, { sheet: "Form A", cell: "B7", type: "text", text: "" },
  { sheet: "Form B", cell: "B3", type: "value", source: "guarantor" },
];

test("excel API: upload, map, preview, download .xlsx, replace file, delete", async () => {
  const s = await start();
  const up = await s.call("PUT", "/api/xl/templates?filename=sample.xlsx&name=Application", SAMPLE, { "content-type": "application/octet-stream" }, true);
  assert.equal(up[0], 200); const id = up[1].id;
  assert.deepEqual(up[1].sheets, ["Form A", "Form B"]);
  assert.equal((await s.call("PUT", "/api/xl/templates?filename=x.xlsx", Buffer.from("not excel"), {}, true))[0], 400);
  assert.equal((await s.call("GET", "/api/xl/templates"))[1].list.length, 1);
  assert.ok((await s.call("GET", "/api/xl/catalog"))[1].groups.length > 10);
  const grid = (await s.call("GET", `/api/xl/templates/${id}/grid?sheet=0`))[1];
  assert.equal(grid.name, "Form A"); assert.ok(grid.cells.length > 5);
  assert.equal((await s.call("GET", `/api/xl/templates/${id}/grid?sheet=9`))[0], 404);
  const saved = (await s.call("PUT", `/api/xl/templates/${id}`, { mappings: MAPPINGS, pdfScale: 93 }))[1];
  assert.equal(saved.mappings.length, MAPPINGS.length); assert.equal(saved.pdfScale, 93);
  const prev = (await s.call("POST", `/api/xl/templates/${id}/preview`, { data: STUDENT }))[1].values;
  assert.equal(prev["Form A!B3"], "Aye Chan"); assert.equal(prev["Form A!B4"], "2008"); assert.equal(prev["Form A!B5"], "✓"); assert.equal(prev["Form A!D5"], "");
  const [st, buf, h] = await s.call("POST", `/api/xl/templates/${id}/generate?format=xlsx`, { data: STUDENT });
  assert.equal(st, 200); assert.match(h.get("content-disposition"), /filename\*=UTF-8''Aye%20Chan_Application\.xlsx/);
  const out = new Workbook(buf);
  assert.equal(cellText(out, "Form A", "B3"), "Aye Chan"); assert.equal(cellText(out, "Form A", "F4"), "14");
  assert.equal(cellText(out, "Form A", "B6"), "780000"); assert.equal(cellText(out, "Form A", "B7"), undefined); assert.equal(cellText(out, "Form B", "B3"), "Mother K");
  assert.match(out.text(out.sheets[0].path), /scale="93"/);
  const only = new Workbook((await s.call("POST", `/api/xl/templates/${id}/generate?format=xlsx`, { data: STUDENT, sheets: ["Form B"] }))[1]);
  assert.equal(only.sheets.find((x) => x.name === "Form A").state, "hidden");
  const orig = (await s.call("GET", `/api/xl/templates/${id}/file`))[1]; assert.equal(orig.length, SAMPLE.length);
  assert.equal((await s.call("PUT", `/api/xl/templates/${id}/file`, SAMPLE, {}, true))[1].mappings.length, MAPPINGS.length);
  assert.equal((await s.call("DELETE", `/api/xl/templates/${id}`))[0], 200);
  assert.equal((await s.call("GET", "/api/xl/templates"))[1].list.length, 0);
  assert.equal((await s.call("GET", `/api/xl/templates/${id}`))[0], 404);
  await s.done();
});

test("excel API: needs sign-in when it is on; only the admin deletes", async () => {
  const s = await start({ STAFF_PASSWORD: "pw", ADMIN_PASSWORD: "adm", SESSION_SECRET: "0123456789abcdef0123" });
  assert.equal((await s.call("GET", "/api/xl/templates"))[0], 401);
  const staff = (await s.call("POST", "/api/login", { password: "pw", name: "Aye" }))[1], admin = (await s.call("POST", "/api/login", { password: "adm" }))[1];
  const h = (t) => ({ authorization: "Bearer " + t.token });
  const up = await s.call("PUT", "/api/xl/templates?filename=t.xlsx", SAMPLE, h(staff), true);
  assert.equal(up[0], 200);
  assert.equal((await s.call("DELETE", `/api/xl/templates/${up[1].id}`, undefined, h(staff)))[0], 403);
  assert.equal((await s.call("DELETE", `/api/xl/templates/${up[1].id}`, undefined, h(admin)))[0], 200);
  await s.done();
});

test("excel API: AI suggestions are checked before they are returned", async () => {
  const s = await start({ ANTHROPIC_API_KEY: "k" });
  const id = (await s.call("PUT", "/api/xl/templates?filename=t.xlsx", SAMPLE, {}, true))[1].id;
  const real = globalThis.fetch; let prompt = "";
  globalThis.fetch = async (u, o) => String(u).includes("anthropic") ? (prompt = JSON.parse(o.body).messages[0].content.at(-1).text, new Response(JSON.stringify({ content: [{ type: "text", text: "Here:\n```json\n" + JSON.stringify([
    { sheet: "Form A", cell: "B3", type: "value", source: "basic.name" }, { sheet: "Form A", cell: "B5", type: "mark", source: "basic.sex", equals: "男" },
    { sheet: "Form A", cell: "B3", type: "value", source: "not.a.field" }, { sheet: "Nope", cell: "A1", type: "text", text: "x" }]) + "\n```" }] }))) : real(u, o);
  try {
    const [st, out] = await s.call("POST", `/api/xl/templates/${id}/suggest`, {});
    assert.equal(st, 200); assert.equal(out.suggestions.length, 2);
    assert.deepEqual(out.suggestions.map((m) => m.cell).sort(), ["B3", "B5"]);
    assert.match(prompt, /Sheet "Form A"/); assert.match(prompt, /A3: Name 氏名/); assert.match(prompt, /basic\.name = /);
  } finally { globalThis.fetch = real; }
  await s.done();
});

test("excel API: AI suggestions use the page's own fields and drop unknown ones", async () => {
  const s = await start({ ANTHROPIC_API_KEY: "k" });
  const id = (await s.call("PUT", "/api/xl/templates?filename=t.xlsx", SAMPLE, {}, true))[1].id;
  const real = globalThis.fetch; let prompt = "";
  globalThis.fetch = async (u, o) => String(u).includes("anthropic") ? (prompt = JSON.parse(o.body).messages[0].content.at(-1).text, new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify([
    { sheet: "Form A", cell: "B3", type: "value", source: "basic.name" }, { sheet: "Form A", cell: "B5", type: "mark", source: "basic.sex", equals: "Male" },
    { sheet: "Form A", cell: "B6", type: "value", source: "zzz.invented" }, { sheet: "Form A", cell: "B7", type: "text", text: "{basic.name}" }]) }] }))) : real(u, o);
  try {
    const fields = [{ key: "basic.name", label: "Name (氏名)" }, { key: "basic.sex", label: "Sex", options: ["Male", "Female"] }];
    const [st, out] = await s.call("POST", `/api/xl/templates/${id}/suggest`, { fields });
    assert.equal(st, 200); assert.deepEqual(out.suggestions.map((m) => m.cell).sort(), ["B3", "B5", "B7"]);
    assert.match(prompt, /basic\.sex = Sex \[values: Male \/ Female\]/); assert.match(prompt, /separate 年/); assert.ok(!/Stored values/.test(prompt));
  } finally { globalThis.fetch = real; }
  await s.done();
});

test("excel API: PDF download (needs LibreOffice)", { skip: !hasLibreOffice && "LibreOffice is not installed" }, async () => {
  const s = await start();
  const id = (await s.call("PUT", "/api/xl/templates?filename=t.xlsx", SAMPLE, {}, true))[1].id;
  await s.call("PUT", `/api/xl/templates/${id}`, { mappings: MAPPINGS });
  const [st, pdf, h] = await s.call("POST", `/api/xl/templates/${id}/generate?format=pdf`, { data: STUDENT });
  assert.equal(st, 200); assert.equal(h.get("content-type"), "application/pdf"); assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.match(h.get("content-disposition"), /Aye%20Chan_t\.pdf/);
  await s.done();
});
