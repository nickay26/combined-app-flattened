// SQLite store (Node's built-in node:sqlite: nothing to install). The default.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, unlinkSync, existsSync } from "node:fs";
import path from "node:path";

export async function openSqlite(env) {
  const dir = env.DATA_DIR || path.resolve("data");
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, "metro.db"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL, updated_by TEXT);
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL, updated_by TEXT);
  `);
  const q = {
    list: db.prepare("SELECT id, data, version, updated_at, updated_by FROM students ORDER BY id"),
    get: db.prepare("SELECT data, version FROM students WHERE id = ?"),
    put: db.prepare(`INSERT INTO students (id, data, version, updated_at, updated_by) VALUES (?, ?, 1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1,
      updated_at = excluded.updated_at, updated_by = excluded.updated_by RETURNING version`),
    set: db.prepare("UPDATE students SET data = ?, version = ?, updated_at = ?, updated_by = ? WHERE id = ?"),
    del: db.prepare("DELETE FROM students WHERE id = ?"),
    getSet: db.prepare("SELECT value FROM settings WHERE key = ?"),
    putSet: db.prepare(`INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`),
  };
  return {
    kind: "sqlite",
    where: path.join(dir, "metro.db"),
    list: async () => q.list.all(),
    put: async (id, data, at, by) => q.put.get(id, data, at, by).version,
    // read, change with fn(doc) and write back in one step (no other request can run in between)
    update: async (id, fn, at, by) => {
      const row = q.get.get(id);
      if (!row) return null;
      const data = JSON.stringify(fn(JSON.parse(row.data)));
      const version = row.version + 1;
      q.set.run(data, version, at, by, id);
      return { data, version };
    },
    remove: async (id) => { q.del.run(id); },
    getSetting: async (key) => q.getSet.get(key)?.value ?? null,
    putSetting: async (key, value, at, by) => { q.putSet.run(key, value, at, by); },
    ping: async () => { db.prepare("SELECT 1").get(); },
    // one consistent copy per day; the newest `keep` are kept
    backup: async (keep = 14) => {
      const bdir = path.join(dir, "backups");
      mkdirSync(bdir, { recursive: true });
      const file = path.join(bdir, `metro-${new Date().toISOString().slice(0, 10)}.db`);
      if (!existsSync(file)) db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
      for (const f of readdirSync(bdir).filter((f) => /^metro-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -keep)) unlinkSync(path.join(bdir, f));
      return file;
    },
    wipeForTests: async () => { db.exec("DELETE FROM students; DELETE FROM settings;"); },
    close: async () => db.close(),
  };
}
