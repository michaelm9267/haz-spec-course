import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadRegulation } from "./regulations/RegulationContext";
import { newPackage, packagingPlan, specExempt, vermiculiteFor } from "./utils/packaging";
import PackageDrawing from "./components/PackageDrawing";

// Marks and labels that depend on the container or the class: AFMAN Attachments 14 and 15,
// 49 CFR 172.300–172.450 and the § 173 sections.
let A;
let C;
beforeAll(async () => {
  [A, C] = await Promise.all([loadRegulation("afman"), loadRegulation("cfr")]);
});
const find = (data, un, pick = () => true) => data.items.find((i) => i.un === un && pick(i));
const planFor = (data, regKey, item, extra = {}) =>
  packagingPlan(item, { ...newPackage(item), container: "4G", innerQty: "1", inners: "1", ...extra }, { regKey, mode: regKey === "afman" ? "air" : "airCao" });
const keys = (plan) => plan.marks.map((m) => m.key);
const codes = (plan) => plan.labels.map((l) => l.code);

describe("UN specification marks: only on UN specification packaging", () => {
  test.each([
    ["UN1845", "A3.1.1.1.3"],
    ["UN2807", "A3.1.1.1.4"],
    ["UN3373", "A3.1.1.1.9"],
    ["UN2915", "A3.1.1.1.2"],
  ])("AFMAN %s: no UN spec mark (%s)", (un, cite) => {
    const plan = planFor(A, "afman", find(A, un));
    expect(keys(plan)).not.toContain("spec");
    expect(plan.notes.some((n) => n.includes(cite))).toBe(true);
  });
  test("49 CFR dry ice and Category B: no UN spec mark", () => {
    ["UN1845", "UN3373"].forEach((un) => expect(keys(planFor(C, "cfr", find(C, un)))).not.toContain("spec"));
  });
  test("ordinary materials keep it", () => {
    expect(specExempt(find(A, "UN1203"))).toBeNull();
    expect(keys(planFor(A, "afman", find(A, "UN1203"), { state: "liquid" }))).toContain("spec");
  });
});

describe("Biological substance, Category B (UN3373)", () => {
  test("no hazard label; the UN3373 diamond and a responsible person instead (AFMAN)", () => {
    const plan = planFor(A, "afman", find(A, "UN3373"));
    expect(codes(plan)).toEqual([]);
    expect(keys(plan)).toEqual(expect.arrayContaining(["psn", "bioB", "responsible"]));
    const view = renderToStaticMarkup(<PackageDrawing plan={plan} item={find(A, "UN3373")} air />);
    expect(view).toContain("UN3373");
    expect(view).toContain('data-box="bioB:');
  });
  test("49 CFR: no 6.2 label either (§ 173.199)", () => {
    const plan = planFor(C, "cfr", find(C, "UN3373"));
    expect(codes(plan)).toEqual([]);
    expect(keys(plan)).toContain("bioB");
  });
  test("Category A keeps the 6.2 label and gets the responsible person (A14.4.5.2.2)", () => {
    const plan = planFor(A, "afman", find(A, "UN2814"));
    expect(codes(plan)).toContain("6.2");
    expect(plan.marks.find((m) => m.key === "responsible").cite).toContain("A14.4.5.2.2");
  });
});

describe("class-specific labels (Attachment 15)", () => {
  test("magnetized material: the Magnetized Material label replaces Class 9 (A15.3.3)", () => {
    const item = find(A, "UN2807");
    const plan = planFor(A, "afman", item);
    expect(codes(plan)).toEqual(["MAG"]);
    expect(renderToStaticMarkup(<PackageDrawing plan={plan} item={item} air />)).toContain("MAGNETIZED");
  });
  test("radioactive excepted packages: no Class 7 label (A15.4.8.2)", () => {
    expect(codes(planFor(A, "afman", find(A, "UN2910")))).toEqual([]);
    expect(codes(planFor(C, "cfr", find(C, "UN2910")))).toEqual([]);
  });
  test("Type A package: Class 7 label, TYPE A mark", () => {
    const plan = planFor(A, "afman", find(A, "UN2915"));
    expect(codes(plan)).toContain("7");
    expect(plan.marks.find((m) => m.key === "radType").text).toBe("TYPE A");
  });
  test("oxygen: the OXYGEN label option (A15.4.2.1)", () => {
    const item = find(A, "UN1072");
    const plan = packagingPlan(item, { ...newPackage(item), container: "cyl", innerQty: "1" }, { regKey: "afman", mode: "air" });
    expect(plan.notes.some((n) => n.includes("A15.4.2.1"))).toBe(true);
  });
  test("Class 8 with a 6.1 subsidiary: the A15.4.7.3 exception is noted", () => {
    const item = A.items.find((i) => i.hazardClass === "8" && (i.subsidiaryHazards || []).includes("6.1"));
    expect(planFor(A, "afman", item).notes.some((n) => n.includes("A15.4.7.3"))).toBe(true);
  });
});

describe("class-specific marks (Attachment 14)", () => {
  test("explosives: EX number", () => {
    expect(keys(planFor(A, "afman", find(A, "UN0012")))).toContain("ex");
    expect(planFor(C, "cfr", find(C, "UN0012")).marks.find((m) => m.key === "ex").cite).toBe("§ 172.320");
  });
  test("dry ice: net mass", () => {
    expect(keys(planFor(A, "afman", find(A, "UN1845")))).toContain("dryIce");
    expect(codes(planFor(A, "afman", find(A, "UN1845")))).toEqual(["9"]);
  });
  test("kits: CHEMICAL KITS / FIRST AID KITS (A14.4.7.1)", () => {
    expect(planFor(A, "afman", find(A, "UN3316", (i) => /FIRST AID/.test(i.name))).marks.find((m) => m.key === "kit").text).toBe("FIRST AID KITS");
  });
  test("Division 6.1 in a plastic drum: POISON (A14.4.5.1); not in a steel drum", () => {
    const item = find(A, "UN2810");
    expect(keys(planFor(A, "afman", item, { container: "1H1", state: "liquid" }))).toContain("poison");
    expect(keys(planFor(A, "afman", item, { container: "1A1", state: "liquid" }))).not.toContain("poison");
  });
  test("aerosols in a box: INSIDE CONTAINERS COMPLY (A14.4.2.4.1)", () => {
    expect(keys(planFor(A, "afman", find(A, "UN1950", (i) => !i.forbidden && /^AEROSOLS or/.test(i.name))))).toContain("innerSpec");
  });
  test("orientation arrows: the A14.3.6.2 exceptions are given; none on a single packaging", () => {
    const item = find(A, "UN1203");
    expect(planFor(A, "afman", item, { state: "liquid" }).marks.find((m) => m.key === "arrows").detail).toContain("A14.3.6.2");
    expect(keys(planFor(A, "afman", item, { state: "liquid", container: "1A1" }))).not.toContain("arrows");
  });
  test("cylinder box that must be the outer packaging (DOT 39): INSIDE CONTAINERS COMPLY (A14.4.2.4.3)", () => {
    const item = find(A, "UN1013");
    const plan = packagingPlan(item, { ...newPackage(item), container: "cylFiber", cylSpec: "DOT 39", count: "2", innerQty: "1" }, { regKey: "afman", mode: "air" });
    expect(plan.marks.find((m) => m.key === "innerSpec").cite).toContain("A14.4.2.4.3");
  });
});

describe("absorbent for Packing Group I liquids (AFMAN A20.4, Table A20.1)", () => {
  const liquidPlan = (item, extra) =>
    packagingPlan(item, { ...newPackage(item), container: "4G", state: "liquid", inners: "4", ...extra }, { regKey: "afman", mode: "air" });
  const step = (plan) => plan.packaging.find((x) => x.text.startsWith("Vermiculite"));
  test("Table A20.1: the next size up", () => {
    expect(vermiculiteFor(1).size).toBe("1.0 L (1 qt)");
    expect(vermiculiteFor(0.25).size).toBe("0.5 L (1 pt)");
    expect(vermiculiteFor(3.785411784).size).toBe("4 L (1 gal)");
    expect(vermiculiteFor(56.8).size).toBe("56.8 L (15 gal)");
    expect(vermiculiteFor(60)).toBeNull();
  });
  test("PG I corrosive in 1 L plastic bottles: leakproof receptacle step and the vermiculite amount", () => {
    const item = find(A, "UN1760", (i) => i.pg === "I");
    const plan = liquidPlan(item, { innerQty: "1", unit: "L" });
    expect(plan.packaging.some((x) => x.cite.includes("A20.4.1"))).toBe(true);
    expect(step(plan).text).toContain("2.5 cm (1.0 in) on the sides and 5.0 cm (2.0 in) on top and bottom");
  });
  test("500 mL inners use the 0.5 L row; 1 gal inners the 4 L row", () => {
    const item = find(A, "UN1760", (i) => i.pg === "I");
    expect(step(liquidPlan(item, { innerQty: "500", unit: "mL" })).text).toContain("3.8 cm (1.5 in) on top and bottom");
    expect(step(liquidPlan(item, { innerQty: "1", unit: "gal" })).text).toContain("6.5 cm (2.5 in) on top and bottom");
  });
  test("no inner quantity: asks for one", () => {
    const item = find(A, "UN1760", (i) => i.pg === "I");
    expect(liquidPlan(item, { innerQty: "" }).packaging.some((x) => x.text.startsWith("Absorbent amount: enter"))).toBe(true);
  });
  test("not for PG II, and not in a single packaging (A20.4.3)", () => {
    const pg2 = find(A, "UN1760", (i) => i.pg === "II");
    expect(step(liquidPlan(pg2, { innerQty: "1", unit: "L" }))).toBeUndefined();
    const pg1 = find(A, "UN1760", (i) => i.pg === "I");
    expect(step(liquidPlan(pg1, { container: "1A1", innerQty: "1", unit: "L" }))).toBeUndefined();
  });
});
