import fs from "fs";
import path from "path";
import { compileQuery, ftsGroups, globGroups, hasOperators, searchList, snippetFor } from "./utils/wildcard";
import { searchItems } from "./utils/hazard";
import { loadDodaacDb, searchDodaacs } from "./utils/dodaac";

const items = [
  { un: "UN1203", name: "Gasoline", hazardClass: "3" },
  { un: "UN1090", name: "Acetone", hazardClass: "3" },
  { un: "UN1170", name: "Ethanol solution", hazardClass: "3" },
  { un: "UN1824", name: "Sodium hydroxide solution", hazardClass: "8" },
  { un: "UN1823", name: "Sodium hydroxide, solid", hazardClass: "8" },
  { un: "UN1005", name: "Ammonia, anhydrous", hazardClass: "2.2" },
];
const names = (list) => list.map((i) => i.name);

describe("wildcard syntax", () => {
  test("plain text is unchanged: found as typed, prefix matches first", () => {
    expect(hasOperators("sodium hydroxide")).toBe(false);
    expect(names(searchItems(items, "hydroxide sol"))).toEqual(["Sodium hydroxide solution"]);
    expect(names(searchItems(items, "sodium"))).toEqual(["Sodium hydroxide solution", "Sodium hydroxide, solid"]);
    expect(names(searchItems(items, "solution hydroxide"))).toEqual([]); // plain: as typed
    expect(names(searchItems(items, "1203"))).toEqual(["Gasoline"]);
    expect(searchItems(items, "  ")).toEqual([]);
  });

  test("* ? # match any characters, one character, one digit", () => {
    expect(names(searchItems(items, "acet*ne"))).toEqual(["Acetone"]);
    expect(names(searchItems(items, "*anol"))).toEqual(["Ethanol solution"]);
    expect(names(searchItems(items, "UN18?4"))).toEqual(["Sodium hydroxide solution"]);
    expect(names(searchItems(items, "UN10##"))).toEqual(["Acetone", "Ammonia, anhydrous"]);
    expect(names(searchItems(items, "UN1#0#"))).toEqual(["Gasoline", "Ammonia, anhydrous"]);
  });

  test('"…" whole words / exact phrase; separate words in any order once an operator is used', () => {
    expect(names(searchItems(items, '"solid"'))).toEqual(["Sodium hydroxide, solid"]);
    expect(names(searchItems(items, '"sol"'))).toEqual([]);
    expect(names(searchItems(items, '"hydroxide solution"'))).toEqual(["Sodium hydroxide solution"]);
    expect(names(searchItems(items, 'solution "sodium"'))).toEqual(["Sodium hydroxide solution"]);
  });

  test("| and OR, -exclusions, ^ and $ anchors", () => {
    expect(names(searchItems(items, "acetone | gasoline"))).toEqual(["Gasoline", "Acetone"]);
    expect(names(searchItems(items, "acetone OR ammonia"))).toEqual(["Acetone", "Ammonia, anhydrous"]);
    expect(names(searchItems(items, "sodium -solution"))).toEqual(["Sodium hydroxide, solid"]);
    expect(names(searchItems(items, "^1090$"))).toEqual(["Acetone"]);
    expect(names(searchItems(items, "^solution"))).toEqual([]);
    expect(names(searchItems(items, "solution$"))).toEqual(["Ethanol solution", "Sodium hydroxide solution"]);
    // a hyphen inside a word is text, not an exclusion
    expect(compileQuery("1,1-dichloroethane").plain).toBe(true);
  });

  test("searchList, snippets, and the SQL helpers", () => {
    expect(searchList(["alpha", "beta", "alphabet"], "*bet", (x) => x)).toEqual(["beta", "alphabet"]);
    expect(snippetFor("Each flammable liquid must be packed", compileQuery('"flammable liquid"'))).toBe("Each [[flammable liquid]] must be packed");
    expect(ftsGroups(compileQuery("lith* -button | *chloride"))).toEqual(["lith*", null]);
    expect(globGroups(compileQuery("^FB20#9 -hill"))).toEqual([{ pos: [{ scope: null, glob: "FB20[0-9]9*" }], neg: [{ scope: null, glob: "*HILL*" }] }]);
  });
});

describe("wildcards in the databases", () => {
  const ROOT = path.join(__dirname, "..");
  const sql = () => require("sql.js")({ wasmBinary: fs.readFileSync(path.join(ROOT, "node_modules/sql.js/dist/sql-wasm.wasm")) });
  const open = (file) => sql().then((SQL) => new SQL.Database(new Uint8Array(fs.readFileSync(path.join(ROOT, "public/data", file)))));

  test("DoDAAC search: code patterns, words in any field, exclusions", async () => {
    const fetchImpl = async () => {
      const buf = fs.readFileSync(path.join(ROOT, "public/data/DODAACs.sqlite"));
      return { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
    };
    const db = await loadDodaacDb({ initSqlJs: sql, fetchImpl });
    const found = searchDodaacs(db, "FB20#9", 25);
    expect(found.map((a) => a.dodaac)).toContain("FB2029");
    // the code or the name (FB0FGE is "FB2029 OO ALC …") fits the pattern; code matches first
    expect(found.every((a) => /FB20\d9/.test(`${a.dodaac} ${a.name}`))).toBe(true);
    expect(found[0].codeMatch).toBe(true);
    const lrs = searchDodaacs(db, '"773 LRS" JBER', 10);
    expect(lrs.map((a) => a.dodaac)).toContain("FA5030");
    expect(searchDodaacs(db, "FA5030 -JBER", 10)).toEqual([]);
    // either code; codes that are a match themselves come first (FB0FGE's name contains FB2029)
    expect(searchDodaacs(db, "FA5030 | FB2029", 10).map((a) => a.dodaac)).toEqual(["FA5030", "FB2029", "FB0FGE"]);
  });

  test("49 CFR full text: prefix wildcards, phrases, leading wildcards", async () => {
    const { searchCfr } = require("./utils/cfrdb");
    const db = await open("49CFR.sqlite");
    const r = searchCfr(db, "overpack* -lithium", { limit: 5, part: "173" });
    expect(r.total).toBeGreaterThan(0);
    expect(r.rows[0].snippet).toMatch(/\[\[overpack/i);
    expect(r.rows.every((x) => x.section.startsWith("173."))).toBe(true);
    const phrase = searchCfr(db, '"state of charge"', { limit: 3 });
    expect(phrase.total).toBeGreaterThan(0);
    expect(searchCfr(db, "*chloride", { limit: 3, part: "172" }).total).toBeGreaterThan(0);
  });

  test("AFMAN full text: wildcards and OR", async () => {
    const { searchAfman } = require("./utils/afmandb");
    const db = await open("AFMAN24-604.sqlite");
    const r = searchAfman(db, "overpack* | HMMWV", { limit: 5 });
    expect(r.total).toBeGreaterThan(0);
    expect(r.rows[0].snippet).toMatch(/\[\[/);
  });
});

describe("field searches (field:value), different for each search box", () => {
  const { ITEM_SCOPES, itemFields, DODAAC_SCOPES, RULE_SCOPES, ruleFields, GLOSSARY_SCOPES, glossaryFields } = require("./utils/searchScopes");
  const full = [
    { un: "UN1203", name: "Gasoline", hazardClass: "3", pg: "II", provisionCodes: ["144", "B1", "IB2"], labels: ["3"], symbols: "" },
    { un: "UN1005", name: "Ammonia, anhydrous", hazardClass: "2.2", pg: "", provisionCodes: ["4", "T50"], labels: ["2.2"], subsidiaryHazards: [], symbols: "" },
    { un: "UN1017", name: "Chlorine", hazardClass: "2.3", pg: "", provisionCodes: ["2", "B9"], labels: ["2.3", "5.1", "8"], subsidiaryHazards: ["5.1", "8"], symbols: "" },
    { un: "UN1824", name: "Sodium hydroxide solution", hazardClass: "8", pg: "III", provisionCodes: ["IB3", "T7"], labels: ["8"], symbols: "" },
    { un: "UN1993", name: "Flammable liquids, n.o.s.", hazardClass: "3", pg: "III", provisionCodes: ["B1", "IB3"], labels: ["3"], symbols: "G" },
  ];
  const find = (q) => searchItems(full, q, { limit: 50 }).map((i) => i.un);

  test("items: un: class: sub: pg: sp: sym: name:", () => {
    expect(find("class:2.*")).toEqual(["UN1005", "UN1017"]);
    expect(find("class:3")).toEqual(["UN1203", "UN1993"]); // exact: not 2.3
    expect(find("pg:II")).toEqual(["UN1203"]); // exact: not III
    expect(find("sp:IB3")).toEqual(["UN1824", "UN1993"]);
    expect(find("sp:IB#")).toEqual(["UN1203", "UN1824", "UN1993"]);
    expect(find("sub:8 class:2.3")).toEqual(["UN1017"]);
    expect(find("un:10##")).toEqual(["UN1005", "UN1017"]);
    expect(find("un:1203")).toEqual(["UN1203"]); // with or without the UN prefix
    expect(find("sym:G")).toEqual(["UN1993"]);
    expect(find('name:"liquids" -pg:II')).toEqual(["UN1993"]);
    expect(find("class:3 | class:8")).toEqual(["UN1203", "UN1824", "UN1993"]);
    expect(find("class:3 -sp:144")).toEqual(["UN1993"]);
    expect(find("id:1824")).toEqual(["UN1824"]); // alias
    // a field another box has isn't a field here: "dodaac:" is just text
    expect(compileQuery("dodaac:WC*", ITEM_SCOPES).groups[0][0].scope).toBeNull();
    expect(itemFields(full[2]).sub).toEqual(expect.arrayContaining(["5.1", "8"]));
  });

  test("glossary and rulemakings have their own fields", () => {
    const m = compileQuery("type:acronym term:HAZ*", GLOSSARY_SCOPES);
    expect(m.test(glossaryFields({ term: "HAZMAT", text: "Hazardous materials" }, "acronym"))).toBe(true);
    expect(m.test(glossaryFields({ term: "HAZMAT", text: "Hazardous materials" }, "definition"))).toBe(false);
    const rule = { number: "2026-19741", title: "Incorporation of ASME Code Section XII", published: "2026-09-28", parts: ["107", "173"], dockets: ["Docket No. PHMSA-2010-0019 (HM-241)"] };
    expect(compileQuery("year:2026 part:173", RULE_SCOPES).test(ruleFields(rule))).toBe(true);
    expect(compileQuery("part:17", RULE_SCOPES).test(ruleFields(rule))).toBe(false);
    expect(compileQuery("docket:*HM-241*", RULE_SCOPES).test(ruleFields(rule))).toBe(true);
    expect(compileQuery("fr:2025-*", RULE_SCOPES).test(ruleFields(rule))).toBe(false);
    expect(DODAAC_SCOPES.map((s) => s.key)).toContain("dodaac");
  });
});

describe("field searches in the databases", () => {
  const ROOT = path.join(__dirname, "..");
  const sql = () => require("sql.js")({ wasmBinary: fs.readFileSync(path.join(ROOT, "node_modules/sql.js/dist/sql-wasm.wasm")) });
  const open = (file) => sql().then((SQL) => new SQL.Database(new Uint8Array(fs.readFileSync(path.join(ROOT, "public/data", file)))));

  test("DoDAAC: dodaac:WC*, state:, apoe:, unit:, zip:", async () => {
    const db = await open("DODAACs.sqlite");
    const wc = searchDodaacs(db, "dodaac:WC*", 10);
    expect(wc.length).toBeGreaterThan(0);
    expect(wc.every((a) => a.dodaac.startsWith("WC"))).toBe(true);
    const ak = searchDodaacs(db, "state:AK unit:*LRS*", 25);
    expect(ak.map((a) => a.dodaac)).toContain("FA5030");
    expect(ak.every((a) => a.state === "AK")).toBe(true);
    expect(searchDodaacs(db, "apoe:EDF", 25).map((a) => a.dodaac)).toContain("FA5030");
    expect(searchDodaacs(db, "zip:99506", 25).every((a) => a.zip.startsWith("99506"))).toBe(true);
    expect(searchDodaacs(db, "dodaac:FA5030 -state:AK", 5)).toEqual([]);
  });

  test("49 CFR: section:, part:, title:, text:", async () => {
    const { searchCfr } = require("./utils/cfrdb");
    const db = await open("49CFR.sqlite");
    const r = searchCfr(db, "section:173.2## text:overpack*", { limit: 50 });
    expect(r.total).toBeGreaterThan(0);
    expect(r.rows.every((x) => /^173\.2\d\d$/.test(x.section))).toBe(true);
    const p = searchCfr(db, "part:175 lithium*", { limit: 50 });
    expect(p.total).toBeGreaterThan(0);
    expect(p.rows.every((x) => x.section.startsWith("175."))).toBe(true);
  });

  test("AFMAN: kind:, att:, ref:", async () => {
    const { searchAfman } = require("./utils/afmandb");
    const db = await open("AFMAN24-604.sqlite");
    const t = searchAfman(db, "kind:table att:19", { limit: 50 });
    expect(t.total).toBeGreaterThan(0);
    expect(t.rows.every((x) => x.kind === "table" && /^A19\./.test(x.ref))).toBe(true);
    const sp = searchAfman(db, "kind:sp aerosol*", { limit: 50 });
    expect(sp.rows.every((x) => x.kind === "special_provision")).toBe(true);
  });
});

describe("search dropdown paging: 20% of the matches per page, 10 to 50", () => {
  const { pageSizeFor, pageOf, paginate } = require("./utils/paging");

  test("page size and pages", () => {
    expect(pageSizeFor(0)).toBe(10);
    expect(pageSizeFor(30)).toBe(10);
    expect(pageSizeFor(150)).toBe(30);
    expect(pageSizeFor(5000)).toBe(50);
    expect(pageOf(150, 2)).toMatchObject({ page: 2, pages: 5, size: 30, from: 31, to: 60 });
    expect(pageOf(1234, 99)).toMatchObject({ page: 25, pages: 25, from: 1201, to: 1234 }); // clamped
    const p = paginate(Array.from({ length: 23 }, (_, i) => i), 3);
    expect(p).toMatchObject({ size: 10, pages: 3, from: 21, to: 23 });
    expect(p.rows).toEqual([20, 21, 22]);
  });

  test("DoDAAC search counts every match and pages through them", async () => {
    const { countDodaacs } = require("./utils/dodaac");
    const ROOT = path.join(__dirname, "..");
    const SQL = await require("sql.js")({ wasmBinary: fs.readFileSync(path.join(ROOT, "node_modules/sql.js/dist/sql-wasm.wasm")) });
    const db = new SQL.Database(new Uint8Array(fs.readFileSync(path.join(ROOT, "public/data/DODAACs.sqlite"))));
    const total = countDodaacs(db, "FB");
    expect(total).toBeGreaterThan(100);
    const { size, pages } = pageOf(total, 1);
    expect(size).toBe(50);
    const first = searchDodaacs(db, "FB", size, 0).map((a) => a.dodaac);
    const second = searchDodaacs(db, "FB", size, size).map((a) => a.dodaac);
    expect(first).toHaveLength(50);
    expect(second.some((c) => first.includes(c))).toBe(false);
    expect(searchDodaacs(db, "FB", size, (pages - 1) * size).length).toBe(total - (pages - 1) * size);
    expect(countDodaacs(db, "dodaac:FB20#9")).toBe(searchDodaacs(db, "dodaac:FB20#9", 200).length);
  });
});
