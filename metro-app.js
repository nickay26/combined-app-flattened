// Metro IT applicant system: HTTP server, REST API, live updates (Server-Sent Events).
// Needs only Node.js 22.13 or newer. No npm packages.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openStore } from "./lib/store.js";
import { makeAuth } from "./lib/auth.js";
import { callAI } from "./lib/ai.js";
import { makeXl } from "./lib/xlsx/routes.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };
const SEC = { "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer" };
const ID = /^[A-Za-z0-9_-]{1,64}$/, KEY = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/, CID = /^[A-Za-z0-9_-]{8,64}$/;
const FKEY = /^[A-Za-z_][A-Za-z0-9_]{0,60}$/, BADKEY = new Set(["__proto__", "constructor", "prototype"]);
const isRecord = (d) => d && typeof d === "object" && !Array.isArray(d) && d.basic && typeof d.basic === "object";

const json = (res, status, obj, headers = {}) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...SEC, ...headers });
  res.end(JSON.stringify(obj));
};
const readBody = (req, limit = 1_500_000) => new Promise((resolve, reject) => {
  const chunks = []; let n = 0, over = false;
  req.on("data", (c) => { n += c.length; if (n > limit) { over = true; chunks.length = 0; } else if (!over) chunks.push(c); });
  req.on("end", () => over ? reject(Object.assign(new Error("too_large"), { status: 413 })) : resolve(Buffer.concat(chunks).toString("utf8")));
  req.on("error", reject);
});
const readJson = async (req, limit) => {
  const text = await readBody(req, limit);
  try { return JSON.parse(text || "null"); } catch { throw Object.assign(new Error("bad_json"), { status: 400 }); }
};

const readRaw = (req, limit) => new Promise((resolve, reject) => {
  const chunks = []; let n = 0, over = false;
  req.on("data", (c) => { n += c.length; if (n > limit) { over = true; chunks.length = 0; } else if (!over) chunks.push(c); });
  req.on("end", () => over ? reject(Object.assign(new Error("too_large"), { status: 413 })) : resolve(Buffer.concat(chunks)));
  req.on("error", reject);
});

export async function createApp(env = process.env, opts = {}) {
  const store = await openStore({ DATA_DIR: path.join(ROOT, "data"), ...env }, opts);
  const auth = makeAuth(env);
  const PUBLIC = path.join(ROOT, "public");
  const clients = new Map(); // cid -> { res, name, student }

  const send = (res, ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
  const broadcast = (ev, data) => { for (const c of clients.values()) send(c.res, ev, data); };
  const presence = () => [...clients].map(([cid, c]) => ({ cid, name: c.name, student: c.student }));
  const toOut = (r) => ({ id: r.id, data: JSON.parse(r.data), version: r.version, by: r.updated_by, at: r.updated_at });
  const templates = async () => { const v = await store.getSetting("templates"); return v ? JSON.parse(v) : []; };
  const heartbeat = setInterval(() => { for (const c of clients.values()) c.res.write(": ping\n\n"); }, 25_000);
  heartbeat.unref();
  const xl = makeXl({ store, env, json, readJson, readRaw, callAI, broadcast });

  const saveStudent = async (id, data, name) => {
    const at = Date.now();
    const version = await store.put(id, JSON.stringify(data), at, name);
    const out = { id, data, version, by: name, at };
    broadcast("student", out);
    return out;
  };

  async function api(req, res, url) {
    const parts = url.pathname.slice(5).split("/").filter(Boolean), m = req.method, p0 = parts[0];
    if (p0 === "health") { await store.ping(); return json(res, 200, { ok: true, db: store.kind }); }
    if (p0 === "config") return json(res, 200, { auth: auth.on });
    if (p0 === "login" && m === "POST") {
      if (!auth.on) return json(res, 400, { error: "auth_off" });
      const b = (await readJson(req, 10_000)) || {};
      const out = auth.login(String(b.password || ""), b.name);
      if (!out) { await new Promise((r) => setTimeout(r, 800)); return json(res, 401, { error: "bad_password" }); }
      return json(res, 200, out);
    }
    const sess = auth.session(req, url);
    if (!sess) return json(res, 401, { error: "unauthorized" });
    if (p0 === "xl") return xl(req, res, url, parts.slice(1), sess);

    if (p0 === "state" && m === "GET")
      return json(res, 200, { students: (await store.list()).map(toOut), templates: await templates(), me: sess });
    if (p0 === "export" && m === "GET")
      return json(res, 200, { exportedAt: new Date().toISOString(), students: (await store.list()).map(toOut), templates: await templates() });

    if (p0 === "events" && m === "GET") {
      let cid = url.searchParams.get("cid"); if (!CID.test(cid || "")) cid = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no", ...SEC });
      res.write("retry: 2000\n\n");
      clients.set(cid, { res, name: sess.name, student: null });
      broadcast("presence", presence());
      req.on("close", () => { if (clients.get(cid)?.res === res) { clients.delete(cid); broadcast("presence", presence()); } });
      return;
    }
    if (p0 === "presence" && m === "POST") {
      const b = (await readJson(req, 10_000)) || {}, c = clients.get(b.cid);
      if (c) {
        c.student = ID.test(String(b.student || "")) ? b.student : null;
        if (auth.on === false && b.name) c.name = String(b.name).replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40) || c.name;
        broadcast("presence", presence());
      }
      return json(res, 200, { ok: true });
    }
    if (p0 === "templates" && m === "PUT") {
      const b = await readJson(req);
      if (!b || !Array.isArray(b.list) || b.list.length > 200) return json(res, 400, { error: "bad_request" });
      await store.putSetting("templates", JSON.stringify(b.list), Date.now(), sess.name);
      broadcast("templates", { list: b.list, by: sess.name });
      return json(res, 200, { ok: true });
    }
    if (p0 === "students" && parts[1]) {
      const id = parts[1];
      if (!ID.test(id)) return json(res, 400, { error: "bad_id" });
      if (m === "PUT") {
        const data = await readJson(req);
        if (!isRecord(data)) return json(res, 400, { error: "bad_record" });
        return json(res, 200, await saveStudent(id, data, sess.name));
      }
      if (m === "PATCH") { // merge top-level sections so two people editing different sections do not overwrite each other
        const b = await readJson(req);
        if (!b || !b.patch || typeof b.patch !== "object" || Array.isArray(b.patch)) return json(res, 400, { error: "bad_request" });
        const at = Date.now();
        const done = await store.update(id, (doc) => {
          // deep: true merges field by field inside a section ({ appForm: { birthPlace: "x" } }), so two people
          // typing in different fields of the same tab never overwrite each other; null removes a field or section
          const deep = b.deep === true, plain = (o) => o && typeof o === "object" && !Array.isArray(o);
          for (const [k, v] of Object.entries(b.patch)) {
            if (!KEY.test(k) || BADKEY.has(k)) continue;
            if (v === null) delete doc[k];
            else if (deep && plain(v)) {
              if (!plain(doc[k])) doc[k] = {};
              for (const [f, fv] of Object.entries(v)) { if (!FKEY.test(f) || BADKEY.has(f)) continue; if (fv === null) delete doc[k][f]; else doc[k][f] = fv; }
            } else doc[k] = v;
          }
          if (!isRecord(doc)) throw Object.assign(new Error("bad_record"), { status: 400 });
          return doc;
        }, at, sess.name);
        if (!done) return json(res, 404, { error: "not_found" });
        const out = { id, data: JSON.parse(done.data), version: done.version, by: sess.name, at };
        broadcast("student", out);
        return json(res, 200, out);
      }
      if (m === "DELETE") {
        if (auth.on && sess.role !== "admin") return json(res, 403, { error: "admin_only" });
        await store.remove(id);
        broadcast("delete", { id, by: sess.name });
        return json(res, 200, { ok: true });
      }
    }
    if (p0 === "generate" && m === "POST") {
      const { prompt = "", images = [] } = (await readJson(req, 8_000_000)) || {};
      if (typeof prompt !== "string" || prompt.length > 8000 || !Array.isArray(images) || images.length < 1 || images.length > 4) return json(res, 400, { error: "bad_request" });
      const ok = images.every((i) => i && ["image/jpeg", "image/png", "image/webp"].includes(i.type) && typeof i.data === "string");
      if (!ok || images.reduce((n, i) => n + i.data.length, 0) > 6_000_000) return json(res, 413, { error: "too_large" });
      const out = await callAI(prompt, images, env);
      if (out.error) return json(res, out.status, { error: out.error });
      return json(res, 200, { text: out.text, provider: out.provider });
    }
    return json(res, 404, { error: "not_found" });
  }

  async function serveStatic(req, res, url) {
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, SEC); return res.end(); }
    let p; try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400, SEC); return res.end(); }
    if (p.endsWith("/")) p += "index.html";
    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403, SEC); return res.end(); }
    try {
      const buf = await readFile(file);
      res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache", ...SEC });
      res.end(req.method === "HEAD" ? undefined : buf);
    } catch { res.writeHead(404, { "content-type": "text/plain", ...SEC }); res.end("Not found"); }
  }

  async function requestListener(req, res) {
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname.startsWith("/api/")) await api(req, res, url); else await serveStatic(req, res, url);
    } catch (e) {
      if (!res.headersSent) json(res, e.status || 500, { error: e.status ? e.message : "server_error" });
      if (!e.status) console.error(e);
    }
  }

  const server = http.createServer(requestListener);

  return {
    server, requestListener, store, clients,
    backup: () => store.backup(),
    close: async () => {
      clearInterval(heartbeat);
      for (const c of clients.values()) c.res.end();
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      await store.close();
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const port = Number(process.env.PORT) || 3000;
  let app;
  try { app = await createApp(); }
  catch (e) { console.error("Could not start:", e.message); process.exit(1); }
  const backup = () => app.backup().then((f) => f && console.log("Backup:", f)).catch((e) => console.error("backup failed:", e.message));
  await backup();
  setInterval(backup, 6 * 3600e3).unref();
  app.server.listen(port, "0.0.0.0", () => {
    console.log(`Metro applicant system running at http://localhost:${port}`);
    console.log(makeAuth(process.env).on ? "Sign-in: ON" : "Sign-in: OFF (open access). Set STAFF_PASSWORD to turn it on.");
    console.log(`Database: ${app.store.kind} (${app.store.where})`);
  });
  const stop = () => app.close().then(() => process.exit(0));
  process.on("SIGTERM", stop); process.on("SIGINT", stop);
}
