// Copies the SQLite database (DATA_DIR/metro.db) into MySQL. Run once:
//   MYSQL_URL=mysql://user:pass@host:3306/metro node scripts/migrate.js
import { openStore, copyAll } from "../lib/store.js";

const env = process.env;
if (!(env.MYSQL_URL || env.MYSQL_HOST)) { console.error("Set MYSQL_URL (or MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE) first."); process.exit(1); }
const src = await openStore({ ...env, DB_TYPE: "sqlite" });
const dst = await openStore({ ...env, DB_TYPE: "mysql" });
const n = await copyAll(src, dst);
console.log(`Copied ${n} student record(s) from ${src.where} to MySQL (${dst.where}).`);
await src.close(); await dst.close();
