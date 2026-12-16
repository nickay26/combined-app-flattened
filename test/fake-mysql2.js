// A small in-memory stand-in for the "mysql2/promise" package. It lets the tests exercise lib/store-mysql.js
// (transactions, row locks, rollback, number handling) without a MySQL server. It understands exactly the
// statements the store sends and throws on anything else, so a changed query cannot slip through unnoticed.
// It does NOT prove MySQL accepts the SQL: for that run the suite against a real server (see README: TEST_MYSQL_URL).
export function makeFakeMysql() {
  const students = new Map(), settings = new Map(), mutexes = new Map();
  const log = { pools: [], sql: [] };
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  const tick = () => new Promise((r) => setImmediate(r));
  const mutex = (id) => {
    if (!mutexes.has(id)) mutexes.set(id, { tail: Promise.resolve() });
    return mutexes.get(id);
  };
  async function acquire(id) {
    const m = mutex(id); let release;
    const next = new Promise((r) => { release = r; });
    const prev = m.tail; m.tail = prev.then(() => next);
    await prev; return release;
  }
  const out = (r) => ({ id: r.id, data: r.data, version: r.version, updated_at: String(r.updated_at), updated_by: r.updated_by });

  function connection(inTx) {
    const state = { tx: false, releases: new Map(), undo: [] };
    const lockRow = async (id) => { if (state.tx && !state.releases.has(id)) state.releases.set(id, await acquire(id)); };
    const write = (map, key, val) => { if (state.tx) state.undo.push([map, key, map.has(key) ? { ...map.get(key) } : undefined]); val === undefined ? map.delete(key) : map.set(key, val); };
    const done = () => { for (const r of state.releases.values()) r(); state.releases.clear(); state.undo = []; state.tx = false; };
    return {
      async query(sql, p = []) {
        await tick(); const n = norm(sql); log.sql.push(n);
        if (n.startsWith("CREATE TABLE IF NOT EXISTS")) return [{}, []];
        if (n === "SELECT 1") return [[{ 1: 1 }], []];
        if (n === "SELECT id, data, version, updated_at, updated_by FROM students ORDER BY id")
          return [[...students.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).map(out), []];
        if (n === "SELECT data, version FROM students WHERE id = ? FOR UPDATE") {
          await lockRow(p[0]); const r = students.get(p[0]); return [r ? [{ data: r.data, version: r.version }] : [], []];
        }
        if (n === "SELECT version FROM students WHERE id = ?") { const r = students.get(p[0]); return [r ? [{ version: r.version }] : [], []]; }
        if (n.startsWith("INSERT INTO students (id, data, version, updated_at, updated_by) VALUES (?, ?, 1, ?, ?) ON DUPLICATE KEY UPDATE")) {
          const [id, data, at, by] = p; await lockRow(id); const old = students.get(id);
          write(students, id, { id, data, version: old ? old.version + 1 : 1, updated_at: at, updated_by: by }); return [{ affectedRows: 1 }, []];
        }
        if (n === "UPDATE students SET data = ?, version = ?, updated_at = ?, updated_by = ? WHERE id = ?") {
          const [data, version, at, by, id] = p; if (!students.has(id)) return [{ affectedRows: 0 }, []];
          write(students, id, { id, data, version, updated_at: at, updated_by: by }); return [{ affectedRows: 1 }, []];
        }
        if (n === "DELETE FROM students WHERE id = ?") { write(students, p[0], undefined); return [{}, []]; }
        if (n === "DELETE FROM students") { students.clear(); return [{}, []]; }
        if (n === "DELETE FROM settings") { settings.clear(); return [{}, []]; }
        if (n === "SELECT value FROM settings WHERE `key` = ?") { const r = settings.get(p[0]); return [r ? [{ value: r.value }] : [], []]; }
        if (n.startsWith("INSERT INTO settings (`key`, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE")) {
          settings.set(p[0], { value: p[1], updated_at: p[2], updated_by: p[3] }); return [{}, []];
        }
        throw new Error("fake mysql: unsupported SQL: " + n);
      },
      async beginTransaction() { state.tx = true; },
      async commit() { done(); },
      async rollback() { for (const [map, key, prev] of state.undo.reverse()) prev === undefined ? map.delete(key) : map.set(key, prev); done(); },
      release() { if (state.tx) throw new Error("fake mysql: connection released inside a transaction"); },
    };
  }
  const pool = {
    ...connection(false),
    getConnection: async () => connection(true),
    end: async () => {},
  };
  const module = { createPool: (cfg) => { log.pools.push(cfg); return pool; } };
  return { module, log, students, settings };
}
