// The full 49 CFR database (public/data/49CFR.sqlite, built by scripts/cfr/build_cfr.py), for
// library searches. Section pages don't need it: they read one small JSON file each
// (public/data/cfr/sections/<number>.json). The database is downloaded the first time a
// search runs and reused, through the same sql.js runtime as the DoDAAC lookup.

import initSqlJs from "./sqljs";
import { assetUrl } from "./hazard";
import { sectionFile } from "./cfrRefs";

export const CFR_DB_PATH = "data/49CFR.sqlite";

let ready;
export function loadCfrDb() {
  if (!ready) {
    const custom = typeof window !== "undefined" && window.__CFR_DB_LOADER__;
    ready = (custom ? custom() : Promise.all([initSqlJs(), fetch(assetUrl(CFR_DB_PATH))]).then(async ([SQL, res]) => {
      if (!res.ok) throw new Error(`Couldn't download the 49 CFR database (${res.status}).`);
      return new SQL.Database(new Uint8Array(await res.arrayBuffer()));
    })).catch((e) => {
      ready = undefined;
      throw e;
    });
  }
  return ready;
}

const all = (db, sql, params = []) => {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
};

const words = (q) =>
  (String(q).match(/[\p{L}\p{N}]+/gu) || [])
    .slice(0, 8)
    .map((t) => `${t}*`)
    .join(" ");

/** Full-text search of the regulatory text, paragraph by paragraph. */
export function searchCfr(db, q, { limit = 25, offset = 0, part = "" } = {}) {
  const match = words(q);
  if (!match) return { total: 0, rows: [] };
  const partFilter = part ? " and p.section like ?" : "";
  const params = part ? [match, `${part}.%`] : [match];
  try {
    const total = all(db, `select count(*) as n from paragraphs_fts f join paragraphs p on p.id = f.rowid where paragraphs_fts match ?${partFilter}`, params)[0].n;
    const rows = all(
      db,
      `select p.section, p.path, s.title, snippet(paragraphs_fts, '[[', ']]', '…', 2, 28) as snippet
         from paragraphs_fts f join paragraphs p on p.id = f.rowid join sections s on s.number = p.section
        where paragraphs_fts match ?${partFilter}
        order by s.id, p.seq limit ? offset ?`,
      [...params, limit, offset]
    );
    return { total, rows };
  } catch {
    return { total: 0, rows: [] };
  }
}

/** One section's page data (small JSON file). */
export async function fetchSection(number) {
  const res = await fetch(assetUrl(`data/cfr/sections/${sectionFile(number)}.json`));
  if (!res.ok) return null;
  return res.json();
}

export async function fetchJson(path) {
  const res = await fetch(assetUrl(path));
  if (!res.ok) throw new Error(`Couldn't load ${path} (${res.status}).`);
  return res.json();
}
