import initSqlJs, { type Database } from 'sql.js';

let activeDb: Database | null = null;
let sqlPromise: ReturnType<typeof initSqlJs> | null = null;

function getSql() {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: (file) => `/sqlite/${file}`,
    });
  }
  return sqlPromise;
}

type WorkerRequest =
  | { id: number; type: 'open'; buffer: ArrayBuffer }
  | { id: number; type: 'exec'; sql: string }
  | { id: number; type: 'query'; sql: string; params?: Array<string | number | null> }
  | { id: number; type: 'close' };

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'close') {
      if (activeDb) {
        activeDb.close();
        activeDb = null;
      }
      self.postMessage({ id: msg.id, ok: true, data: null });
      return;
    }

    if (msg.type === 'open') {
      if (activeDb) {
        activeDb.close();
        activeDb = null;
      }
      const SQL = await getSql();
      const db = new SQL.Database(new Uint8Array(msg.buffer));
      // Tune in-memory SQLite page cache and read-only execution for maximum query speed
      try {
        db.run('PRAGMA temp_store = MEMORY; PRAGMA cache_size = -32000; PRAGMA synchronous = OFF; PRAGMA query_only = ON;');
      } catch {
        // Ignore pragma errors on restricted builds
      }
      activeDb = db;
      self.postMessage({ id: msg.id, ok: true, data: true });
      return;
    }

    if (!activeDb) {
      throw new Error('No local SQLite database is currently open in worker.');
    }

    if (msg.type === 'exec') {
      const result = activeDb.exec(msg.sql);
      self.postMessage({ id: msg.id, ok: true, data: result });
      return;
    }

    if (msg.type === 'query') {
      const stmt = activeDb.prepare(msg.sql);
      if (msg.params && msg.params.length > 0) {
        stmt.bind(msg.params);
      }
      const rows: Array<Record<string, unknown>> = [];
      try {
        while (stmt.step()) {
          rows.push(stmt.getAsObject() as Record<string, unknown>);
        }
      } finally {
        stmt.free();
      }
      self.postMessage({ id: msg.id, ok: true, data: rows });
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
