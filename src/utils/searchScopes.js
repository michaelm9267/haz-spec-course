// The fields each search box can search by: type field:value (dodaac:WC*, class:2.*, -state:AK).
// The wildcards of utils/wildcard.js work inside the value.
//
// A scope is { key, aliases, label, example, match, text, rewrite }:
//   match "exact"  — the value must be the whole field (codes, classes, states); use * for more
//   match "prefix" — the field must start with it (ZIP codes)
//   text           — a field of running text: its matches are highlighted and full-text search uses it
//   rewrite(v)     — turns the typed value into the pattern (att:14 → A14.*)
// Each search passes the record's fields as an object with the same keys, plus `default`
// (what a word without a field searches).

// ---------- hazardous materials (header search, item and gas pickers, Item Table) ----------
export const ITEM_SCOPES = [
  { key: "un", aliases: ["id"], label: "UN/ID number", example: "un:10##", match: "exact" },
  { key: "name", aliases: ["psn"], label: "proper shipping name", example: "name:*acid*" },
  { key: "class", aliases: ["div", "division"], label: "hazard class or division", example: "class:2.*", match: "exact" },
  { key: "sub", aliases: ["label", "labels"], label: "subsidiary hazard / label", example: "sub:6.1", match: "exact" },
  { key: "pg", aliases: [], label: "packing group", example: "pg:II", match: "exact" },
  { key: "sp", aliases: ["provision"], label: "special provision", example: "sp:A#", match: "exact" },
  { key: "sym", aliases: ["symbol"], label: "column 1 symbol", example: "sym:G" },
];

/** An item's fields. `wide`: a word without a field also looks at the class and labels (table filter). */
export const itemFields = (i, wide = false) => {
  const un = i.un || "";
  const bare = un.replace(/^(un|na|id)/i, "");
  const sub = [...(i.labels || []), ...(i.subsidiaryClasses || []), ...(i.subsidiaryHazards || [])];
  return {
    default: wide ? [un, bare, i.name, i.hazardClass || "", ...sub] : [un, bare, i.name],
    un: [un, bare],
    name: i.name,
    class: i.hazardClass || "",
    sub,
    pg: i.pg || "",
    sp: i.provisionCodes || [],
    sym: i.symbols || "",
  };
};

// ---------- table tabs ----------
export const PROVISION_SCOPES = [
  { key: "code", aliases: ["sp"], label: "provision code", example: "code:IB#", match: "exact" },
  { key: "text", aliases: [], label: "its wording", example: "text:aerosol*", text: true },
];
export const provisionFields = (r) => ({ default: [r.code || "", r.details || ""], code: r.code || "", text: r.details || "" });

export const SUBSTANCE_SCOPES = [
  { key: "name", aliases: ["substance"], label: "substance", example: "name:*chlor*" },
  { key: "rq", aliases: ["lbs"], label: "RQ in pounds", example: "rq:1", match: "exact" },
  { key: "kg", aliases: [], label: "RQ in kilograms", example: "kg:0.454", match: "exact" },
];
export const substanceFields = (r) => ({ default: [r.substance], name: r.substance, rq: String(r.lbs ?? ""), kg: String(r.kg ?? "") });

export const RADIONUCLIDE_SCOPES = [
  { key: "name", aliases: ["nuclide"], label: "radionuclide", example: "name:uranium*" },
  { key: "z", aliases: ["atomic"], label: "atomic number", example: "z:92", match: "exact" },
  { key: "rq", aliases: ["ci"], label: "RQ in curies", example: "rq:0.1", match: "exact" },
];
export const radionuclideFields = (r) => ({ default: [r.radionuclide], name: r.radionuclide, z: String(r.atomicNumber ?? ""), rq: String(r.rqCi ?? "") });

export const MARINE_SCOPES = [
  { key: "name", aliases: [], label: "marine pollutant", example: "name:*phenol*" },
  { key: "severe", aliases: ["pp"], label: "severe marine pollutant (yes/no)", example: "severe:yes", match: "exact" },
];
export const marineFields = (r) => ({ default: [r.name], name: r.name, severe: r.severe ? "yes" : "no" });

// ---------- DoDAAC search ----------
export const DODAAC_SCOPES = [
  { key: "dodaac", aliases: ["code"], label: "DoDAAC", example: "dodaac:WC*", match: "exact" },
  { key: "unit", aliases: ["name", "org"], label: "unit / organization", example: "unit:*LRS*" },
  { key: "base", aliases: ["city"], label: "base or city", example: "base:HILL*" },
  { key: "state", aliases: ["st"], label: "state", example: "state:AK", match: "exact" },
  { key: "zip", aliases: [], label: "ZIP code", example: "zip:995*", match: "prefix" },
  { key: "country", aliases: [], label: "country code", example: "country:JP", match: "exact" },
  { key: "apoe", aliases: ["port"], label: "aerial port of embarkation", example: "apoe:EDF", match: "exact" },
  { key: "apod", aliases: [], label: "aerial port of debarkation", example: "apod:RMS", match: "exact" },
  { key: "icao", aliases: [], label: "ICAO airport code", example: "icao:PAED", match: "exact" },
  { key: "addr", aliases: ["street"], label: "street address", example: "addr:*FINLETTER*" },
];
/** DoDAAC database columns behind each field (searched upper-cased with GLOB). */
export const DODAAC_COLUMNS = {
  dodaac: ["DODAAC_ID"],
  unit: ["ORGN_NAME"],
  base: ["ORGN_CITY"],
  state: ["ORGN_STATE"],
  zip: ["ORGN_ZIP"],
  country: ["ORGN_COUNTRY"],
  apoe: ["APOE"],
  apod: ["APOD"],
  icao: ["ICAO"],
  addr: ["ORGN_ADDRESS_1", "ORGN_ADDRESS_2"],
};
const col = (r, c) => (r[c] == null ? "" : String(r[c]).replace(/\s+/g, " ").trim());
/** A DoDAAC database row's fields; a word without a field looks at the code, unit, city and ZIP. */
export const dodaacRowFields = (r) => {
  const f = Object.fromEntries(Object.entries(DODAAC_COLUMNS).map(([k, cols]) => [k, cols.map((c) => col(r, c))]));
  return { ...f, default: [col(r, "DODAAC_ID"), col(r, "ORGN_NAME"), col(r, "ORGN_CITY"), col(r, "ORGN_ZIP")] };
};

/** A DoDAAC address (from lookupDodaac / searchDodaacs) as search fields. */
export const dodaacAddressFields = (a) => ({
  default: [a.dodaac, a.name, a.city, a.zip],
  dodaac: a.dodaac,
  unit: a.name,
  base: a.city,
  state: a.state || "",
  zip: a.zip || "",
  country: a.country || "",
  apoe: a.apoe || "",
  apod: a.apod || "",
  icao: a.icao || "",
  addr: [a.line1 || "", a.line2 || ""],
});

// ---------- 49 CFR text search ----------
export const CFR_SCOPES = [
  { key: "section", aliases: ["sec"], label: "section number", example: "section:173.2##", match: "exact" },
  { key: "part", aliases: [], label: "part", example: "part:175", match: "exact" },
  { key: "title", aliases: ["heading"], label: "section heading", example: "title:*aircraft*" },
  { key: "text", aliases: [], label: "the paragraph's text", example: "text:overpack*", text: true },
];
export const cfrFields = (r) => ({
  default: [r.text, `${r.section}${r.path}`],
  section: r.section,
  part: String(r.section).split(".")[0],
  title: r.title || "",
  text: r.text,
});

// ---------- AFMAN 24-604 search ----------
const AFMAN_KINDS = { para: "paragraph", sp: "special_provision", def: "definition", acr: "acronym" };
export const AFMAN_SCOPES = [
  { key: "kind", aliases: ["type", "in"], label: "paragraph, table, figure, sp, item, def, acr, index", example: "kind:table", match: "exact", rewrite: (v) => AFMAN_KINDS[v.toLowerCase()] || v },
  { key: "ref", aliases: ["para"], label: "reference number", example: "ref:A3.3.*", match: "exact" },
  { key: "att", aliases: ["attachment"], label: "attachment number", example: "att:14", match: "exact", field: "ref", rewrite: (v) => `A${v.replace(/^A/i, "")}.*` },
  { key: "ch", aliases: ["chapter"], label: "chapter number", example: "ch:2", match: "exact", field: "ref", rewrite: (v) => `${v}.*` },
  { key: "title", aliases: [], label: "title", example: "title:*overpack*" },
  { key: "text", aliases: [], label: "text", example: "text:lithium*", text: true },
];
export const afmanFields = (r) => ({ default: [r.title, r.text, r.ref], kind: r.kind, ref: r.ref, title: r.title, text: r.text });

// ---------- AFMAN glossary ----------
export const GLOSSARY_SCOPES = [
  { key: "term", aliases: ["acronym"], label: "term or acronym", example: "term:HAZ*" },
  { key: "def", aliases: ["meaning"], label: "definition or expansion", example: "def:*explosive*", text: true },
  { key: "type", aliases: [], label: "definition or acronym", example: "type:acronym", match: "exact" },
];
export const glossaryFields = (d, type) => ({ default: [d.term, d.text], term: d.term, def: d.text, type });

// ---------- 49 CFR rulemakings ----------
export const RULE_SCOPES = [
  { key: "docket", aliases: ["hm"], label: "docket", example: "docket:*HM-215*" },
  { key: "part", aliases: [], label: "part amended", example: "part:175", match: "exact" },
  { key: "title", aliases: [], label: "title", example: "title:*lithium*" },
  { key: "year", aliases: [], label: "year published", example: "year:2024", match: "exact" },
  { key: "fr", aliases: ["number"], label: "Federal Register document number", example: "fr:2026-*", match: "exact" },
];
export const ruleFields = (r) => ({
  default: [r.title, r.number, ...r.dockets, ...r.parts.map(String)],
  docket: r.dockets,
  part: r.parts.map(String),
  title: r.title,
  year: String(r.published || "").slice(0, 4),
  fr: r.number,
});
