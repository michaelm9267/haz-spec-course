// DoDAAC (DoD Activity Address Code) queries. The same code runs in two places:
//   - in the browser, on public/data/DODAACs.sqlite opened with sql.js (synchronous), and
//   - in the Cloudflare Worker (worker/), on the Turso copy of that database (asynchronous).
// Each query is written once as a generator that yields { sql, params } and receives the rows;
// runSync / runAsync drive it against either database.
//
// The source table (`dodaacs`) is a CSV import with one row per shipment-style
// record, so a DoDAAC appears many times, sometimes with different addresses, and
// a few hundred rows came in with their columns shifted. Every query below keeps
// only well-formed rows and collapses identical addresses, most-used first.

import { compileQuery, globGroups } from "./wildcard";
import { DODAAC_COLUMNS, DODAAC_SCOPES, dodaacRowFields } from "./searchScopes";
import { pageOf } from "./paging";

/**
 * A row is usable when the code is six letters/digits, it names an organization, and the
 * address type is D, M or blank (newer records leave it blank). The site copy is built with
 * the same rule by scripts/dodaac/build_site_db.py.
 */
const VALID = `length(DODAAC_ID) = 6
  AND upper(DODAAC_ID) GLOB '[A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9]'
  AND ADDRESS_TYPE IN ('D', 'M', '')
  AND ORGN_NAME <> ''`;

// Columns that identify one physical address. Everything else (phones, ports) is
// taken from that address's most common row.
const ADDRESS_COLS = ["ORGN_NAME", "ORGN_ADDRESS_1", "ORGN_ADDRESS_2", "ORGN_CITY", "ORGN_STATE", "ORGN_ZIP", "ORGN_COUNTRY"];
const EXTRA_COLS = ["APOD", "APOE", "SPOD", "SPOE", "ICAO", "DODAAC_PHONE_NBR", "AUTOVON_NBR", "OVERSEAS_IND"];

export const isDodaac = (s) => /^[A-Z0-9]{6}$/i.test((s || "").trim());

const clean = (v) => (v == null ? "" : String(v).replace(/\s+/g, " ").trim());

/** Run a parameterised query on a sql.js database and return plain objects. */
const allSync = (db, sql, params = []) => {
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

// ---------- running a query ----------

const q = (sql, params = []) => ({ sql, params });

/** Run a query generator against a sql.js database. */
export function runSync(db, gen) {
  let step = gen.next();
  while (!step.done) {
    let rows;
    let failed = null;
    try {
      rows = allSync(db, step.value.sql, step.value.params);
    } catch (e) {
      failed = e;
    }
    step = failed ? gen.throw(failed) : gen.next(rows);
  }
  return step.value;
}

/** An async `exec` on a sql.js database, the same shape the Worker's Turso exec has. */
export const sqljsExec = (db) => async (sql, params) => allSync(db, sql, params);

/** Run a query generator with `exec(sql, params) → Promise<rows>` (the Worker, on Turso). */
export async function runAsync(exec, gen) {
  let step = gen.next();
  while (!step.done) {
    let rows;
    let failed = null;
    try {
      rows = await exec(step.value.sql, step.value.params);
    } catch (e) {
      failed = e;
    }
    step = failed ? gen.throw(failed) : gen.next(rows);
  }
  return step.value;
}

/**
 * Named parameters ({ ":prefix": … }, as sql.js takes them) → positional "?" and an array,
 * for drivers that take positional arguments. Arrays are returned as they are.
 */
export function toPositional(sql, params) {
  if (Array.isArray(params) || params == null) return { sql, args: params || [] };
  const args = [];
  const out = sql.replace(/:[A-Za-z_][A-Za-z0-9_]*/g, (name) => {
    if (!(name in params)) throw new Error(`No value for ${name}`);
    args.push(params[name]);
    return "?";
  });
  return { sql: out, args };
}

const mostCommon = (values) => {
  const counts = new Map();
  values.filter(Boolean).forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
  let best = "";
  counts.forEach((n, v) => {
    if (n > (counts.get(best) || 0)) best = v;
  });
  return best;
};

// "999-999-9999", "000-000-0000": entered when the real number wasn't known
const PLACEHOLDER_PHONE = /^(9{3}-?9{3}-?9{4}|0{3}-?0{3}-?0{4})$/;

/** "9075522131" → "(907) 552-2131"; anything else is returned as recorded. */
export const formatPhone = (p) => {
  const d = clean(p).replace(/\D/g, "");
  const ten = d.length === 11 && d[0] === "1" ? d.slice(1) : d;
  return ten.length === 10 ? `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}` : clean(p);
};

/**
 * Collapse raw rows into distinct addresses (after normalising whitespace and
 * case), most-used first. Ports, ICAO and phone come from each address's most
 * common non-blank value, so a stray shifted row can't override them.
 */
export function groupAddresses(rows) {
  const groups = new Map();
  rows.forEach((r) => {
    const key = ADDRESS_COLS.map((c) => clean(r[c]).toUpperCase()).join("|");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  });
  return [...groups.values()]
    .map((rs) => {
      const pick = (c) => mostCommon(rs.map((r) => clean(r[c])));
      const phone = mostCommon(rs.map((r) => clean(r.DODAAC_PHONE_NBR)).filter((p) => !PLACEHOLDER_PHONE.test(p)));
      return {
        dodaac: clean(rs[0].DODAAC_ID).toUpperCase(),
        name: pick("ORGN_NAME"),
        line1: pick("ORGN_ADDRESS_1"),
        line2: pick("ORGN_ADDRESS_2"),
        city: pick("ORGN_CITY"),
        state: pick("ORGN_STATE"),
        zip: pick("ORGN_ZIP"),
        country: pick("ORGN_COUNTRY"),
        apod: pick("APOD"),
        apoe: pick("APOE"),
        spod: pick("SPOD"),
        spoe: pick("SPOE"),
        icao: pick("ICAO"),
        phone,
        dsn: pick("AUTOVON_NBR"),
        overseas: pick("OVERSEAS_IND") === "I",
        types: [...new Set(rs.map((r) => clean(r.ADDRESS_TYPE)).filter(Boolean))].sort(),
        records: rs.length,
      };
    })
    .sort((a, b) => b.records - a.records || a.name.localeCompare(b.name));
}

const SELECT = `SELECT ADDRESS_TYPE, DODAAC_ID, ${[...ADDRESS_COLS, ...EXTRA_COLS].join(", ")} FROM dodaacs`;

// Queries fetch whole pages of DoDAACs at once (… IN (codes)), not one DoDAAC at a time: on
// Turso every query is a network round trip, so a page of 50 costs 3-4 queries, not 150.
// Rows come back in record order (rowid), the order a one-code lookup returns them, so ties in
// "most common" values resolve the same way.

/** `extra` (" AND …") and its parameters: an array (positional) or an object (named). */
function* rowsForCodes(codes, extra = "", extraParams = []) {
  const by = new Map(codes.map((c) => [c.toUpperCase(), []]));
  if (!codes.length) return by;
  let list;
  let params;
  if (Array.isArray(extraParams)) {
    list = codes.map(() => "?").join(", ");
    params = [...codes, ...extraParams];
  } else {
    list = codes.map((_, i) => `:code${i}`).join(", ");
    params = { ...extraParams, ...Object.fromEntries(codes.map((c, i) => [`:code${i}`, c])) };
  }
  const rows = yield q(`${SELECT} WHERE DODAAC_ID COLLATE NOCASE IN (${list}) AND ${VALID}${extra} ORDER BY rowid`, params);
  rows.forEach((r) => by.get(clean(r.DODAAC_ID).toUpperCase())?.push(r));
  return by;
}

/**
 * From the DoDAAC registry (table dodaac_master, when the database has it): code → { PHONE,
 * AERIAL_PORT }, to fill in what the address rows lack.
 */
function* masterFor(codes) {
  if (!codes.length) return new Map();
  try {
    const rows = yield q(`SELECT DODAAC_ID, PHONE, AERIAL_PORT FROM dodaac_master WHERE DODAAC_ID IN (${codes.map(() => "?").join(", ")})`, codes);
    return new Map(rows.map((r) => [clean(r.DODAAC_ID).toUpperCase(), r]));
  } catch {
    return new Map(); // a database without the registry table
  }
}

/** The registry's own phone first, and its aerial port as the APOE when the addresses have none. */
const applyMaster = (list, m) => {
  if (!m || !list.length) return list;
  const phone = clean(m.PHONE);
  return list.map((a) => ({
    ...a,
    phone: phone && !PLACEHOLDER_PHONE.test(phone) ? phone : a.phone,
    apoe: a.apoe || clean(m.AERIAL_PORT),
  }));
};

/** Every address of each code (most-used first), and the registry entries: { addresses, master }. */
function* lookupManyGen(codes) {
  const by = yield* rowsForCodes(codes);
  const master = yield* masterFor(codes);
  return { addresses: new Map([...by].map(([c, rows]) => [c, applyMaster(groupAddresses(rows), master.get(c))])), master };
}

/** Every distinct address recorded for one DoDAAC, most-used first. */
function* lookupGen(code) {
  if (!isDodaac(code)) return [];
  const c = code.trim().toUpperCase();
  return (yield* lookupManyGen([c])).addresses.get(c) || [];
}

/** Look codes up a batch at a time, until `enough(found)` says stop (so long lists stay cheap). */
function* lookupInBatches(codes, visit, size = 100) {
  for (let i = 0; i < codes.length; i += size) {
    const { addresses } = yield* lookupManyGen(codes.slice(i, i + size));
    for (const c of codes.slice(i, i + size)) if (visit(c, addresses.get(c) || []) === false) return;
  }
}

// DSN area codes. In Alaska, Hawaii and the Pacific territories the DSN number is the commercial
// number with the DSN area code (Alaska 907 → 317-xxx-xxxx). In the continental U.S. the DSN
// exchange usually differs from the commercial one, so only a recorded DSN is used there.
const DSN_MIRRORS = { AK: "317", HI: "315", GU: "315", MP: "315", AS: "315" };
const CONUS_DSN = "312";
const US_STATE = /^[A-Z]{2}$/;

/** The shipper's DSN for an address: "317-552-2131", or "" when it can't be known. */
export function dsnFor(a) {
  const isUS = !a.overseas && (!a.country || a.country === "US") && US_STATE.test(a.state || "");
  const area = DSN_MIRRORS[a.state] || (isUS ? CONUS_DSN : "");
  const fmt = (d) => `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  const rec = clean(a.dsn).replace(/\D/g, "");
  if (rec.length === 10) return fmt(rec);
  if (rec.length === 7 && area) return fmt(area + rec);
  if (DSN_MIRRORS[a.state]) {
    const d = clean(a.phone).replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (d.length === 10) return fmt(DSN_MIRRORS[a.state] + d.slice(3));
  }
  return clean(a.dsn);
}

/** The place for the form ("JBER, AK"; "TERCEIRA ISLAND, PT" overseas). */
export const placeOf = (a) => [a.city, a.state || (a.country !== "US" ? a.country : "")].filter(Boolean).join(", ");

// A code shared by this many unrelated organisations is a placeholder (FB0000,
// FB1234 …), not a real activity.
export const PLACEHOLDER_NAMES = 5;
export const isPlaceholder = (addresses) => new Set(addresses.map((a) => a.name.toUpperCase())).size >= PLACEHOLDER_NAMES;

const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// ---------- the search index (only in the service's copy) ----------
// Searches look for text anywhere in a field, which no ordinary index answers, so without help
// every search reads the whole table. The copy on Turso has a search index (built by
// scripts/dodaac/search_index.sql): for each 2- and 3-character piece, the records containing
// it. With { indexed: true } a search first narrows to the records that contain the rarest pieces
// of what was typed, then applies the same WHERE clause, so the answer is the same but only
// those records are read. A database without the index (the browser's copy) is searched as before.

/** Upper-case a-z only, as SQLite's upper() and LIKE do. */
const asciiUpper = (s) => s.replace(/[a-z]/g, (c) => c.toUpperCase());

/** The 3-character pieces of a run of literal text (or the piece itself when it's 2 long). */
const gramsOf = (run) => {
  if (run.length < 2) return [];
  if (run.length === 2) return [run];
  return Array.from({ length: run.length - 2 }, (_, i) => run.slice(i, i + 3));
};

/** Literal text in a GLOB pattern (between * ? and [0-9]), with [[] and []] read back as [ and ]. */
const globRuns = (glob) =>
  glob
    .split(/\*|\?|\[0-9\]/)
    .map((r) => r.replace(/\[\[\]/g, "[").replace(/\[\]\]/g, "]"));

/**
 * " AND RECORD_ID IN (…)" narrowing to records that contain, for some OR group, its two rarest
 * pieces; null when a group has no piece to go by (then every record has to be checked).
 */
function candidatesFor(groupGrams) {
  if (!groupGrams.length || groupGrams.some((g) => !g.length)) return null;
  const params = [];
  const pick = (grams, k) => {
    params.push(...grams);
    return `(SELECT g.column1 FROM (VALUES ${grams.map(() => "(?)").join(", ")}) AS g
              LEFT JOIN dodaac_gram_counts c ON c.gram = g.column1
             ORDER BY coalesce(c.n, 0), g.column1 LIMIT 1 OFFSET ${k})`;
  };
  const sets = groupGrams.map((all) => {
    const grams = [...new Set(all)];
    const parts = grams.slice(0, 2).map((_, k) => `SELECT RECORD_ID FROM dodaac_grams WHERE gram = ${pick(grams, k)}`);
    return parts.join(" INTERSECT ");
  });
  const sql = sets.length === 1 ? sets[0] : sets.map((x) => `SELECT RECORD_ID FROM (${x})`).join(" UNION ");
  return { sql: ` AND RECORD_ID IN (${sql})`, params };
}

/** Pieces for a plain search (one group: the whole text). */
const plainCandidates = (t) => candidatesFor([gramsOf(asciiUpper(t))]);

/** Pieces for a wildcard search: per OR group, those of its positive terms. */
const wildcardCandidates = (m) =>
  candidatesFor(globGroups(m).map(({ pos }) => pos.flatMap((t) => globRuns(t.glob).flatMap(gramsOf))));

/**
 * Run `build(narrow)` (a query, narrowed with the index or not). With { indexed: true } the
 * narrowed query is tried first; a database without the index gets the plain one.
 */
function* withIndex(opts, narrow, build) {
  if (opts?.indexed && narrow) {
    try {
      return yield build(narrow);
    } catch (e) {
      if (!/no such table/i.test(String(e?.message))) throw e;
    }
  }
  return yield build(null);
}

/**
 * Search by code prefix, organization name, city or ZIP prefix (or with wildcards: see
 * utils/wildcard.js). Returns one
 * entry per DoDAAC: the best-matching address, plus how many addresses the code
 * has in total. Code matches come first, then the most-used DoDAACs.
 */
// Columns a search looks in, upper-cased for GLOB (wildcard searches).
const GLOB_COLS = ["upper(DODAAC_ID)", "upper(ORGN_NAME)", "upper(ORGN_CITY)", "upper(ORGN_ZIP)"];

/**
 * WHERE clause and parameters for a wildcard query: a term without a field may match the code,
 * unit, city or ZIP; a field:term (dodaac:WC*, state:AK …) only its own columns.
 */
function wildcardWhere(m) {
  const params = [];
  const anyCol = ({ scope, glob }) => {
    const cols = scope ? DODAAC_COLUMNS[scope].map((c) => `upper(${c})`) : GLOB_COLS;
    cols.forEach(() => params.push(glob));
    return `(${cols.map((c) => `${c} GLOB ?`).join(" OR ")})`;
  };
  const groups = globGroups(m).map(({ pos, neg }) => `(${[...pos.map(anyCol), ...neg.map((t) => `NOT ${anyCol(t)}`)].join(" AND ") || "1"})`);
  return { sql: `(${groups.join(" OR ")})`, params };
}

/**
 * Wildcard search (utils/wildcard.js), e.g. "FB20##", "*LRS* ^HILL", "65 LRS | 18 LRS", and
 * field searches (utils/searchScopes.js): "dodaac:WC*", "unit:*LRS* state:AK", "apoe:EDF".
 * SQLite GLOB finds the candidates; each row is then checked against the whole query (for
 * "whole word" phrases). Codes whose own code matches come first, then the most-used.
 */
function* searchWildcardGen(m, limit, offset = 0, opts = {}) {
  const where = wildcardWhere(m);
  // a result is a "code match" when a term without a field, or dodaac:, fits its code
  const codeGlobs = globGroups(m)
    .flatMap((g) => g.pos)
    .filter((t) => !t.scope || t.scope === "dodaac")
    .map((t) => t.glob);
  const codeMatch = codeGlobs.length ? `max(${codeGlobs.map(() => "upper(DODAAC_ID) GLOB ?").join(" OR ")})` : "0";
  const top = yield* withIndex(opts, wildcardCandidates(m), (c) =>
    q(
      `SELECT upper(DODAAC_ID) AS code, count(*) AS n, ${codeMatch} AS codeMatch
         FROM dodaacs
        WHERE ${VALID} AND ${where.sql}${c ? c.sql : ""}
        GROUP BY upper(DODAAC_ID)
        ORDER BY codeMatch DESC, CASE WHEN codeMatch THEN upper(DODAAC_ID) END, n DESC
        LIMIT ? OFFSET ?`,
      [...codeGlobs, ...where.params, ...(c ? c.params : []), limit, offset]
    )
  );
  const codes = top.map((t) => t.code);
  const w = wildcardWhere(m);
  const matching = yield* rowsForCodes(codes, ` AND ${w.sql}`, w.params);
  const { addresses, master } = yield* lookupManyGen(codes);
  const out = [];
  for (const { code, codeMatch: cm } of top) {
    const rows = matching.get(code).filter((r) => m.test(dodaacRowFields(r)));
    if (!rows.length) continue;
    const every = addresses.get(code);
    out.push({ ...applyMaster(groupAddresses(rows), master.get(code))[0], codeMatch: Boolean(cm), addresses: every.length, placeholder: isPlaceholder(every) });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * How many DoDAACs a search matches (for paging). For "whole word" phrases this counts the
 * SQL candidates, which can be a few more than the rows shown.
 */
function* countGen(text, opts = {}) {
  const t = clean(text);
  if (t.length < 2) return 0;
  const m = compileQuery(t, DODAAC_SCOPES);
  const COUNT = `SELECT count(DISTINCT upper(DODAAC_ID)) AS n FROM dodaacs WHERE ${VALID}`;
  if (m && !m.plain) {
    const w = wildcardWhere(m);
    const rows = yield* withIndex(opts, wildcardCandidates(m), (c) => q(`${COUNT} AND ${w.sql}${c ? c.sql : ""}`, [...w.params, ...(c ? c.params : [])]));
    return Number(rows[0].n);
  }
  const { match, params } = plainFor(t);
  const narrow = t.length < NAME_SEARCH_FROM ? null : plainCandidates(t);
  const rows = yield* withIndex(opts, narrow, (c) => (c ? q(`${COUNT} AND ${match}${named(c).sql}`, { ...params, ...named(c).params }) : q(`${COUNT} AND ${match}`, params)));
  return Number(rows[0].n);
}

/** A narrowing clause with named parameters (:g0, :g1 …), to go with a query's own named ones. */
const named = (c) => {
  let i = 0;
  const params = {};
  const sql = c.sql.replace(/\?/g, () => {
    const k = `:g${i}`;
    params[k] = c.params[i];
    i += 1;
    return k;
  });
  return { sql, params };
};

const plainMatch = `(DODAAC_ID LIKE :prefix ESCAPE '\\'
             OR ORGN_NAME LIKE :like ESCAPE '\\'
             OR ORGN_CITY LIKE :like ESCAPE '\\'
             OR ORGN_ZIP LIKE :prefix ESCAPE '\\')`;

/**
 * Unit, base and city names are searched from the third character. Two characters ("FB") are in
 * thousands of names (every "AFB"), so they would read most of the table; they match the start
 * of a DoDAAC or ZIP code instead, which the code and ZIP indexes answer directly.
 */
export const NAME_SEARCH_FROM = 3;
const codeOrZipMatch = `(DODAAC_ID LIKE :prefix ESCAPE '\\' OR ORGN_ZIP LIKE :prefix ESCAPE '\\')`;

/** The WHERE condition and parameters for a plain (no wildcards) search. */
const plainFor = (t) =>
  t.length < NAME_SEARCH_FROM
    ? { match: codeOrZipMatch, params: { ":prefix": `${escapeLike(t)}%` } }
    : { match: plainMatch, params: { ":prefix": `${escapeLike(t)}%`, ":like": `%${escapeLike(t)}%` } };

/** `limit` matches starting at `offset` (for paging; see countDodaacs). */
function* searchGen(text, limit = 25, offset = 0, opts = {}) {
  const t = clean(text);
  if (t.length < 2) return [];
  const m = compileQuery(t, DODAAC_SCOPES);
  if (m && !m.plain) return yield* searchWildcardGen(m, limit, offset, opts);
  const { match: MATCH, params } = plainFor(t);
  // Rank the codes in SQLite and bring back only the ones shown: a short query like "FB"
  // matches thousands of rows ("AFB" is in many names), and copying them all into
  // JavaScript made every keystroke slow. Code matches first (in code order), then the
  // most-used DoDAACs.
  const top = yield* withIndex(opts, t.length < NAME_SEARCH_FROM ? null : plainCandidates(t), (c) => {
    const n = c ? named(c) : { sql: "", params: {} };
    return q(
      `SELECT upper(DODAAC_ID) AS code, count(*) AS n, max(DODAAC_ID LIKE :prefix ESCAPE '\\') AS codeMatch
         FROM dodaacs
        WHERE ${VALID} AND ${MATCH}${n.sql}
        GROUP BY upper(DODAAC_ID)
        ORDER BY codeMatch DESC, CASE WHEN codeMatch THEN upper(DODAAC_ID) END, n DESC
        LIMIT :limit OFFSET :offset`,
      { ...params, ...n.params, ":limit": limit, ":offset": offset }
    );
  });
  // the best-matching address of each code (its matching rows), plus how many addresses it has
  const codes = top.map((t) => t.code);
  const matching = yield* rowsForCodes(codes, ` AND ${MATCH}`, params);
  const { addresses, master } = yield* lookupManyGen(codes);
  return top.map(({ code, codeMatch }) => {
    const every = addresses.get(code);
    return { ...applyMaster(groupAddresses(matching.get(code)), master.get(code))[0], codeMatch: Boolean(codeMatch), addresses: every.length, placeholder: isPlaceholder(every) };
  });
}

/** The most-used DoDAACs (most records), for an empty search box: same shape as searchDodaacs. */
function* popularGen(limit = 10, opts = {}) {
  // the index's per-code counts when there are any (a few rows), else counted from every record
  const top = yield* withIndex(opts, true, (c) =>
    c
      ? q("SELECT code, n FROM dodaac_code_counts ORDER BY n DESC, code LIMIT ?", [limit])
      : q(`SELECT upper(DODAAC_ID) AS code, count(*) AS n FROM dodaacs WHERE ${VALID} GROUP BY upper(DODAAC_ID) ORDER BY n DESC, code LIMIT ?`, [limit])
  );
  const { addresses } = yield* lookupManyGen(top.map((t) => t.code));
  return top
    .map(({ code }) => {
      const list = addresses.get(code) || [];
      return { ...list[0], addresses: list.length, placeholder: isPlaceholder(list) };
    })
    .filter((a) => a.dodaac && !a.placeholder);
}

// ---------- near a place ----------

/** Great-circle distance in statute miles. */
export const milesBetween = ([lat1, lon1], [lat2, lon2]) => {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
};

/**
 * DoDAACs near a point ([lat, lon]), nearest first, each with `miles`. `points` maps a ZIP
 * code to its [lat, lon] (src/data-file/dodaac-zip-points.json, built from the Census
 * ZIP gazetteer), so the location never leaves the browser. Overseas (APO/FPO) addresses
 * have no map location and are found by ZIP instead.
 */
function* nearbyGen(points, here, { limit = 12, maxMiles = 75, zips = 30 } = {}) {
  const near = Object.entries(points)
    .map(([zip, p]) => ({ zip, miles: milesBetween(here, p) }))
    .filter((z) => z.miles <= maxMiles)
    .sort((a, b) => a.miles - b.miles)
    .slice(0, zips);
  if (!near.length) return [];
  const miles = new Map(near.map((z) => [z.zip, z.miles]));
  const rows = yield q(
    `SELECT upper(DODAAC_ID) AS code, substr(ORGN_ZIP, 1, 5) AS zip, count(*) AS n FROM dodaacs
      WHERE ${VALID} AND (${near.map(() => "ORGN_ZIP LIKE ?").join(" OR ")})
      GROUP BY code, zip`,
    near.map((z) => `${z.zip}%`)
  );
  // each code once, at its nearest ZIP; then the most-used first among equally near codes
  const best = new Map();
  rows.forEach((r) => {
    const m = miles.get(r.zip);
    const b = best.get(r.code);
    if (!b || m < b.miles) best.set(r.code, { ...r, miles: m });
  });
  const ranked = [...best.values()].sort((a, b) => a.miles - b.miles || b.n - a.n);
  const at = new Map(ranked.map((r) => [r.code, r]));
  const out = [];
  yield* lookupInBatches(
    ranked.map((r) => r.code),
    (code, every) => {
      if (!every.length || isPlaceholder(every)) return true;
      const r = at.get(code);
      const a = every.find((x) => x.zip.slice(0, 5) === r.zip) || every[0];
      out.push({ ...a, addresses: every.length, placeholder: false, miles: r.miles });
      return out.length < limit;
    },
    Math.min(200, limit + 20)
  );
  return out;
}

/** DoDAACs whose address is in a ZIP code (5 digits, or a shorter prefix), most-used first. */
function* inZipGen(zip, limit = 25) {
  const z = clean(zip).replace(/\D/g, "");
  if (z.length < 3) return [];
  const top = yield q(
    `SELECT upper(DODAAC_ID) AS code, count(*) AS n FROM dodaacs
      WHERE ${VALID} AND ORGN_ZIP LIKE ? GROUP BY code ORDER BY n DESC LIMIT ?`,
    [`${z}%`, limit * 2]
  );
  const out = [];
  yield* lookupInBatches(
    top.map((t) => t.code),
    (code, every) => {
      const a = every.find((x) => x.zip.startsWith(z)) || every[0];
      if (a && !isPlaceholder(every)) out.push({ ...a, addresses: every.length, placeholder: false });
      return out.length < limit;
    },
    Math.min(200, limit + 20)
  );
  return out;
}

/** Multi-line block for the shipper/consignee box: "FB4486  65 LRS ...\nLAJES FIELD ...". */
export function formatAddress(a) {
  const name = a.name.toUpperCase().startsWith(a.dodaac) ? a.name : `${a.dodaac} ${a.name}`.trim();
  const place = [a.city, [a.state, a.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return [name, a.line1, a.line2, [place, a.country && a.country !== "US" ? a.country : ""].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join("\n");
}

// ---------- the queries ----------

/** One page of a search with the total: { total, rows, page, pages, size, from, to } (utils/paging.js). */
function* pageGen(text, page = 1, opts = {}) {
  const total = yield* countGen(text, opts);
  const info = pageOf(total, page);
  const rows = total ? yield* searchGen(text, info.size, info.offset, opts) : [];
  return { ...info, rows };
}

/**
 * The query generators by name, for runAsync (the Worker) and for callers that pick a query
 * by name (utils/dodaacSource.js). Arguments after the first are the query's own.
 */
export const DODAAC_QUERIES = {
  lookup: lookupGen,
  search: searchGen,
  count: countGen,
  popular: popularGen,
  inZip: inZipGen,
  nearby: nearbyGen,
  page: pageGen,
};

const int = (v, min, max, fallback) => {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new RangeError(`out of range: ${v}`);
  return n;
};
const num = (v, min, max) => {
  const n = Number(v);
  if (v === undefined || v === "" || !Number.isFinite(n) || n < min || n > max) throw new RangeError(`out of range: ${v}`);
  return n;
};
const text = (v, max = 120) => {
  const t = String(v ?? "");
  if (t.length > max) throw new RangeError("query too long");
  return t;
};

/**
 * Check a named query's arguments (plain strings, as from a URL) and return its generator.
 * Used by the Worker for every request, and by the app on its local copy. Throws RangeError
 * on anything unexpected, so a request can't ask for more than a page or an unknown query.
 * `points` (ZIP → [lat, lon]) is only needed for "nearby". `opts.indexed`: use the search index
 * when the database has one (the service's copy).
 */
export function queryFor(op, a = {}, points = null, opts = {}) {
  switch (op) {
    case "lookup":
      if (!isDodaac(a.code)) throw new RangeError("not a DoDAAC");
      return lookupGen(a.code);
    case "search":
      return searchGen(text(a.q), int(a.limit, 1, 200, 25), int(a.offset, 0, 1000000, 0), opts);
    case "count":
      return countGen(text(a.q), opts);
    case "page":
      return pageGen(text(a.q), int(a.page, 1, 100000, 1), opts);
    case "popular":
      return popularGen(int(a.limit, 1, 50, 10), opts);
    case "inZip":
      if (!/^\d{3,10}$/.test(String(a.zip || "").replace(/\D/g, ""))) throw new RangeError("not a ZIP code");
      return inZipGen(String(a.zip), int(a.limit, 1, 200, 25));
    case "nearby":
      if (!points) throw new RangeError("no ZIP locations");
      return nearbyGen(points, [num(a.lat, -90, 90), num(a.lon, -180, 180)], { limit: int(a.limit, 1, 200, 12) });
    default:
      throw new RangeError(`unknown query: ${op}`);
  }
}

// Synchronous versions on a sql.js database (the browser's local copy).
/** Every distinct address recorded for one DoDAAC, most-used first. */
export const lookupDodaac = (db, code) => runSync(db, lookupGen(code));
/** `limit` matches starting at `offset` (for paging; see countDodaacs). */
export const searchDodaacs = (db, text, limit, offset) => runSync(db, searchGen(text, limit, offset));
/** How many DoDAACs a search matches (for paging). */
export const countDodaacs = (db, text) => runSync(db, countGen(text));
/** The most-used DoDAACs, for an empty search box. */
export const popularDodaacs = (db, limit) => runSync(db, popularGen(limit));
/** DoDAACs whose address is in a ZIP code (5 digits, or a shorter prefix). */
export const dodaacsInZip = (db, zip, limit) => runSync(db, inZipGen(zip, limit));
/** DoDAACs near a point ([lat, lon]), nearest first, each with `miles`. */
export const nearbyDodaacs = (db, points, here, opts) => runSync(db, nearbyGen(points, here, opts));
