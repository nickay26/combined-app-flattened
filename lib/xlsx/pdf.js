// Excel to PDF with LibreOffice (must be installed on the server: see README). One conversion at a time.
import { execFile } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import os from "node:os";
import path from "node:path";

let chain = Promise.resolve();
export const xlsxToPdf = (buf, env = process.env) => {
  const job = chain.then(() => run(buf, env));
  chain = job.catch(() => {});
  return job;
};

async function run(buf, env) {
  const work = await mkdtemp(path.join(os.tmpdir(), "metro-pdf-"));
  const profile = pathToFileURL(path.join(os.tmpdir(), "metro-lo-profile")).href;
  try {
    const input = path.join(work, "form.xlsx");
    await writeFile(input, buf);
    await new Promise((resolve, reject) => execFile(env.SOFFICE_BIN || "soffice",
      ["--headless", "--norestore", "--nologo", `-env:UserInstallation=${profile}`, "--convert-to", "pdf", "--outdir", work, input],
      { timeout: Number(env.PDF_TIMEOUT_MS) || 90000, env: { ...process.env, HOME: work } }, (err) => (err ? reject(err) : resolve())));
    return await readFile(path.join(work, "form.pdf"));
  } catch (e) {
    if (e.code === "ENOENT") throw Object.assign(new Error("pdf_not_available"), { status: 501 });
    throw Object.assign(new Error("pdf_failed"), { status: 502 });
  } finally { await rm(work, { recursive: true, force: true }); }
}
