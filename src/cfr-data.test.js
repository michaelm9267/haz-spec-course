import { fireEvent, render, screen } from "@testing-library/react";
import App from "./App";
import hmt from "./data-file/cfr/hmt.json";
import meta from "./data-file/cfr/meta.json";
import marine from "./data-file/cfr/marine-pollutants.json";
import rads from "./data-file/cfr/radionuclides.json";
import sectionsIndex from "./data-file/cfr/sections-index.json";
import { cfrHref, pathKey, sectionFile, splitCfrRefs } from "./utils/cfrRefs";
import { fetchSection, loadCfrDb, searchCfr } from "./utils/cfrdb";

let db;
const q = (sql, params = []) => {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
};
beforeAll(async () => {
  db = await loadCfrDb();
});
beforeEach(() => {
  window.location.hash = "";
  global.fetch = window.__STATIC_FETCH__;
});

describe("49 CFR data build", () => {
  test("dates and validation status are recorded", () => {
    expect(meta.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(meta.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(meta.validation).toMatch(/^passed/);
    const metaDb = Object.fromEntries(q("select key, value from meta").map((r) => [r.key, r.value]));
    expect(metaDb.asOf).toBe(meta.asOf);
    expect(q("select count(*) as n from validation where status = 'error'")[0].n).toBe(0);
  });

  test("every part and section in the eCFR structure is imported", () => {
    const parts = q("select part from parts order by part").map((r) => r.part);
    expect(parts).toEqual(["105", "106", "107", "109", "110", "171", "172", "173", "174", "175", "176", "177", "178", "179", "180"]);
    expect(q("select count(*) as n from sections")[0].n).toBe(sectionsIndex.length);
    expect(sectionsIndex.length).toBeGreaterThan(1200);
    expect(q("select status from validation where check_name like 'Every section%'")[0].status).toBe("pass");
  });
});

describe("§ 172.101 Hazardous Materials Table", () => {
  test("the app's JSON and the database hold the same rows, in order, column for column", () => {
    const rows = q("select * from hmt order by id");
    expect(rows).toHaveLength(hmt.length);
    rows.forEach((r, i) => {
      const j = hmt[i];
      expect([r.name, r.un, r.pg, r.hazard_class, r.pkg_nonbulk, r.qty_passenger, r.qty_cargo]).toEqual([j.name, j.un, j.pg, j.hazardClass, j.pkgNonBulk, j.qtyPassenger, j.qtyCargo]);
    });
  });

  test("entries sharing a UN number are all kept (not deduplicated)", () => {
    const flammable = hmt.filter((r) => r.un === "UN1993");
    expect(flammable.map((r) => r.pg)).toEqual(["I", "II", "III"]);
    // different proper shipping names under one UN number
    const names = {};
    hmt.forEach((r) => r.un && (names[r.un] ||= new Set()).add(r.name));
    const shared = Object.values(names).filter((s) => s.size > 1);
    expect(shared.length).toBeGreaterThan(40);
    expect(names.UN1950.size).toBe(5); // aerosols
  });

  test("packing group variants: continuation rows say which fields they repeat from the entry above", () => {
    const cont = q("select * from hmt where continuation = 1 and inherited like '%name%' limit 1")[0];
    expect(cont).toBeTruthy();
    const base = q("select * from hmt where id < ? and continuation = 0 order by id desc limit 1", [cont.id])[0];
    expect(cont.name).toBe(base.name);
    expect(cont.pg).not.toBe(base.pg);
    expect(q("select count(*) as n from hmt where continuation = 1")[0].n).toBeGreaterThan(400);
  });

  test("units and superscripts as published (ml/m³), no broken whitespace from wrapped cells", () => {
    expect(hmt.some((r) => r.name.includes("200 ml/m³"))).toBe(true);
    expect(hmt.some((r) => /\s{2,}|\n/.test(r.name))).toBe(false);
  });

  test("blank, None, Forbidden and No limit stay distinct", () => {
    const exceptions = new Set(hmt.map((r) => r.pkgExceptions));
    expect(exceptions.has("None")).toBe(true);
    expect(exceptions.has("")).toBe(true);
    const pax = new Set(hmt.map((r) => r.qtyPassenger));
    ["Forbidden", "No limit", ""].forEach((v) => expect(pax.has(v)).toBe(true));
  });

  test("every special provision code is defined in § 172.102, except IP16 (not defined in the eCFR text)", () => {
    const undefinedCodes = q("select distinct code from hmt_special_provisions where defined = 0").map((r) => r.code);
    expect(undefinedCodes).toEqual(["IP16"]);
  });

  test("every column 8 packaging reference resolves to its § 173 section", () => {
    expect(q("select count(*) as n from packaging_refs where section != '' and resolved = 0")[0].n).toBe(0);
    const acetone = q("select p.col, p.section, p.section_title from packaging_refs p join hmt h on h.id = p.hmt_id where h.un = 'UN1090' order by p.col");
    expect(acetone.map((r) => r.section)).toEqual(["173.150", "173.202", "173.242"]);
    expect(acetone[1].section_title).toMatch(/Non-bulk packagings for liquid hazardous materials in Packing Group II/);
  });

  test("radionuclides (40 CFR 302.4 Appendix B) and Appendix B (marine pollutants) are imported", () => {
    expect(rads.find((r) => r.radionuclide === "Actinium-225")).toMatchObject({ atomicNumber: "89", rqCi: "1", rqTBq: ".037" });
    expect(marine.length).toBeGreaterThan(400);
    expect(marine.some((m) => m.severe)).toBe(true);
  });
});

describe("Regulatory text", () => {
  test("paragraph hierarchy: (f)(2)(i)(A) in § 173.27", async () => {
    const s = await fetchSection("173.27");
    const paths = s.blocks.filter((b) => b.k === "p").map((b) => b.path);
    expect(paths).toEqual(expect.arrayContaining(["(f)(2)(i)(A)", "(f)(2)(i)(G)", "(f)(2)(vii)", "(i)"]));
    expect(s.title).toBe("General requirements for transportation by aircraft");
  });

  test("tables keep their caption, header and rows; footnotes are kept", async () => {
    const s = await fetchSection("173.27");
    expect(s.tables.length).toBeGreaterThan(0);
    expect(s.tables[0].rows.length).toBeGreaterThan(3);
    expect(q("select count(*) as n from footnotes")[0].n).toBeGreaterThan(0);
  });

  test("cross-references: cited sections are linked both ways; bare numbers aren't references", async () => {
    const s = await fetchSection("173.202");
    expect(s.cites).toContain("172.101");
    const hmtSec = await fetchSection("172.101");
    expect(hmtSec.citedBy.length).toBeGreaterThan(50);
    expect(q("select count(*) as n from cross_refs where to_section in ('110.2', '172.4')")[0].n).toBe(0);
  });

  test("sections whose text is only the heading keep it (§ 179.100-1)", async () => {
    const s = await fetchSection("179.100-1");
    expect(q("select text from sections where number = '179.100-1'")[0].text).toMatch(/shall comply/);
    expect(s.heading).toMatch(/shall comply with the requirements/);
  });

  test("amendment history and Federal Register rules", () => {
    expect(q("select count(*) as n from section_versions")[0].n).toBeGreaterThan(1000);
    expect(q("select count(*) as n from fr_rules")[0].n).toBeGreaterThan(50);
    expect(q("select last_amended from sections where number = '172.101'")[0].last_amended).toMatch(/^\d{4}-/);
  });

  test("full-text search by paragraph, with a part filter", () => {
    const r = searchCfr(db, "overpack", { limit: 5 });
    expect(r.total).toBeGreaterThan(20);
    expect(r.rows[0].snippet).toMatch(/\[\[/);
    const p175 = searchCfr(db, "overpack", { part: "175" });
    expect(p175.rows.every((x) => x.section.startsWith("175."))).toBe(true);
    expect(searchCfr(db, '"); drop table sections; --').total).toBe(0);
  });
});

describe("49 CFR references in text", () => {
  test("cited sections only, with paragraphs", () => {
    const parts = splitCfrRefs("See §§ 173.24 and 173.24a, § 172.101(c)(11), 49 CFR 175.75 and a 50 kg (110.2 lbs.) package.");
    expect(parts.filter((p) => p.section).map((p) => `${p.section}${p.path}`)).toEqual(["173.24", "173.24a", "172.101(c)(11)", "175.75"]);
    expect(parts.map((p) => p.text).join("")).toBe("See §§ 173.24 and 173.24a, § 172.101(c)(11), 49 CFR 175.75 and a 50 kg (110.2 lbs.) package.");
    expect(splitCfrRefs("§§ 178.356-2, 178.358-2.").filter((p) => p.section).map((p) => p.section)).toEqual(["178.356-2", "178.358-2"]);
  });

  test("addresses", () => {
    expect(cfrHref("173.27", "(f)(2)(i)")).toBe("/49cfr/173.27?p=f-2-i");
    expect(pathKey("(c)(11)")).toBe("c-11");
    expect(sectionFile("Appendix A to Part 172")).toBe("appendix-a-to-part-172");
  });
});

describe("49 CFR library pages", () => {
  test("a section page shows the text, highlights the paragraph and links cited sections", async () => {
    window.location.hash = "#/49cfr/173.202?p=c";
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: /§ 173.202 Non-bulk packagings/ })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "§ 172.101" })[0]).toHaveAttribute("href", "#/49cfr/172.101");
    expect(document.querySelector(".cfr-hit").textContent).toMatch(/^\(c\) Except for transportation by passenger aircraft/);
    expect(screen.getByText(/Used by the Hazardous Materials Table/)).toBeInTheDocument();
  });

  test("a section that isn't in the library says so", async () => {
    window.location.hash = "#/49cfr/173.999";
    render(<App />);
    expect(await screen.findByText(/isn't in HazRef's 49 CFR library/)).toBeInTheDocument();
  });

  test("library contents and data status", async () => {
    window.location.hash = "#/49cfr";
    render(<App />);
    expect(await screen.findByText("Part 173")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Data status" }));
    expect(await screen.findByText(/IP16/)).toBeInTheDocument();
  });

  test("library search", async () => {
    window.location.hash = "#/49cfr?tab=search&cq=overpack";
    render(<App />);
    expect(await screen.findByText(/paragraphs match “overpack”/)).toBeInTheDocument();
  });
});

describe("Audit: hand-coded rules against the extracted official tables", () => {
  const extracted = (section, caption) => JSON.parse(q("select data from section_tables where section = ? and caption like ?", [section, `${caption}%`])[0].data);

  test("§ 177.848 Segregation Table: every cell matches", () => {
    const { T177 } = require("./utils/compatibility").CFR_SEGREGATION_TABLES;
    const t = extracted("177.848", "Segregation Table");
    const cols = ["1.1", "1.3", "1.4", "1.5", "1.6", "2.1", "2.2", "2.3A", "2.3B", "3", "4.1", "4.2", "4.3", "5.1", "5.2", "6.1A", "7", "8L"];
    const mismatches = [];
    t.rows.forEach((r, i) => {
      const row = cols[i];
      r.slice(3).forEach((cell, j) => {
        const official = cell.t.trim();
        const coded = T177[row]?.[cols[j]] || "";
        if (official !== "*" && official !== coded) mismatches.push(`${row}×${cols[j]}: eCFR “${official}”, HazRef “${coded}”`);
      });
    });
    expect(t.rows).toHaveLength(cols.length);
    expect(mismatches).toEqual([]);
  });

  test("§ 177.848(f) Class 1 compatibility table: every cell matches", () => {
    const { F177 } = require("./utils/compatibility").CFR_SEGREGATION_TABLES;
    const t = extracted("177.848", "Compatibility Table");
    const groups = t.head[0].slice(1);
    const mismatches = [];
    t.rows.forEach((r) => {
      const row = r[0].t.trim();
      r.slice(1).forEach((cell, j) => {
        const official = cell.t.replace(/[()\s]/g, "") || "-";
        const coded = (F177[row]?.[groups[j]] || "").replace(/[()\s]/g, "");
        if (official !== coded && !(official === "-" && coded === "-")) mismatches.push(`${row}×${groups[j]}: eCFR “${cell.t}”, HazRef “${F177[row]?.[groups[j]]}”`);
      });
    });
    expect(mismatches).toEqual([]);
  });

  test("§ 175.78 Segregation Table: every X matches", () => {
    const { T175_X } = require("./utils/compatibility").CFR_SEGREGATION_TABLES;
    const t = extracted("175.78", "Table to Paragraph (b)");
    const key = (s) => ({ "2.2, 2.3": "2.2", "9 see (b)(2)": "9Li" }[s] || s.split(" ")[0]);
    const cols = t.head[1].map(key);
    const mismatches = [];
    t.rows.forEach((r) => {
      const row = key(r[0].t.trim());
      if (row === "1") return; // explosives: Notes 1 and 2, coded as rules
      r.slice(1).forEach((cell, j) => {
        const official = /^X\b/.test(cell.t.trim()); // "X (Note 3)": the note is coded as a rule
        const coded = Boolean(T175_X[row]?.includes(cols[j]) || T175_X[cols[j]]?.includes(row));
        if (cols[j] !== "1" && official !== coded) mismatches.push(`${row}×${cols[j]}: eCFR “${cell.t}”, HazRef ${coded ? "X" : "blank"}`);
      });
    });
    expect(mismatches).toEqual([]);
  });
});

describe("Packaging guide: § 173 section text check", () => {
  const { newPackage, packagingPlan, sectionListsCode } = require("./utils/packaging");
  const acetone = () => {
    const row = hmt.find((r) => r.un === "UN1090");
    return require("./regulations/cfr").normaliseItem(row, 0);
  };

  test("codes listed in § 173.202 by paragraph", () => {
    expect(sectionListsCode("202", "4G").paragraphs).toEqual(["(b)"]);
    expect(sectionListsCode("202", "1A1").paragraphs).toEqual(["(b)", "(c)"]);
    expect(sectionListsCode("202", "5M2").paragraphs).toEqual([]);
    expect(sectionListsCode("None", "4G")).toBeNull();
  });

  test("the plan says where the chosen packaging appears, as a text check — never as an authorization", () => {
    const item = acetone();
    const plan = packagingPlan(item, { ...newPackage(item), container: "4G", innerQty: "1", inners: "4" }, { regKey: "cfr", mode: "highway" });
    expect(plan.notes.join(" ")).toMatch(/4G appears in § 173\.202\(b\)\. That's a check of the extracted regulatory text, not an authorization/);
  });
});
