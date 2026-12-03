// DoDAAC lookup for the app. The queries are in dodaacQueries.js (shared with the Worker in
// worker/); this file adds loading the local database, public/data/DODAACs.sqlite, which the
// browser downloads once and queries with sql.js (SQLite compiled to WebAssembly).

import { assetUrl } from "./hazard";

export * from "./dodaacQueries";

export const DB_PATH = "data/DODAACs.sqlite";

// ---------- loading ----------

let dbPromise;

/**
 * Download the database and open it. Memoised, so the 4 MB file is fetched once
 * per visit and only when a lookup is first used. `initSqlJs` and `fetchImpl` can
 * be injected for tests.
 */
export function loadDodaacDb({ initSqlJs, fetchImpl = fetch } = {}) {
  if (!dbPromise) {
    dbPromise = (async () => {
      const init = initSqlJs || (await import("./sqljs")).default;
      const [SQL, buf] = await Promise.all([
        init(),
        fetchImpl(assetUrl(DB_PATH)).then((r) => {
          if (!r.ok) throw new Error(`Couldn't download the DoDAAC database (HTTP ${r.status}).`);
          return r.arrayBuffer();
        }),
      ]);
      return new SQL.Database(new Uint8Array(buf));
    })();
    dbPromise.catch(() => {
      dbPromise = undefined; // allow a retry
    });
  }
  return dbPromise;
}
