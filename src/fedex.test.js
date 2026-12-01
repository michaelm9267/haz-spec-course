import cfr from "./regulations/cfr";
import iata from "./regulations/iata";
import { blankDeclaration, checkDeclaration, newLine } from "./utils/declaration";
import { fedexChecks, fedexGround, fedexService } from "./utils/fedex";
import { newPackage, packagingPlan, withPackages } from "./utils/packaging";

let C;
let I;
beforeAll(async () => {
  C = await cfr.load();
  I = await iata.load();
});

const find = (data, un, pg, pred = () => true) => data.items.find((i) => i.un === un && (pg === undefined || i.pg === pg) && pred(i));
const decl = (items, o = {}) => ({
  ...blankDeclaration("cfr"),
  shipper: "Shipper",
  consignee: "Consignee",
  emergencyPhone: "800-555-0100",
  signatory: "J. Smith",
  lines: items.map((i) => ({ ...newLine(i, "cfr"), quantity: "1", unit: "kg" })),
  ...o,
});
const fedexIssues = (d, data = C, reg = "cfr") => checkDeclaration(d, data.items, reg).filter((i) => /FedEx/.test(i.text));

describe("FedEx Ground table (column 9)", () => {
  test("lookups by ID number, packing group and class", () => {
    expect(fedexGround(find(C, "UN1017"))?.code).toBe("notAccepted"); // chlorine
    expect(fedexGround(find(C, "UN1702", "II"))?.code).toBe("sp13"); // 6.1 PG II
    expect(fedexGround(find(C, "UN0012"))?.code).toBe("exNumber"); // small arms cartridges
    expect(fedexGround(find(C, "UN1090", "II"))).toBeNull(); // acetone: no restriction
  });

  test("Methanol: the domestic (D) entry needs the domestic option", () => {
    const d = find(C, "UN1230", "II", (i) => i.symbols.includes("D"));
    const other = find(C, "UN1230", "II", (i) => !i.symbols.includes("D"));
    expect(fedexGround(d)?.code).toBe("domesticOption");
    expect(fedexGround(other)?.code).toBe("sp13");
  });

  test("per-package and limited quantity conditions", () => {
    const sodium = find(C, "UN1428", "I");
    expect(fedexChecks(sodium, "ground", { kgPerPackage: 4 }).some((c) => c.level === "error")).toBe(false);
    expect(fedexChecks(sodium, "ground", { kgPerPackage: 5 }).some((c) => c.level === "error" && /4\.54 kg/.test(c.text))).toBe(true);
    const lqOnly = find(C, "UN3476");
    expect(fedexChecks(lqOnly, "ground", { limitedQuantity: false }).some((c) => c.level === "error")).toBe(true);
    expect(fedexChecks(lqOnly, "ground", { limitedQuantity: true }).some((c) => c.level === "error")).toBe(false);
  });
});

describe("service by regulation and mode", () => {
  test("highway is FedEx Ground, air and IATA are FedEx Express, rail/vessel none", () => {
    expect(fedexService("cfr", "highway")).toBe("ground");
    expect(fedexService("cfr", "airPax")).toBe("express");
    expect(fedexService("iata", "airCao")).toBe("express");
    expect(fedexService("cfr", "rail")).toBeNull();
  });
});

describe("Shipper's declaration with FedEx shipment ticked", () => {
  test("49 CFR highway: FedEx Ground refusals are errors; nothing without the box", () => {
    const d = decl([find(C, "UN1017")]);
    expect(fedexIssues(d)).toEqual([]);
    const issues = fedexIssues({ ...d, fedex: true });
    expect(issues.some((i) => i.level === "error" && /FedEx Ground: Not accepted/.test(i.text))).toBe(true);
  });

  test("49 CFR by air: FedEx Express variations instead", () => {
    const issues = fedexIssues(decl([find(C, "UN1001")], { mode: "airCao", fedex: true }));
    expect(issues.some((i) => /FedEx Express: FX-04/.test(i.text))).toBe(true);
    expect(issues.some((i) => /FX-18/.test(i.text))).toBe(true);
  });

  test("rail: one warning that FedEx doesn't carry it", () => {
    const issues = fedexIssues(decl([find(C, "UN1090", "II"), find(C, "UN1203", "II")], { mode: "rail", fedex: true }));
    expect(issues).toHaveLength(1);
    expect(issues[0].text).toMatch(/doesn't move rail or vessel/);
  });

  test("AFMAN never gets FedEx checks", () => {
    const d = { ...decl([find(C, "UN1017")]), fedex: true };
    expect(fedexIssues(d, C, "afman")).toEqual([]);
  });
});

describe("Packaging guide with FedEx shipment ticked", () => {
  const pkg = (item, o = {}) => ({ ...newPackage(item), innerQty: "5", ...o });

  test("FedEx Ground warnings for the package, kept apart from the regulation's", () => {
    const sodium = find(C, "UN1428", "I");
    const plan = packagingPlan(sodium, pkg(sodium, { unit: "kg" }), { regKey: "cfr", mode: "highway", fedex: true });
    expect(plan.fedex.some((c) => c.level === "error" && /4\.54 kg/.test(c.text))).toBe(true);
    expect(plan.warnings.join(" ")).not.toMatch(/FedEx/);
    expect(packagingPlan(sodium, pkg(sodium), { regKey: "cfr", mode: "highway" }).fedex).toEqual([]);
  });

  test("IATA: FedEx Express variations", () => {
    const acetylene = find(I, "UN1001");
    const plan = packagingPlan(acetylene, pkg(acetylene), { regKey: "iata", mode: "airCao", fedex: true });
    expect(plan.fedex.some((c) => c.level === "error" && /FX-04/.test(c.text))).toBe(true);
  });

  test("the FedEx setting carries over to the declaration", () => {
    const acetone = find(C, "UN1090", "II");
    const { decl: d } = withPackages(blankDeclaration("cfr"), [pkg(acetone)], C.items, { regKey: "cfr", mode: "highway", fedex: true });
    expect(d.fedex).toBe(true);
  });
});
