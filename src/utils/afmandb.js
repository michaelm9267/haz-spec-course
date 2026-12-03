// AFMAN 24-604 library data. Pages read one small JSON file per chapter/attachment
// (public/data/afman/containers/<id>.json); searches use the SQLite database
// (public/data/AFMAN24-604.sqlite), downloaded on first search and reused, through the same
// sql.js runtime as the DoDAAC lookup. Built by scripts/afman/build_afman.py.

import initSqlJs from "./sqljs";
import { compileQuery, ftsGroups, snippetFor } from "./wildcard";
import { AFMAN_SCOPES, afmanFields } from "./searchScopes";
import { assetUrl } from "./hazard";

export const AFMAN_DB_PATH = "data/AFMAN24-604.sqlite";

let ready;
export function loadAfmanDb() {
  if (!ready) {
    const custom = typeof window !== "undefined" && window.__AFMAN_DB_LOADER__;
    ready = (custom ? custom() : Promise.all([initSqlJs(), fetch(assetUrl(AFMAN_DB_PATH))]).then(async ([SQL, res]) => {
      if (!res.ok) throw new Error(`Couldn't download the AFMAN database (${res.status}).`);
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

const cache = new Map();
/** A chapter/attachment file (cached). */
export async function fetchContainer(id) {
  if (!cache.has(id)) {
    cache.set(
      id,
      fetch(assetUrl(`data/afman/containers/${id}.json`)).then((r) => {
        if (!r.ok) throw new Error(`Couldn't load ${id} (${r.status}).`);
        return r.json();
      })
    );
  }
  try {
    return await cache.get(id);
  } catch (e) {
    cache.delete(id);
    throw e;
  }
}

let indexPromise;
export const fetchAfmanIndex = () => {
  if (!indexPromise)
    indexPromise = fetch(assetUrl("data/afman/index.json")).then((r) => {
      if (!r.ok) {
        indexPromise = undefined;
        throw new Error(`Couldn't load the AFMAN index (${r.status}).`);
      }
      return r.json();
    });
  return indexPromise;
};

const KIND_ORDER = { paragraph: 0, table: 1, figure: 2, special_provision: 3, item: 4, definition: 5, acronym: 6, index: 7 };
const terms = (q) => (String(q).match(/[\p{L}\p{N}]+/gu) || []).slice(0, 8);

/**
 * Wildcard search (utils/wildcard.js): full-text search narrows each OR group to the records
 * that have the start of its words; every candidate is then checked against the whole query.
 * Title matches first, then by kind.
 */
function searchAfmanWildcard(db, m, { limit, offset, kind }) {
  const kindFilter = kind ? " and kind = ?" : "";
  const kindParams = kind ? [kind] : [];
  const found = new Map();
  for (const fts of ftsGroups(m)) {
    const rows = fts
      ? all(db, `select rowid as id, kind, ref, title, text from search where search match ?${kindFilter}`, [fts, ...kindParams])
      : all(db, `select rowid as id, kind, ref, title, text from search where 1${kindFilter}`, kindParams);
    rows.forEach((r) => {
      if (!found.has(r.id) && m.test(afmanFields(r))) found.set(r.id, r);
    });
  }
  const inTitle = m.highlight && new RegExp(m.highlight.source, "iu");
  const rows = [...found.values()].map((r) => ({
    kind: r.kind,
    ref: r.ref,
    title: r.title,
    snippet: snippetFor(r.text, m),
    // title matches first: a searched word appears in the title
    score: (inTitle && inTitle.test(r.title) ? 50 : 0) - (KIND_ORDER[r.kind] ?? 9) * 0.01,
  }));
  rows.sort((a, b) => b.score - a.score);
  return { rows: rows.slice(offset, offset + limit), total: rows.length };
}

/**
 * Search: direct references first (paragraph, table, figure, UN/ID, special provision,
 * acronym), then full text ranked by how many times the words occur, with title matches first.
 */
export function searchAfman(db, q, { limit = 25, offset = 0, kind = "" } = {}) {
  const s = String(q || "").trim();
  const direct = [];
  if (!s) return { direct, rows: [], total: 0 };
  const para = /^(?:para(?:graph)?\s*)?((?:A\d{1,2}\.)?\d{1,3}(?:\.\d{1,3})+)\.?$/i.exec(s);
  if (para) {
    const n = para[1].toUpperCase();
    all(db, "select number, title, pdf_page from regulatory_paragraphs where number = ?", [n]).forEach((r) => direct.push({ kind: "paragraph", ref: r.number, title: r.title, page: r.pdf_page }));
  }
  const tf = /^(table|figure)\s*(A?\d{1,2}\.\d{1,2})\.?$/i.exec(s);
  if (tf) {
    const k = tf[1].toLowerCase();
    all(db, `select number, title, pdf_pages from ${k === "table" ? "regulatory_tables" : "figures"} where number = ?`, [tf[2].toUpperCase()]).forEach((r) =>
      direct.push({ kind: k, ref: r.number, title: r.title, page: Number(String(r.pdf_pages).split(",")[0]) })
    );
  }
  const att = /^(attachment|chapter)\s*(\d{1,2})$/i.exec(s);
  if (att) direct.push({ kind: att[1].toLowerCase(), ref: att[2], title: `${att[1][0].toUpperCase()}${att[1].slice(1).toLowerCase()} ${att[2]}` });
  const un = /^(UN|NA|ID)?\s*(\d{4})$/i.exec(s);
  if (un)
    all(db, "select id, un, psn, pg from hazardous_materials where un = ? or un like ?", [`${(un[1] || "UN").toUpperCase()}${un[2]}`, `%${un[2]}`]).forEach((r) =>
      direct.push({ kind: "item", ref: String(r.id), title: `${r.un} ${r.psn}${r.pg ? ` (PG ${r.pg})` : ""}` })
    );
  const sp = /^([A-Z]{0,2}\d{1,3})$/i.exec(s);
  if (sp && !un)
    all(db, "select code, text from special_provisions where code = ?", [sp[1].toUpperCase()]).forEach((r) => direct.push({ kind: "special_provision", ref: r.code, title: `Special provision ${r.code}`, text: r.text.slice(0, 160) }));
  all(db, "select acronym, expansion from acronyms where acronym = ? collate nocase", [s]).forEach((r) => direct.push({ kind: "acronym", ref: r.acronym, title: `${r.acronym} — ${r.expansion}` }));

  const m = compileQuery(s, AFMAN_SCOPES);
  if (m && !m.plain) {
    try {
      return { direct, ...searchAfmanWildcard(db, m, { limit, offset, kind }) };
    } catch {
      return { direct, rows: [], total: 0 };
    }
  }
  const words = terms(s);
  if (!words.length) return { direct, rows: [], total: 0 };
  const match = words.map((w) => `${w}*`).join(" ");
  const kindFilter = kind ? " and kind = ?" : "";
  const params = kind ? [match, kind] : [match];
  try {
    const rows = all(
      db,
      `select kind, ref, title, snippet(search, '[[', ']]', '…', -1, 24) as snippet, offsets(search) as offs
         from search where search match ?${kindFilter}`,
      params
    ).map((r) => {
      const hits = String(r.offs).trim().split(/\s+/).length / 4;
      const inTitle = words.some((w) => String(r.title).toLowerCase().includes(w.toLowerCase()));
      return { kind: r.kind, ref: r.ref, title: r.title, snippet: r.snippet, score: hits + (inTitle ? 50 : 0) - (KIND_ORDER[r.kind] ?? 9) * 0.01 };
    });
    rows.sort((a, b) => b.score - a.score);
    return { direct, rows: rows.slice(offset, offset + limit), total: rows.length };
  } catch {
    return { direct, rows: [], total: 0 };
  }
}
