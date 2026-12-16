// Tiny XML helpers for spreadsheet files.
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const unesc = (s) => String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, g) =>
  g === "amp" ? "&" : g === "lt" ? "<" : g === "gt" ? ">" : g === "quot" ? '"' : g === "apos" ? "'" :
  String.fromCodePoint(g[1] === "x" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10)));
export const attrs = (s) => { const o = {}; for (const m of String(s).matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) o[m[1]] = unesc(m[2]); return o; };
export const colNum = (c) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
export const colName = (n) => { let s = ""; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
export const parseRef = (ref) => { const m = /^([A-Z]{1,3})([0-9]{1,7})$/.exec(ref); return m ? { c: colNum(m[1]), r: Number(m[2]) } : null; };
