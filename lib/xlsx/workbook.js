// Reads and fills .xlsx / .xlsm templates without any npm package.
// Only the cells you fill are rewritten; everything else (styles, merges, logo, page setup) is left untouched.
import { unzip, zip } from "./zip.js";
import { esc, unesc, attrs, colNum, colName, parseRef } from "./xml.js";

const dec = (b) => b.toString("utf8");
const rgb = (c) => (c && /^[0-9A-Fa-f]{8}$/.test(c) ? "#" + c.slice(2) : undefined);
const ROW = /<row\b([^>]*?)(\/>|>([\s\S]*?)<\/row>)/g;
const CELL = /<c\b([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g;
const clean = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");

export class Workbook {
  constructor(buf) {
    this.files = unzip(buf);
    const wbx = this.text("xl/workbook.xml");
    if (wbx == null) throw new Error("This file is not an Excel workbook (.xlsx or .xlsm).");
    const rels = new Map();
    for (const m of (this.text("xl/_rels/workbook.xml.rels") || "").matchAll(/<Relationship\b([^>]*?)\/?>/g)) { const a = attrs(m[1]); if (a.Id) rels.set(a.Id, a); }
    this.sheets = [];
    for (const m of wbx.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
      const a = attrs(m[1]), rel = rels.get(a["r:id"]);
      if (!rel || !/worksheet/.test(rel.Type || "")) continue;
      this.sheets.push({ name: a.name, path: rel.Target.startsWith("/") ? rel.Target.slice(1) : "xl/" + rel.Target, state: a.state || "visible", index: this.sheets.length });
    }
    if (!this.sheets.length) throw new Error("This workbook has no sheets.");
  }
  text(p) { const b = this.files.get(p); return b ? dec(b) : null; }
  setText(p, s) { this.files.set(p, Buffer.from(s, "utf8")); }
  get isMacro() { return this.files.has("xl/vbaProject.bin"); }

  get sst() {
    if (!this._sst) {
      const x = this.text("xl/sharedStrings.xml") || "";
      this._sst = [...x.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) =>
        [...(m[1] || "").replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => unesc(t[1])).join(""));
    }
    return this._sst;
  }

  // one summary per cell format (xf): bold, size, colours, borders, alignment
  styleTable() {
    if (this._st) return this._st;
    const x = this.text("xl/styles.xml") || "";
    const section = (tag, child) => {
      const m = x.match(new RegExp(`<${tag}\\b[^>]*?>([\\s\\S]*?)</${tag}>`));
      return m ? [...m[1].matchAll(new RegExp(`<${child}\\b[^>]*?(?:/>|>[\\s\\S]*?</${child}>)`, "g"))].map((mm) => mm[0]) : [];
    };
    const fonts = section("fonts", "font").map((f) => ({
      b: /<b(\s|\/|>)/.test(f), i: /<i(\s|\/|>)/.test(f), sz: Number((/<sz\b[^>]*val="([\d.]+)"/.exec(f) || [])[1]) || 11, col: rgb((/<color\b[^>]*rgb="([0-9A-Fa-f]{8})"/.exec(f) || [])[1]),
    }));
    const fills = section("fills", "fill").map((f) => /patternType="solid"/.test(f) ? rgb((/<fgColor\b[^>]*rgb="([0-9A-Fa-f]{8})"/.exec(f) || [])[1]) : undefined);
    const side = (b, n) => { const m = new RegExp(`<${n}\\b([^>]*?)(?:/>|>)`).exec(b); return !!(m && /style="(?!none)[^"]+"/.test(m[1])); };
    const borders = section("borders", "border").map((b) => ({ bl: side(b, "left"), br: side(b, "right"), bt: side(b, "top"), bb: side(b, "bottom") }));
    const uniq = [], key = new Map();
    const xfs = section("cellXfs", "xf").map((xf) => {
      const a = attrs((/^<xf\b([^>]*?)\/?>/.exec(xf) || [])[1] || ""), al = attrs((/<alignment\b([^>]*?)\/?>/.exec(xf) || [])[1] || "");
      const f = fonts[Number(a.fontId)] || {}, o = { ...borders[Number(a.borderId)], b: f.b || undefined, i: f.i || undefined, sz: f.sz, col: f.col, bg: fills[Number(a.fillId)], ha: al.horizontal, va: al.vertical, wr: al.wrapText === "1" || undefined };
      for (const k of Object.keys(o)) if (o[k] === false || o[k] === undefined) delete o[k];
      const k = JSON.stringify(o);
      if (!key.has(k)) { key.set(k, uniq.length); uniq.push(o); }
      return key.get(k);
    });
    return (this._st = { xfs, uniq });
  }

  // Everything the mapping screen needs to draw one sheet as a grid.
  grid(i) {
    const sh = this.sheets[i], xml = this.text(sh.path) || "", st = this.styleTable();
    const defW = Number((/<sheetFormatPr[^>]*defaultColWidth="([\d.]+)"/.exec(xml) || [])[1]) || 8.43;
    const defH = Number((/<sheetFormatPr[^>]*defaultRowHeight="([\d.]+)"/.exec(xml) || [])[1]) || 15;
    const colW = new Map();
    for (const m of xml.matchAll(/<col\b([^>]*?)\/?>/g)) { const a = attrs(m[1]); for (let c = Number(a.min); c <= Math.min(Number(a.max), 300); c++) colW.set(c, a.hidden === "1" ? 0 : Number(a.width) || defW); }
    const merges = [...xml.matchAll(/<mergeCell\b[^>]*ref="([^"]+)"/g)].map((m) => m[1]);
    const rowH = new Map(), found = [];
    let maxR = 1, maxC = 1;
    const sd = /<sheetData\b[^>]*?>([\s\S]*?)<\/sheetData>/.exec(xml);
    for (const rm of (sd ? sd[1] : "").matchAll(ROW)) {
      const ra = attrs(rm[1]), r = Number(ra.r);
      rowH.set(r, ra.hidden === "1" ? 0 : Number(ra.ht) || defH);
      for (const cm of (rm[3] || "").matchAll(CELL)) {
        const a = attrs(cm[1]), p = parseRef(a.r || ""); if (!p) continue;
        const inner = cm[3] || "", v = (/<v>([\s\S]*?)<\/v>/.exec(inner) || [])[1];
        let text = "";
        if (a.t === "s") text = this.sst[Number(v)] ?? "";
        else if (a.t === "inlineStr") text = [...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => unesc(t[1])).join("");
        else if (v !== undefined) text = a.t === "b" ? (v === "1" ? "TRUE" : "FALSE") : unesc(v);
        const s = st.xfs[Number(a.s || 0)] ?? 0, style = st.uniq[s] || {};
        const boxed = style.bl || style.br || style.bt || style.bb || style.bg;
        if (text !== "" || boxed) found.push([p.r, p.c, s, text]);
        if (text !== "") { maxR = Math.max(maxR, p.r); maxC = Math.max(maxC, p.c); }
      }
    }
    for (const g of merges) { const b = parseRef(g.split(":").pop()); if (b) { maxR = Math.max(maxR, b.r); maxC = Math.max(maxC, b.c); } }
    maxR = Math.min(maxR, 600); maxC = Math.min(maxC, 80);
    const colPx = [], rowPx = [];
    for (let c = 1; c <= maxC; c++) { const w = colW.has(c) ? colW.get(c) : defW; colPx.push(w === 0 ? 0 : Math.round(w * 7 + 5)); }
    for (let r = 1; r <= maxR; r++) rowPx.push(Math.round((rowH.has(r) ? rowH.get(r) : defH) * 96 / 72));
    return { name: sh.name, index: i, rows: maxR, cols: maxC, colPx, rowPx, merges: merges.filter((g) => { const a = parseRef(g.split(":")[0]); return a && a.r <= maxR && a.c <= maxC; }),
      styles: st.uniq, cells: found.filter(([r, c]) => r <= maxR && c <= maxC) };
  }

  // assigns: [{ sheet: "sheet name", cell: "B3", value: "text", num?: 123 }]
  fill(assigns) {
    const by = new Map();
    for (const a of assigns) {
      const sh = this.sheets.find((s) => s.name === a.sheet); if (!sh) continue;
      if (!by.has(sh.path)) by.set(sh.path, new Map());
      by.get(sh.path).set(a.cell, a);
    }
    for (const [p, edits] of by) this.setText(p, editSheet(this.text(p), edits));
    return this;
  }

  // Excel with macros (.xlsm) becomes a normal workbook (.xlsx): the macro part and its references are removed.
  toXlsx() {
    if (!this.isMacro) return this;
    this.files.delete("xl/vbaProject.bin"); this.files.delete("xl/vbaProjectSignature.bin");
    let ct = this.text("[Content_Types].xml") || "";
    ct = ct.replace("application/vnd.ms-excel.sheet.macroEnabled.main+xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml")
      .replace(/<(Default|Override)\b[^>]*vbaProject[^>]*\/>/g, "");
    this.setText("[Content_Types].xml", ct);
    const rp = "xl/_rels/workbook.xml.rels";
    if (this.files.has(rp)) this.setText(rp, this.text(rp).replace(/<Relationship\b[^>]*vbaProject[^>]*\/>/g, ""));
    return this;
  }

  setScale(n) { // print scale in percent, for every sheet that has page setup
    for (const sh of this.sheets) {
      let x = this.text(sh.path) || "";
      if (!/<pageSetup\b/.test(x)) continue;
      x = x.replace(/<pageSetup\b([^>]*?)\/>/, (m, a) => `<pageSetup ${a.replace(/\s*(scale|fitToWidth|fitToHeight)="[^"]*"/g, "").trim()} scale="${n}"/>`)
        .replace(/<pageSetUpPr\b([^>]*?)\/>/, (m, a) => `<pageSetUpPr${a.replace(/\s*fitToPage="[^"]*"/, "")}/>`);
      this.setText(sh.path, x);
    }
    return this;
  }

  // keep only the named sheets visible (so a PDF or a workbook contains only those forms)
  hideExcept(names) {
    const keep = new Set(names);
    if (!this.sheets.some((s) => keep.has(s.name))) return this;
    let wbx = this.text("xl/workbook.xml");
    wbx = wbx.replace(/<sheet\b[^>]*?\/>/g, (tag) => {
      const name = attrs(tag).name;
      if (keep.has(name)) return tag;
      return tag.replace(/\sstate="[^"]*"/, "").replace("<sheet", '<sheet state="hidden"');
    });
    const first = this.sheets.findIndex((s) => keep.has(s.name));
    wbx = wbx.replace(/<workbookView\b([^>]*?)\/>/, (m, a) => `<workbookView${a.replace(/\s*(activeTab|firstSheet)="[^"]*"/g, "")} activeTab="${first}" firstSheet="${first}"/>`);
    this.setText("xl/workbook.xml", wbx);
    this.sheets.forEach((s, i) => {
      let x = this.text(s.path).replace(/\stabSelected="[^"]*"/, "");
      if (i === first) x = x.replace(/<sheetView\b/, '<sheetView tabSelected="1"');
      this.setText(s.path, x);
    });
    return this;
  }

  toBuffer() { return zip(this.files); }
}

// Writes the given cells into one sheet's XML. A cell inside a merged area goes to the top-left cell of that area.
function editSheet(xml, edits) {
  const merges = [...xml.matchAll(/<mergeCell\b[^>]*ref="([A-Z]+\d+)(?::([A-Z]+\d+))?"/g)].map((m) => ({ a: parseRef(m[1]), b: parseRef(m[2] || m[1]) }));
  const anchored = new Map();
  for (const [ref, e] of edits) {
    const p = parseRef(ref); if (!p) continue;
    const g = merges.find((g) => g.a && g.b && p.c >= g.a.c && p.c <= g.b.c && p.r >= g.a.r && p.r <= g.b.r);
    anchored.set(g ? colName(g.a.c) + g.a.r : ref, e);
  }
  const byRow = new Map();
  for (const [ref, e] of anchored) { const p = parseRef(ref); if (!byRow.has(p.r)) byRow.set(p.r, []); byRow.get(p.r).push({ c: p.c, ref, e }); }
  const sd = /<sheetData\b[^>]*?(?:\/>|>([\s\S]*?)<\/sheetData>)/.exec(xml);
  if (!sd) return xml;
  const rows = [];
  for (const m of (sd[1] || "").matchAll(ROW)) rows.push({ r: Number(attrs(m[1]).r), attrs: m[1], inner: m[3] ?? "", raw: m[0], edit: false });
  for (const [r, list] of byRow) {
    let row = rows.find((x) => x.r === r);
    if (!row) { row = { r, attrs: ` r="${r}"`, inner: "", edit: true }; rows.push(row); }
    const cells = [...row.inner.matchAll(CELL)].map((m) => ({ c: colNum((/^[A-Z]+/.exec(attrs(m[1]).r || "") || ["A"])[0]), a: attrs(m[1]), raw: m[0] }));
    for (const { c, ref, e } of list) {
      const old = cells.find((x) => x.c === c), s = old ? old.a.s : undefined, sa = s != null ? ` s="${s}"` : "";
      const t = clean(e.value ?? "");
      const xmlc = e.num != null && t !== "" && Number.isFinite(e.num) ? `<c r="${ref}"${sa}><v>${e.num}</v></c>`
        : t === "" ? `<c r="${ref}"${sa}/>` : `<c r="${ref}"${sa} t="inlineStr"><is><t xml:space="preserve">${esc(t)}</t></is></c>`;
      if (old) old.raw = xmlc; else cells.push({ c, a: {}, raw: xmlc });
    }
    cells.sort((x, y) => x.c - y.c);
    row.inner = cells.map((x) => x.raw).join(""); row.edit = true;
  }
  rows.sort((x, y) => x.r - y.r);
  const body = rows.map((r) => (r.edit ? `<row${r.attrs}>${r.inner}</row>` : r.raw)).join("");
  return xml.slice(0, sd.index) + `<sheetData>${body}</sheetData>` + xml.slice(sd.index + sd[0].length);
}
