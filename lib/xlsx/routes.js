// /api/xl/*  Excel templates: upload, map cells to student data, download filled .xlsx and .pdf.
import { Workbook } from "./workbook.js";
import { catalog, computeAssignments, validateMappings, goodSource, FORMATS } from "./sources.js";
import { xlsxToPdf } from "./pdf.js";

const ID = /^x[a-z0-9]{6,30}$/;
const isObj = (o) => o && typeof o === "object" && !Array.isArray(o);
const fail = (status, error) => Object.assign(new Error(error), { status });

export function makeXl({ store, env, json, readJson, readRaw, callAI, broadcast }) {
  let lock = Promise.resolve();
  const serial = (fn) => { const r = lock.then(fn); lock = r.catch(() => {}); return r; };

  const index = async () => JSON.parse((await store.getSetting("xl:index")) || "[]");
  const getMeta = async (id) => { if (!ID.test(id)) throw fail(400, "bad_id"); const v = await store.getSetting(`xl:m:${id}`); if (!v) throw fail(404, "not_found"); return JSON.parse(v); };
  const putMeta = (meta, by) => store.putSetting(`xl:m:${meta.id}`, JSON.stringify(meta), Date.now(), by);
  const getFile = async (id) => { const v = await store.getSetting(`xl:f:${id}`); if (!v) throw fail(404, "not_found"); return Buffer.from(v, "base64"); };
  const brief = (m) => ({ id: m.id, name: m.name, filename: m.filename, sheets: m.sheets, mapped: m.mappings.length, pdfScale: m.pdfScale || 0, macro: !!m.macro, updatedAt: m.updatedAt, updatedBy: m.updatedBy });
  const safeName = (s) => String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim().slice(0, 60) || "form";
  const download = (res, buf, type, base, ext) => {
    const name = `${base}.${ext}`;
    res.writeHead(200, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff",
      "content-disposition": `attachment; filename="form.${ext}"; filename*=UTF-8''${encodeURIComponent(name)}` });
    res.end(buf);
  };

  return async function xl(req, res, url, parts, sess) {
    const m = req.method, [p0, id, p2] = parts;
    if (p0 === "catalog" && m === "GET") return json(res, 200, catalog());
    if (p0 !== "templates") return json(res, 404, { error: "not_found" });

    if (!id && m === "GET") {
      const ids = await index(), list = [];
      for (const i of ids) { try { list.push(brief(await getMeta(i))); } catch {} }
      return json(res, 200, { list });
    }
    if (!id && m === "PUT") { // raw .xlsx / .xlsm bytes in the body
      const buf = await readRaw(req, 12_000_000);
      let wb; try { wb = new Workbook(buf); } catch (e) { throw fail(400, "not_excel"); }
      const filename = safeName(url.searchParams.get("filename") || "template.xlsx");
      const name = safeName(url.searchParams.get("name") || filename.replace(/\.[^.]+$/, ""));
      const meta = { id: `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, filename, sheets: wb.sheets.map((s) => s.name), macro: wb.isMacro,
        mappings: [], pdfScale: 0, createdAt: Date.now(), updatedAt: Date.now(), updatedBy: sess.name, size: buf.length };
      await serial(async () => {
        await store.putSetting(`xl:f:${meta.id}`, buf.toString("base64"), Date.now(), sess.name);
        await putMeta(meta, sess.name);
        await store.putSetting("xl:index", JSON.stringify([...(await index()), meta.id]), Date.now(), sess.name);
      });
      broadcast("xltemplates", { by: sess.name });
      return json(res, 200, meta);
    }
    if (!id) return json(res, 405, { error: "method_not_allowed" });

    const meta = await getMeta(id);
    if (!p2) {
      if (m === "GET") return json(res, 200, meta);
      if (m === "PUT") { // name, mappings and print scale
        const b = await readJson(req, 2_000_000);
        if (!isObj(b)) throw fail(400, "bad_request");
        const next = { ...meta, updatedAt: Date.now(), updatedBy: sess.name };
        if (typeof b.name === "string") next.name = safeName(b.name);
        if (b.mappings !== undefined) next.mappings = validateMappings(b.mappings, meta.sheets);
        if (b.pdfScale !== undefined) { const n = Math.round(Number(b.pdfScale)); next.pdfScale = n >= 40 && n <= 100 ? n : 0; }
        await serial(() => putMeta(next, sess.name));
        broadcast("xltemplates", { by: sess.name });
        return json(res, 200, next);
      }
      if (m === "DELETE") {
        if (env.STAFF_PASSWORD && sess.role !== "admin") throw fail(403, "admin_only");
        await serial(async () => {
          await store.putSetting("xl:index", JSON.stringify((await index()).filter((i) => i !== id)), Date.now(), sess.name);
          await store.putSetting(`xl:f:${id}`, "", Date.now(), sess.name); // frees the stored file
          await store.putSetting(`xl:m:${id}`, "", Date.now(), sess.name);
        });
        broadcast("xltemplates", { by: sess.name });
        return json(res, 200, { ok: true });
      }
      throw fail(405, "method_not_allowed");
    }
    if (p2 === "file" && m === "GET") return download(res, await getFile(id), "application/octet-stream", safeName(meta.filename.replace(/\.[^.]+$/, "")), meta.filename.split(".").pop() || "xlsx");
    if (p2 === "file" && m === "PUT") { // replace the workbook, keep the mappings that still fit
      const buf = await readRaw(req, 12_000_000);
      let wb; try { wb = new Workbook(buf); } catch { throw fail(400, "not_excel"); }
      const sheets = wb.sheets.map((s) => s.name);
      const next = { ...meta, sheets, macro: wb.isMacro, mappings: validateMappings(meta.mappings, sheets), size: buf.length, updatedAt: Date.now(), updatedBy: sess.name };
      await serial(async () => { await store.putSetting(`xl:f:${id}`, buf.toString("base64"), Date.now(), sess.name); await putMeta(next, sess.name); });
      broadcast("xltemplates", { by: sess.name });
      return json(res, 200, next);
    }
    if (p2 === "grid" && m === "GET") {
      const wb = new Workbook(await getFile(id)), i = Number(url.searchParams.get("sheet") || 0);
      if (!wb.sheets[i]) throw fail(404, "no_sheet");
      return json(res, 200, wb.grid(i));
    }
    if (p2 === "preview" && m === "POST") {
      const b = await readJson(req); if (!isObj(b) || !isObj(b.data)) throw fail(400, "bad_request");
      const values = {};
      const maps = Array.isArray(b.mappings) ? validateMappings(b.mappings, meta.sheets) : meta.mappings;
      for (const a of computeAssignments(maps, b.data)) values[`${a.sheet}!${a.cell}`] = a.value;
      return json(res, 200, { values });
    }
    if (p2 === "generate" && m === "POST") {
      const format = url.searchParams.get("format") === "pdf" ? "pdf" : "xlsx";
      const b = await readJson(req); if (!isObj(b) || !isObj(b.data)) throw fail(400, "bad_request");
      const wb = new Workbook(await getFile(id));
      wb.fill(computeAssignments(meta.mappings, b.data)).toXlsx();
      const only = Array.isArray(b.sheets) ? b.sheets.filter((s) => typeof s === "string") : [];
      if (only.length && only.length < wb.sheets.length) wb.hideExcept(only);
      if (meta.pdfScale) wb.setScale(meta.pdfScale);
      const xlsx = wb.toBuffer(), base = `${safeName(b.data.basic && b.data.basic.name) || "student"}_${safeName(meta.name)}`;
      if (format === "xlsx") return download(res, xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", base, "xlsx");
      return download(res, await xlsxToPdf(xlsx, env), "application/pdf", base, "pdf");
    }
    if (p2 === "suggest" && m === "POST") {
      const sb = await readJson(req, 400_000);
      const wb = new Workbook(await getFile(id)), cat = catalog();
      // the page sends its own form fields (key, label, allowed values); without them the built-in field list is used
      const fields = sb && Array.isArray(sb.fields) ? sb.fields.slice(0, 700).filter((f) => f && goodSource(f.key)).map((f) => ({ key: f.key, label: String(f.label || "").slice(0, 90), options: Array.isArray(f.options) ? f.options.slice(0, 12).map((o) => String(o).slice(0, 40)) : [] })) : null;
      const keys = fields ? fields.map((f) => `${f.key} = ${f.label}${f.options.length ? ` [values: ${f.options.join(" / ")}]` : ""}`)
        : cat.groups.flatMap((g) => g.items.map((it) => `${it.key} = ${it.label} [${it.kind}]`));
      const allowed = fields ? new Set([...fields.map((f) => f.key), "today"]) : null;
      const sheetText = wb.sheets.map((s, i) => {
        const g = wb.grid(i), col = (n) => { let t = ""; for (; n > 0; n = Math.floor((n - 1) / 26)) t = String.fromCharCode(65 + ((n - 1) % 26)) + t; return t; };
        const lines = g.cells.filter((c) => c[3] !== "").map((c) => `${col(c[1])}${c[0]}: ${String(c[3]).replace(/\s+/g, " ").slice(0, 120)}`);
        return `## Sheet "${s.name}"\n${lines.join("\n")}\nmerged ranges: ${g.merges.join(" ")}`;
      }).join("\n\n").slice(0, 60000);
      const prompt = `You map the cells of an Excel form to data fields of an applicant database. For each sheet you get the cells that contain text (address: text) and the merged ranges. Fill-in cells are usually EMPTY cells (or merged areas, named by their top-left cell) to the RIGHT of or BELOW a printed label, or cells holding a sample value that must be replaced.
Reply with ONLY a JSON array, no markdown: [{"sheet":"exact sheet name","cell":"D16","type":"value","source":"basic.name","format":"raw"}]
Types:
- "value": writes the field's text. Optional "format" from: ${FORMATS.map((f) => f.id).join(", ")}.
- "mark": puts a mark in a check-box cell when the field equals a value: {"type":"mark","source":"basic.sex","op":"eq","equals":"男","mark":"✓"}. op is eq, ne, in (comma-separated list in "equals"), nonempty or empty. The mark goes in the small box cell next to the option label (男, 女, 有, 無, 卒業 ...), not in the label cell.
${fields ? "For check boxes use the values listed in brackets for that field (for example equals Male). A date split into separate 年 / 月 / 日 cells maps each cell to the matching Year / Month / Day field with format raw. To combine several fields in one cell use type text with placeholders such as {basic.birthYear}年{basic.birthMonth}月{basic.birthDay}日." : `Stored values: basic.sex 男/女; basic.married, basic.crim, basic.depo, basic.entry, basic.mil 有/無; last.status 卒業/在学中/休学中/中退; last.type 大学院（博士）/大学院（修士）/大学/短期大学/専門学校/高等学校/中学校/その他; last.plan 帰国/大学/専門学校/大学院/その他 (the option "日本での進学" means last.plan is one of 大学,専門学校,大学院: use op "in").`}
Rules: if a date is split into separate 年 / 月 / 日 cells make one mapping per cell with formats y, m, d. For numbered blocks (①②③④) use the matching list index (edu.0..., edu.1..., fam.0...). Never map label cells. Skip anything you are not sure about. At most 400 mappings.
Field keys:
${keys.join("\n")}

${sheetText}`;
      const out = await callAI(prompt, [], env);
      if (out.error) throw fail(out.status || 502, out.error);
      const a = out.text.indexOf("["), z = out.text.lastIndexOf("]");
      let list = []; try { list = JSON.parse(out.text.slice(a, z + 1)); } catch { throw fail(502, "ai_bad_answer"); }
      let ok = validateMappings(list, meta.sheets);
      if (allowed) ok = ok.filter((m) => m.type === "text" || allowed.has(m.source));
      return json(res, 200, { suggestions: ok, provider: out.provider });
    }
    throw fail(404, "not_found");
  };
}
