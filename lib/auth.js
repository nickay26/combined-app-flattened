// Optional password sign-in. Without STAFF_PASSWORD the app is open (no sign-in).
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const clean = (s) => String(s || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);

export function makeAuth(env) {
  const staff = env.STAFF_PASSWORD, admin = env.ADMIN_PASSWORD, on = Boolean(staff);
  // Without a SESSION_SECRET a random one is used, so everyone signs in again after a restart.
  const secret = env.SESSION_SECRET && env.SESSION_SECRET.length >= 16 ? env.SESSION_SECRET : randomBytes(32).toString("hex");
  const mac = (body) => createHmac("sha256", secret).update(body).digest("base64url");
  const verify = (token) => {
    const [body, sig] = String(token || "").split(".");
    if (!body || !sig || !same(sig, mac(body))) return null;
    try {
      const p = JSON.parse(Buffer.from(body, "base64url").toString());
      return p.exp > Date.now() ? { role: p.role, name: p.name } : null;
    } catch { return null; }
  };
  return {
    on,
    login(password, name) {
      const role = admin && same(password, admin) ? "admin" : same(password, staff || "") && on ? "staff" : null;
      if (!role) return null;
      const n = clean(name) || role;
      const body = Buffer.from(JSON.stringify({ role, name: n, exp: Date.now() + 12 * 3600e3 })).toString("base64url");
      return { token: `${body}.${mac(body)}`, role, name: n };
    },
    session(req, url) {
      if (!on) {
        let n = "";
        try { n = decodeURIComponent(req.headers["x-user"] || "") } catch {}
        return { role: "admin", name: clean(n || url.searchParams.get("name")) || "guest" };
      }
      const h = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      return verify(h || url.searchParams.get("token"));
    },
  };
}
