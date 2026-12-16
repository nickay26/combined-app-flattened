// Combined entry point: one Node process, one port, serving both
//   - Metro System   -> everything at "/"   (unchanged: owns /api/*, SSE, its own static files)
//   - School Forms   -> everything at "/school/*" (Express app, its own /school/api/* routes)
//
// NOTE: this file was reconstructed — it wasn't in the zip you sent (only
// server.js and package.json were missing; everything else matched the
// Dockerfile's expectations exactly). It follows the same wiring the
// Dockerfile already describes (COPY server.js metro-app.js school-routes.js).
import "dotenv/config";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import schoolRoutes from "./school-routes.js";
import { createApp as createMetroApp } from "./metro-app.js";
import { makeSchoolGate } from "./lib/school-auth.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4000;

const schoolGate = makeSchoolGate(process.env);
const school = express();
school.use(schoolGate.middleware); // shared-password gate; a no-op when STUDENT_PASSWORD is unset
school.use(express.static(path.join(ROOT, "pages")));
school.use("/api", schoolRoutes);

async function main() {
  const metro = await createMetroApp(process.env);

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/school") {
      res.writeHead(302, { Location: "/school/" });
      return res.end();
    }
    if (url.pathname.startsWith("/school/")) {
      req.url = url.pathname.slice("/school".length) + url.search; // strip prefix for the sub-app
      return school(req, res);
    }
    return metro.requestListener(req, res);
  });

  const backup = () =>
    metro.backup().then((f) => f && console.log("Backup:", f)).catch((e) => console.error("backup failed:", e.message));
  await backup();
  setInterval(backup, 6 * 3600e3).unref();

  server.listen(PORT, "0.0.0.0", () => {
    console.log("====================================");
    console.log(`Combined app running at http://localhost:${PORT}`);
    console.log(`  Metro System  -> http://localhost:${PORT}/`);
    console.log(`  School Forms  -> http://localhost:${PORT}/school/`);
    console.log(`  Metro DB: ${metro.store.kind} (${metro.store.where})`);
    console.log(`  School Forms sign-in: ${schoolGate.on ? "ON (shared password required)" : "OFF (open access). Set STUDENT_PASSWORD to turn it on."}`);
    console.log("====================================");
  });

  const stop = () => metro.close().then(() => process.exit(0));
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

main().catch((e) => {
  console.error("Could not start combined server:", e);
  process.exit(1);
});
