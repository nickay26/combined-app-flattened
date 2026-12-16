import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../server.js";
import { openStore, copyAll, wantsMysql } from "../lib/store.js";
import { makeFakeMysql } from "./fake-mysql2.js";

// The same tests run on SQLite, on the MySQL store with a stand-in driver, and (optionally) on a real MySQL server.
// For the real one set TEST_MYSQL_URL to an EMPTY test database, e.g. mysql://user:pass@localhost:3306/metro_test
const BACKENDS = ["sqlite", "mysql (stand-in driver)", ...(process.env.TEST_MYSQL_URL ? ["mysql (real server)"] : [])];

async function start(env = {}, be = "sqlite") {
  const dir = mkdtempSync(path.join(os.tmpdir(), "metro-"));
  let opts = {}, appEnv = { DATA_DIR: dir, ...env };
  if (be.startsWith("mysql (stand-in")) { opts = { mysqlModule: makeFakeMysql().module }; appEnv = { DB_TYPE: "mysql", MYSQL_URL: "mysql://u:p@h:3306/db", ...env }; }
  if (be.startsWith("mysql (real")) { appEnv = { DB_TYPE: "mysql", MYSQL_URL: process.env.TEST_MYSQL_URL, METRO_TEST_RESET: "1", ...env }; }
  const app = await createApp(appEnv, opts);
  if (be.startsWith("mysql (real")) await app.store.wipeForTests();
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const call = async (method, p, body, headers = {}) => {
    const r = await fetch(base + p, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    return [r.status, await r.json().catch(() => null)];
  };
  return { app, base, call, done: async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); } };
}
// Reads a Server-Sent Events stream and lets a test wait for a given event.
async function listen(url) {
  const ctl = new AbortController(), r = await fetch(url, { signal: ctl.signal });
  const reader = r.body.getReader(), dec = new TextDecoder(), events = [];
  let buf = "";
  (async () => {
    try { for (;;) { const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf("\n\n")) >= 0) { const blk = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = /^event: (.+)$/m.exec(blk), d = /^data: (.+)$/m.exec(blk); if (ev && d) events.push({ ev: ev[1], data: JSON.parse(d[1]) }); } } } catch {}
  })();
  const wait = async (ev, ok = () => true, ms = 3000) => { const t0 = Date.now(); for (;;) { const f = events.find((e) => e.ev === ev && ok(e.data)); if (f) return f.data; if (Date.now() - t0 > ms) throw new Error(`no ${ev} event`); await new Promise((r) => setTimeout(r, 20)); } };
  return { wait, events, status: r.status, close: () => ctl.abort() };
}

for (const be of BACKENDS) {
test(`[${be}] open mode: config, create, read, merge, delete`, async () => {
  const s = await start({}, be);
  assert.deepEqual((await s.call("GET", "/api/config"))[1], { auth: false });
  assert.equal((await s.call("GET", "/api/state"))[1].students.length, 0);
  let [st, out] = await s.call("PUT", "/api/students/s1", { basic: { name: "Aye" }, guarantor: "G" }, { "x-user": "Tester" });
  assert.equal(st, 200); assert.equal(out.version, 1); assert.equal(out.by, "Tester");
  [st, out] = await s.call("PATCH", "/api/students/s1", { patch: { basic: { name: "Aye Aye" } } });
  assert.equal(out.version, 2); assert.equal(out.data.guarantor, "G"); assert.equal(out.data.basic.name, "Aye Aye");
  [st, out] = await s.call("PATCH", "/api/students/s1", { patch: { guarantor: null, fin: { tuition: "1" } } });
  assert.equal(out.data.guarantor, undefined); assert.equal(out.data.fin.tuition, "1"); assert.equal(out.data.basic.name, "Aye Aye");
  assert.equal((await s.call("PATCH", "/api/students/nope", { patch: { a: 1 } }))[0], 404);
  assert.equal((await s.call("PUT", "/api/students/bad id", { basic: {} }))[0], 400);
  assert.equal((await s.call("PUT", "/api/students/s2", { nope: 1 }))[0], 400);
  // a patch that would leave an invalid record is refused and nothing is written
  assert.equal((await s.call("PATCH", "/api/students/s1", { patch: { basic: "broken" } }))[0], 400);
  assert.equal((await s.call("GET", "/api/state"))[1].students[0].data.basic.name, "Aye Aye");
  assert.equal((await s.call("GET", "/api/health"))[1].ok, true);
  assert.equal((await s.call("GET", "/api/state"))[1].students.length, 1);
  assert.equal((await s.call("DELETE", "/api/students/s1"))[0], 200);
  assert.equal((await s.call("GET", "/api/state"))[1].students.length, 0);
  await s.done();
});

test(`[${be}] live updates reach other screens at once, with presence`, async () => {
  const s = await start({}, be);
  const a = await listen(`${s.base}/api/events?cid=clientAAAA1&name=Aye`);
  const b = await listen(`${s.base}/api/events?cid=clientBBBB2&name=Min`);
  const pres = await a.wait("presence", (p) => p.length === 2);
  assert.deepEqual(pres.map((p) => p.name).sort(), ["Aye", "Min"]);
  await s.call("POST", "/api/presence", { cid: "clientBBBB2", student: "s9", name: "Min" });
  const p2 = await a.wait("presence", (p) => p.some((x) => x.student === "s9"));
  assert.equal(p2.find((x) => x.cid === "clientBBBB2").name, "Min");
  const t0 = Date.now();
  await s.call("PUT", "/api/students/s9", { basic: { name: "Live" } }, { "x-user": "Aye" });
  const got = await b.wait("student", (d) => d.id === "s9");
  assert.equal(got.data.basic.name, "Live"); assert.equal(got.by, "Aye");
  assert.ok(Date.now() - t0 < 1000, "update arrived in under a second");
  await s.call("PUT", "/api/templates", { list: [{ id: "t1", ja: "x" }] });
  assert.equal((await a.wait("templates")).list[0].id, "t1");
  assert.equal((await s.call("GET", "/api/state"))[1].templates[0].id, "t1");
  await s.call("DELETE", "/api/students/s9");
  assert.equal((await b.wait("delete")).id, "s9");
  a.close(); b.close();
  await s.done();
});

test(`[${be}] two people editing different sections do not overwrite each other`, async () => {
  const s = await start({}, be);
  await s.call("PUT", "/api/students/s1", { basic: { name: "N" }, last: {}, guarantor: "" });
  await Promise.all([
    s.call("PATCH", "/api/students/s1", { patch: { basic: { name: "N", email: "a@b.c" } } }),
    s.call("PATCH", "/api/students/s1", { patch: { guarantor: "Mother" } }),
    s.call("PATCH", "/api/students/s1", { patch: { last: { plan: "大学" } } }),
  ]);
  const d = (await s.call("GET", "/api/state"))[1].students[0].data;
  assert.equal(d.basic.email, "a@b.c"); assert.equal(d.guarantor, "Mother"); assert.equal(d.last.plan, "大学");
  await s.done();
});

test(`[${be}] field-level patches: two people in the same section keep each other's fields`, async () => {
  const s = await start({}, be);
  await s.call("PUT", "/api/students/s1", { basic: { name: "N" }, appForm: { birthPlace: "Mandalay" } });
  await Promise.all([
    s.call("PATCH", "/api/students/s1", { deep: true, patch: { appForm: { address: "No 1" } } }),
    s.call("PATCH", "/api/students/s1", { deep: true, patch: { appForm: { telephone: "123" }, academic: { schoolName1: "S1", gone: null } } }),
  ]);
  let d = (await s.call("GET", "/api/state"))[1].students[0].data;
  assert.deepEqual(d.appForm, { birthPlace: "Mandalay", address: "No 1", telephone: "123" });
  assert.deepEqual(d.academic, { schoolName1: "S1" });
  await s.call("PATCH", "/api/students/s1", { deep: true, patch: { appForm: { address: null }, basic: { name: "M" } } });
  d = (await s.call("GET", "/api/state"))[1].students[0].data;
  assert.equal(d.appForm.address, undefined); assert.equal(d.appForm.birthPlace, "Mandalay"); assert.equal(d.basic.name, "M");
  await s.call("PATCH", "/api/students/s1", { deep: true, patch: { appForm: { constructor: "x", ok: "1" } } });
  d = (await s.call("GET", "/api/state"))[1].students[0].data;
  assert.equal(d.appForm.ok, "1"); assert.equal(Object.hasOwn(d.appForm, "constructor"), false);
  await s.done();
});

test(`[${be}] sign-in turns on with STAFF_PASSWORD`, async () => {
  const s = await start({ STAFF_PASSWORD: "pw", ADMIN_PASSWORD: "adm", SESSION_SECRET: "0123456789abcdef0123" }, be);
  assert.deepEqual((await s.call("GET", "/api/config"))[1], { auth: true });
  assert.equal((await s.call("GET", "/api/state"))[0], 401);
  assert.equal((await s.call("POST", "/api/login", { password: "nope" }))[0], 401);
  const staff = (await s.call("POST", "/api/login", { password: "pw", name: "Aye" }))[1];
  const admin = (await s.call("POST", "/api/login", { password: "adm" }))[1];
  assert.equal(staff.role, "staff"); assert.equal(admin.role, "admin");
  const h = (t) => ({ authorization: "Bearer " + t });
  assert.equal((await s.call("PUT", "/api/students/s1", { basic: {} }, h(staff.token)))[0], 200);
  assert.equal((await s.call("GET", "/api/state", undefined, h(staff.token + "x")))[0], 401);
  assert.equal((await s.call("DELETE", "/api/students/s1", undefined, h(staff.token)))[0], 403);
  assert.equal((await s.call("DELETE", "/api/students/s1", undefined, h(admin.token)))[0], 200);
  assert.equal((await fetch(`${s.base}/api/events?cid=clientCCCC3`)).status, 401);
  const ev = await listen(`${s.base}/api/events?cid=clientCCCC3&token=${staff.token}`);
  assert.equal(ev.status, 200);
  assert.equal((await ev.wait("presence"))[0].name, "Aye");
  ev.close();
  await s.done();
});

test(`[${be}] AI reading uses the chosen provider and refuses bad input`, async () => {
  const body = { prompt: "P", images: [{ type: "image/jpeg", data: "AAAA" }] };
  let s = await start({}, be);
  assert.equal((await s.call("POST", "/api/generate", body))[0], 501);
  await s.done();
  s = await start({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "k", GEMINI_MODEL: "gm" }, be);
  const real = globalThis.fetch; let seen;
  globalThis.fetch = async (u, o) => String(u).includes("generativelanguage") ? (seen = { u: String(u), key: o.headers["x-goog-api-key"] }, new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }))) : real(u, o);
  try {
    const [st, out] = await s.call("POST", "/api/generate", body);
    assert.equal(st, 200); assert.equal(out.text, "{}"); assert.equal(out.provider, "gm"); assert.match(seen.u, /models\/gm:generateContent/); assert.equal(seen.key, "k");
  } finally { globalThis.fetch = real; }
  assert.equal((await s.call("POST", "/api/generate", { prompt: "P", images: [{ type: "text/html", data: "A" }] }))[0], 413);
  assert.equal((await s.call("POST", "/api/generate", { prompt: "P", images: [] }))[0], 400);
  await s.done();
});

test(`[${be}] static files are served and path tricks are refused`, async () => {
  const s = await start({}, be);
  const r = await fetch(s.base + "/"); assert.equal(r.status, 200); assert.match(await r.text(), /<html/);
  assert.equal((await fetch(s.base + "/script.js")).status, 200);
  assert.equal((await fetch(s.base + "/nothing.js")).status, 404);
  const code = await new Promise((resolve) => http.get({ host: "127.0.0.1", port: s.app.server.address().port, path: "/%2e%2e/server.js" }, (res) => { res.resume(); resolve(res.statusCode); }));
  assert.ok(code === 403 || code === 404, "path traversal refused, got " + code);
  await s.done();
});

test(`[${be}] daily backup makes a readable copy of the database (SQLite) or is left to MySQL tools`, async () => {
  const s = await start({}, be);
  await s.call("PUT", "/api/students/s1", { basic: { name: "B" } });
  const file = await s.app.backup();
  if (be === "sqlite") assert.ok(existsSync(file)); else assert.equal(file, null); // MySQL: use mysqldump or the host's backups
  await s.app.backup(); // a second call the same day does nothing and does not fail
  await s.done();
});
}

test("database choice, migration from SQLite and a clear message when the driver is missing", async () => {
  assert.equal(wantsMysql({}), false);
  assert.equal(wantsMysql({ MYSQL_URL: "mysql://u:p@h/db" }), true);
  assert.equal(wantsMysql({ MYSQL_HOST: "db" }), true);
  assert.equal(wantsMysql({ DB_TYPE: "sqlite", MYSQL_URL: "x" }), false);
  assert.equal(wantsMysql({ DB_TYPE: "mysql" }), true);
  const dir = mkdtempSync(path.join(os.tmpdir(), "metro-"));
  const src = await openStore({ DATA_DIR: dir });
  await src.put("a", JSON.stringify({ basic: { name: "日本語 テスト" } }), 111, "Aye");
  await src.put("b", JSON.stringify({ basic: { name: "B" } }), 222, "Min");
  await src.putSetting("templates", JSON.stringify([{ id: "t1" }]), 1, "x");
  const fake = makeFakeMysql();
  const dst = await openStore({ DB_TYPE: "mysql", MYSQL_URL: "mysql://u:p@h:3306/db" }, { mysqlModule: fake.module });
  assert.equal(await copyAll(src, dst), 2);
  const rows = await dst.list();
  assert.deepEqual(rows.map((r) => r.id), ["a", "b"]);
  assert.equal(JSON.parse(rows[0].data).basic.name, "日本語 テスト");
  assert.equal(rows[1].updated_at, 222); assert.equal(typeof rows[1].version, "number"); // numbers come back as numbers
  assert.deepEqual(JSON.parse(await dst.getSetting("templates")), [{ id: "t1" }]);
  assert.equal(fake.log.pools[0].uri, "mysql://u:p@h:3306/db"); assert.equal(fake.log.pools[0].charset, "utf8mb4");
  assert.match(dst.where, /\*\*\*@|u:\*\*\*/); assert.ok(!dst.where.includes(":p@"), "password is hidden in logs");
  await src.close(); await dst.close(); rmSync(dir, { recursive: true, force: true });
  await assert.rejects(() => openStore({ DB_TYPE: "mysql", MYSQL_HOST: "127.0.0.1", MYSQL_PORT: "1" }), /npm install|Cannot use the MySQL/);
});
