// The full 49 CFR database (public/data/49CFR.sqlite, built by scripts/cfr/build_cfr.py), for
// library searches. Section pages don't need it: they read one small JSON file each
// (public/data/cfr/sections/<number>.json). The database is downloaded the first time a
// search runs and reused, through the same sql.js runtime as the DoDAAC lookup.

import initSqlJs from "./sqljs";
import { compileQuery, ftsGroups, snippetFor } from "./wildcard";
import { CFR_SCOPES, cfrFields } from "./searchScopes";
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

/**
 * Wildcard search (utils/wildcard.js): full-text search narrows each OR group to the rows that
 * have the start of its words, then every candidate is checked against the whole query.
 */
function searchCfrWildcard(db, m, { limit, offset, part }) {
  const partFilter = part ? " and p.section like ?" : "";
  const partParams = part ? [`${part}.%`] : [];
  const cols = "p.id, p.section, p.path, p.text, s.title, s.id as sid, p.seq";
  const found = new Map();
  for (const fts of ftsGroups(m)) {
    const rows = fts
      ? all(db, `select ${cols} from paragraphs_fts f join paragraphs p on p.id = f.rowid join sections s on s.number = p.section where paragraphs_fts match ?${partFilter}`, [fts, ...partParams])
      : all(db, `select ${cols} from paragraphs p join sections s on s.number = p.section where 1${partFilter}`, partParams);
    rows.forEach((r) => {
      if (!found.has(r.id) && m.test(cfrFields(r))) found.set(r.id, r);
    });
  }
  const hits = [...found.values()].sort((a, b) => a.sid - b.sid || a.seq - b.seq);
  return {
    total: hits.length,
    rows: hits.slice(offset, offset + limit).map((r) => ({ section: r.section, path: r.path, title: r.title, snippet: snippetFor(r.text, m) })),
  };
}

/**
 * Full-text search of the regulatory text, paragraph by paragraph. Wildcards: see utils/wildcard.js;
 * fields (section:, part:, title:, text:): utils/searchScopes.js.
 */
export function searchCfr(db, q, { limit = 25, offset = 0, part = "" } = {}) {
  const m = compileQuery(q, CFR_SCOPES);
  if (m && !m.plain) {
    try {
      return searchCfrWildcard(db, m, { limit, offset, part });
    } catch {
      return { total: 0, rows: [] };
    }
  }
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
