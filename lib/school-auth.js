// Optional shared-password gate for School Forms. Same idea as Metro's own
// STAFF_PASSWORD (lib/auth.js) — without STUDENT_PASSWORD set, School Forms
// stays open (no sign-in), matching Metro's "no password = no gate" default.
//
// Delivered as an HttpOnly cookie rather than a bearer token like Metro's,
// because School Forms serves plain static pages (and an iframe inside
// pages/index.html) rather than a single-page app that can attach an
// Authorization header to every request.
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

const COOKIE_NAME = "school_session";
const THIRTY_DAYS_MS = 30 * 24 * 3600e3;

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || "").split(";").forEach((pair) => {
    const i = pair.indexOf("=");
    if (i === -1) return;
    out[pair.slice(0, i).trim()] = decodeURIComponent(pair.slice(i + 1).trim());
  });
  return out;
}

function loginPageHtml(wrongPassword) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>School Forms — Sign in</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Shippori+Mincho:wght@500;600&display=swap');
  :root { --accent:#C1502E; --accent-deep:#8C3A1F; --paper:#F7F3EA; --paper-2:#FFFDF9; --ink:#262220; --ink-soft:#5B544E; --line:#E4DCCF; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; font-family: 'Inter', sans-serif; background: var(--paper); }
  .card { width: 100%; max-width: 360px; background: var(--paper-2); border: 1px solid var(--line); border-radius: 14px; padding: 32px; }
  h1 { margin: 0 0 6px 0; font-size: 20px; font-family: 'Shippori Mincho', serif; color: var(--accent-deep); }
  p { margin: 0 0 20px 0; font-size: 13px; color: var(--ink-soft); }
  label { display: block; font-size: 12px; font-weight: 600; color: var(--ink-soft); margin-bottom: 6px; }
  input { width: 100%; padding: 10px 12px; border: 1px solid var(--line); border-radius: 7px; font-size: 14px; font-family: inherit; }
  button { width: 100%; margin-top: 16px; padding: 10px; border: none; border-radius: 7px; background: var(--accent); color: #fff; font-size: 14px; font-weight: 700; cursor: pointer; }
  button:hover { background: var(--accent-deep); }
  .error { color: #b91c1c; font-size: 13px; margin: 0 0 16px 0; }
</style>
</head>
<body>
  <form class="card" method="POST" action="/school/login">
    <h1>School Forms</h1>
    <p>Enter the access password your school gave you.</p>
    ${wrongPassword ? '<p class="error">That password isn\u2019t right — try again.</p>' : ""}
    <label for="password">Password</label>
    <input id="password" name="password" type="password" autofocus required>
    <button type="submit">Continue</button>
  </form>
</body>
</html>`;
}

export function makeSchoolGate(env) {
  const password = env.STUDENT_PASSWORD;
  const on = Boolean(password);
  const secret = env.SESSION_SECRET && env.SESSION_SECRET.length >= 16 ? env.SESSION_SECRET : randomBytes(32).toString("hex");
  const mac = (body) => createHmac("sha256", secret).update(body).digest("base64url");

  function sign(exp) {
    const body = Buffer.from(JSON.stringify({ exp })).toString("base64url");
    return `${body}.${mac(body)}`;
  }
  function verify(token) {
    const [body, sig] = String(token || "").split(".");
    if (!body || !sig || !same(sig, mac(body))) return false;
    try {
      return JSON.parse(Buffer.from(body, "base64url").toString()).exp > Date.now();
    } catch {
      return false;
    }
  }

  function handleLogin(req, res) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; if (body.length > 1e4) req.destroy(); });
    req.on("end", () => {
      const entered = new URLSearchParams(body).get("password") || "";
      if (password && same(entered, password)) {
        const token = sign(Date.now() + THIRTY_DAYS_MS);
        res.setHeader("Set-Cookie", `${COOKIE_NAME}=${token}; Path=/school; HttpOnly; SameSite=Lax; Max-Age=${THIRTY_DAYS_MS / 1000}`);
        res.writeHead(302, { Location: "/school/" });
        return res.end();
      }
      res.writeHead(401, { "Content-Type": "text/html; charset=utf-8" });
      res.end(loginPageHtml(true));
    });
  }

  function handleLogout(req, res) {
    res.setHeader("Set-Cookie", `${COOKIE_NAME}=; Path=/school; HttpOnly; SameSite=Lax; Max-Age=0`);
    res.writeHead(302, { Location: "/school/" });
    res.end();
  }

  // Express-compatible middleware: (req, res, next) => void
  function middleware(req, res, next) {
    if (!on) return next();
    if (req.path === "/login" && req.method === "POST") return handleLogin(req, res);
    if (req.path === "/logout") return handleLogout(req, res);
    if (verify(parseCookies(req)[COOKIE_NAME])) return next();
    // Pages get the HTML login form; API calls get JSON so fetch().then(r => r.json())
    // in autosave.js and friends fails cleanly instead of trying to parse an HTML page.
    if (req.path.startsWith("/api/")) {
      res.writeHead(401, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ success: false, message: "Sign in required" }));
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(loginPageHtml(false));
  }

  return { on, middleware };
}
