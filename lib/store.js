// Chooses the database: SQLite (default, nothing to install) or MySQL/MariaDB.
// MySQL is used when DB_TYPE=mysql, or when MYSQL_URL / MYSQL_HOST is set.
import { openSqlite } from "./store-sqlite.js";
import { openMysql } from "./store-mysql.js";

export const wantsMysql = (env) => (env.DB_TYPE || "").toLowerCase() === "mysql" || (!env.DB_TYPE && Boolean(env.MYSQL_URL || env.MYSQL_HOST));

export async function openStore(env, opts = {}) {
  return wantsMysql(env) ? openMysql(env, opts.mysqlModule) : openSqlite(env);
}

// Copies every student and the custom papers from one store to another (used by scripts/migrate.js).
export async function copyAll(src, dst) {
  const rows = await src.list();
  for (const r of rows) await dst.put(r.id, r.data, Number(r.updated_at) || Date.now(), r.updated_by);
  const t = await src.getSetting("templates");
  if (t) await dst.putSetting("templates", t, Date.now(), "migration");
  return rows.length;
}
