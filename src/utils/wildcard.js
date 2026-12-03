// Search syntax shared by every search box in HazRef.
//
//   *          any characters (none or more)          acet*ne, *chloride, UN10*
//   ?          exactly one character                   UN10?3
//   #          exactly one digit                       UN###3
//   "…"        whole words / exact phrase              "acid"  (not "acidic"), "flammable liquid"
//   a | b      either (also: a OR b)                   acetone | ethanol
//   -word      leave out entries that have it          sodium -solution
//   ^ … $      the start / end of a field              ^UN1203$, ^acetone
//   a b        both, in any order (only once an operator is used)
//   field:x    look only in one field; each search box has its own fields (utils/searchScopes.js),
//              e.g. dodaac:WC*, class:2.*, -state:AK, name:"773 LRS"
//
// A query with none of these characters keeps the plain behaviour: the whole text is looked for
// as written (case-insensitive), so ordinary searches are unchanged.

const OPERATOR = /[*?#"|^$]|(?:^|\s)-\S|\sOR\s/;
const SCOPE_PREFIX = /^([A-Za-z]+):/;

/** alias → scope definition, for the scopes a search box offers. */
const scopeIndex = (scopes) => {
  const map = new Map();
  (scopes || []).forEach((sc) => [sc.key, ...(sc.aliases || [])].forEach((a) => map.set(a.toLowerCase(), sc)));
  return map;
};
const usesScope = (q, index) =>
  index.size > 0 && String(q).split(/\s+/).some((w) => {
    const m = SCOPE_PREFIX.exec(w.replace(/^-/, ""));
    return Boolean(m && index.has(m[1].toLowerCase()));
  });

export const hasOperators = (q, scopes) => OPERATOR.test(String(q || "")) || usesScope(String(q || ""), scopeIndex(scopes));

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WORD_EDGE_BEFORE = "(?<![\\p{L}\\p{N}])";
const WORD_EDGE_AFTER = "(?![\\p{L}\\p{N}])";

/** Split into tokens: "quoted phrases", -negations, | and OR separators, and words. */
function tokenize(q, index = new Map()) {
  const tokens = [];
  let i = 0;
  while (i < q.length) {
    const c = q[i];
    if (/\s/.test(c)) {
      i += 1;
    } else if (c === "|") {
      tokens.push({ or: true });
      i += 1;
    } else {
      const neg = c === "-" && i + 1 < q.length && !/\s/.test(q[i + 1]);
      if (neg) i += 1;
      // field:value — only for a field this search box knows; anything else stays text ("49 CFR 173.27:")
      let scope = null;
      const pre = SCOPE_PREFIX.exec(q.slice(i));
      if (pre && index.has(pre[1].toLowerCase())) {
        scope = index.get(pre[1].toLowerCase());
        i += pre[0].length;
        if (i >= q.length || /[\s|]/.test(q[i])) continue; // "class:" with nothing yet
      }
      if (q[i] === '"') {
        const end = q.indexOf('"', i + 1);
        const text = end === -1 ? q.slice(i + 1) : q.slice(i + 1, end);
        i = end === -1 ? q.length : end + 1;
        if (text.trim()) tokens.push({ neg, scope, phrase: true, text: text.trim().replace(/\s+/g, " ") });
      } else {
        let j = i;
        while (j < q.length && !/[\s|"]/.test(q[j])) j += 1;
        const text = q.slice(i, j);
        i = j;
        if (!neg && !scope && text === "OR") tokens.push({ or: true });
        else if (text) tokens.push({ neg, scope, phrase: false, text });
      }
    }
  }
  return tokens;
}

/** One term → regex source (unanchored unless ^ / $ are used). */
function termSource({ text, phrase, scope }) {
  let t = scope?.rewrite ? scope.rewrite(text) : text;
  const caret = t.startsWith("^");
  if (caret) t = t.slice(1);
  const dollar = t.length > 0 && t.endsWith("$");
  if (dollar) t = t.slice(0, -1);
  // "exact" fields (codes, classes, states …) match the whole value; "prefix" fields its start
  const start = caret || scope?.match === "exact" || scope?.match === "prefix";
  const end = dollar || scope?.match === "exact";
  let src = "";
  for (const ch of t) {
    if (ch === "*") src += ".*?";
    else if (ch === "?") src += ".";
    else if (ch === "#") src += "\\d";
    else if (/\s/.test(ch)) src += "\\s+";
    else src += escapeRe(ch);
  }
  if (phrase) src = `${start ? "" : WORD_EDGE_BEFORE}${src}${end ? "" : WORD_EDGE_AFTER}`;
  return { src, start, end, literal: t };
}

const asList = (fields) => (Array.isArray(fields) ? fields : [fields]).map((f) => (f == null ? "" : String(f)));

/**
 * Compile a query. Returns null for an empty one, otherwise
 *   test(fields)  — true when the text (a string or an array of fields) matches
 *   rank(fields)  — 0 when a term matches at the start of a field, else 1 (for "starts with" first)
 *   highlight     — a global regex of the positive terms, for marking matches
 *   groups        — the parsed query (OR groups of { neg, phrase, text, re, startRe })
 *   plain         — true when no operator was used
 */
export function compileQuery(raw, scopes) {
  const q = String(raw || "").trim();
  if (!q) return null;
  const index = scopeIndex(scopes);
  const plain = !hasOperators(q, scopes);
  const tokens = plain ? [{ neg: false, phrase: false, text: q.replace(/\s+/g, " "), literalPlain: true }] : tokenize(q, index);

  const groups = [[]];
  tokens.forEach((t) => {
    if (t.or) groups.push([]);
    else {
      const { src, start, end, literal } = t.literalPlain ? { src: escapeRe(t.text).replace(/ /g, "\\s+"), start: false, end: false, literal: t.text } : termSource(t);
      groups[groups.length - 1].push({
        ...t,
        start,
        end,
        literal,
        re: new RegExp(`${start ? "^" : ""}${src}${end ? "$" : ""}`, "iu"),
        startRe: new RegExp(`^${src}${end ? "$" : ""}`, "iu"),
        src,
      });
    }
  });
  const usable = groups.filter((g) => g.length);
  if (!usable.length) return null;

  // fields: a string or array (searched by every term), or an object of named fields
  // ({ default: [...], dodaac: "FA5030", state: "AK" … }): a term without a field looks in
  // `default` (or every field), a field:term only in that field.
  const valuesFor = (fields, t) => {
    if (typeof fields === "string" || Array.isArray(fields)) return t.scope ? [] : asList(fields);
    if (t.scope) return asList(fields[t.scope.field || t.scope.key] ?? []).flat();
    return "default" in fields ? asList(fields.default).flat() : Object.values(fields).flatMap((v) => asList(v));
  };
  const hit = (t, fields) => valuesFor(fields, t).some((f) => t.re.test(f));
  const groupMatches = (g, fields) => g.every((t) => (t.neg ? !hit(t, fields) : hit(t, fields)));
  const positives = usable.flat().filter((t) => !t.neg);
  // matches worth marking in text: words without a field, or in a text field
  const marked = positives.filter((t) => !t.scope || t.scope.text);
  return {
    plain,
    groups: usable,
    test: (fields) => usable.some((g) => groupMatches(g, fields)),
    rank: (fields) => (positives.some((t) => valuesFor(fields, t).some((f) => t.startRe.test(f))) ? 0 : 1),
    highlight: marked.length ? new RegExp(marked.map((t) => `(?:${t.src})`).join("|"), "giu") : null,
  };
}

/** Filter a list with a query; matches at the start of a field first. `fields(item)` gives the text to search. */
export function searchList(list, raw, fields, { limit = Infinity, accept = () => true, scopes } = {}) {
  const m = compileQuery(raw, scopes);
  if (!m) return [];
  const starts = [];
  const contains = [];
  for (const item of list) {
    if (!accept(item)) continue;
    const fs = fields(item);
    if (!m.test(fs)) continue;
    (m.rank(fs) === 0 ? starts : contains).push(item);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

/**
 * A short excerpt of `text` around the first match, with matches wrapped in [[ ]] (the
 * marker the library views already highlight).
 */
export function snippetFor(text, m, width = 220) {
  const s = String(text || "").replace(/\s+/g, " ");
  if (!m?.highlight) return s.slice(0, width);
  const re = new RegExp(m.highlight.source, "giu");
  const first = re.exec(s);
  const at = first ? first.index : 0;
  const from = Math.max(0, at - Math.floor(width / 3));
  const piece = s.slice(from, from + width);
  const marked = piece.replace(new RegExp(m.highlight.source, "giu"), (x) => (x ? `[[${x}]]` : x));
  return `${from > 0 ? "…" : ""}${marked}${from + width < s.length ? "…" : ""}`;
}

/**
 * Words full-text search (SQLite FTS4) can use to narrow a wildcard query, per OR group:
 * the literal start of each positive word, as a prefix ("acet*ne" → acet*). A group with no
 * usable word gives null (it has to be checked against every row).
 */
export function ftsGroups(m) {
  return m.groups.map((g) => {
    const words = [];
    g.filter((t) => !t.neg && (!t.scope || t.scope.text)).forEach((t) => {
      t.literal.split(/\s+/).forEach((w) => {
        if (/^[*?#]/.test(w)) return;
        const head = w.split(/[*?#]/)[0];
        (head.match(/[\p{L}\p{N}]+/gu) || []).forEach((run) => words.push(`${run}*`));
      });
    });
    return words.length ? words.slice(0, 8).join(" ") : null;
  });
}

/**
 * SQLite GLOB patterns (on upper-cased columns) for a wildcard query: per OR group, the
 * positive and negative terms as { scope, glob } (scope: the field, or null for any). Quoted phrases become plain substrings here, so check the
 * rows with test() afterwards.
 */
export function globGroups(m) {
  const glob = (t) => {
    let out = "";
    for (const ch of t.literal.toUpperCase()) {
      if (ch === "*") out += "*";
      else if (ch === "?") out += "?";
      else if (ch === "#") out += "[0-9]";
      else if (ch === "[") out += "[[]";
      else if (ch === "]") out += "[]]";
      else out += ch;
    }
    const start = t.start;
    const end = t.end;
    return { scope: t.scope?.key || null, glob: `${start ? "" : "*"}${out.replace(/\s+/g, " ")}${end ? "" : "*"}` };
  };
  return m.groups.map((g) => ({ pos: g.filter((t) => !t.neg).map(glob), neg: g.filter((t) => t.neg).map(glob) }));
}

export const SEARCH_TIPS = [
  ["*", "any characters", "acet*ne"],
  ["?", "one character", "UN10?3"],
  ["#", "one digit", "UN###3"],
  ['"…"', "whole word or exact phrase", '"flammable liquid"'],
  ["|  or  OR", "either", "acetone | ethanol"],
  ["-word", "leave out", "sodium -solution"],
  ["^  $", "start / end of a field", "^UN1203$"],
];
export const SEARCH_TIPS_TITLE = 'Wildcards: * any characters, ? one character, # one digit, "…" exact phrase, a | b either, -word leave out, ^ start, $ end';

/** The hover text for a search box: the wildcards, then the fields it can search by. */
export const searchTitle = (scopes) =>
  scopes?.length ? `${SEARCH_TIPS_TITLE}\nFields: ${scopes.map((sc) => `${sc.key}: (${sc.label}) e.g. ${sc.example}`).join("; ")}` : SEARCH_TIPS_TITLE;
