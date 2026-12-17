import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import afman from "./regulations/afman";
import cfr from "./regulations/cfr";
import { classifyRating, estimateLithiumGrams, lithiumEntry, lithiumSize, wattHours } from "./utils/lithium";
import { declarationLines, newPackage, packagingPlan } from "./utils/packaging";
import LithiumCalculator from "./components/LithiumCalculator";
import PackageDrawing, { calloutNumbers } from "./components/PackageDrawing";

let A;
let C;
beforeAll(async () => {
  A = await afman.load();
  C = await cfr.load();
});

const find = (data, un, re) => data.items.find((i) => i.un === un && (!re || re.test(i.name)));
const pkg = (item, o = {}) => ({ ...newPackage(item), container: "4G", innerQty: "1", unit: "kg", ...o });
const plan = (item, o, opts) => packagingPlan(item, pkg(item, o), opts);
const keys = (arr) => arr.map((x) => x.key);
const codes = (p) => p.labels.map((l) => l.code);

describe("lithium entries and size", () => {
  test("entry: chemistry and how it's shipped", () => {
    expect(lithiumEntry(find(C, "UN3480"))).toEqual({ chem: "ion", config: "battery", un: "UN3480" });
    expect(lithiumEntry(find(C, "UN3091", /contained/i))).toMatchObject({ chem: "metal", config: "contained" });
    expect(lithiumEntry(find(C, "UN3481", /packed/i))).toMatchObject({ chem: "ion", config: "packed" });
    expect(lithiumEntry(find(C, "UN1090"))).toBeNull();
  });

  test("size limits (§ 173.185(c)(1)): 20/100 Wh, 1/2 g; 60/300 Wh and 5/25 g by highway or rail", () => {
    expect(lithiumSize({ chem: "ion", unit: "battery", rating: 100, regKey: "cfr", mode: "airCao" })).toBe("small");
    expect(lithiumSize({ chem: "ion", unit: "battery", rating: 101, regKey: "cfr", mode: "airCao" })).toBe("full");
    expect(lithiumSize({ chem: "ion", unit: "battery", rating: 250, regKey: "cfr", mode: "highway" })).toBe("highwayOnly");
    expect(lithiumSize({ chem: "ion", unit: "cell", rating: 21, regKey: "cfr", mode: "highway" })).toBe("highwayOnly");
    expect(lithiumSize({ chem: "metal", unit: "battery", rating: 2, regKey: "afman", mode: "airPax" })).toBe("small");
    expect(lithiumSize({ chem: "metal", unit: "battery", rating: 20, regKey: "afman", mode: "airPax" })).toBe("full");
  });
});

describe("49 CFR packaging, marking and labeling", () => {
  test("small batteries by highway: excepted — lithium battery mark and the passenger-aircraft mark, no labels, no shipping paper", () => {
    const item = find(C, "UN3480");
    const p = plan(item, { liRating: "50", liCount: "4" }, { regKey: "cfr", mode: "highway" });
    expect(p.lithium.status).toBe("excepted");
    expect(keys(p.marks)).toEqual(["liMark", "liPax"]);
    expect(p.marks[0].un).toBe("UN3480");
    expect(p.marks[1].text).toMatch(/LITHIUM ION BATTERIES — FORBIDDEN FOR TRANSPORT ABOARD PASSENGER AIRCRAFT/);
    expect(p.labels).toEqual([]);
    const { lines, skipped } = declarationLines([pkg(item, { liRating: "50" })], C.items, { regKey: "cfr", mode: "highway" });
    expect(lines).toEqual([]);
    expect(skipped[0].reason).toMatch(/no shipping papers/);
  });

  test("highway/rail up to 300 Wh: “FORBIDDEN … AIRCRAFT AND VESSEL”", () => {
    const p = plan(find(C, "UN3480"), { liRating: "250" }, { regKey: "cfr", mode: "highway" });
    expect(keys(p.marks)).toContain("liAirVessel");
    expect(keys(p.marks)).not.toContain("liPax");
  });

  test("fully regulated by aircraft: PG II packaging, Class 9 lithium battery label + CAO, PSN marks, SoC 30%", () => {
    const item = find(C, "UN3480");
    const p = plan(item, { liRating: "160" }, { regKey: "cfr", mode: "airCao" });
    expect(p.lithium.status).toBe("full");
    expect(codes(p)).toEqual(["9L", "CAO"]);
    expect(keys(p.marks)).toEqual(expect.arrayContaining(["psn", "address", "spec"]));
    expect(p.marks.find((m) => m.key === "spec").text).toMatch(/^4G\/Y/);
    expect(p.warnings.join(" ")).toMatch(/30% or less/);
    expect(plan(item, { liRating: "160", liSoc30: true }, { regKey: "cfr", mode: "airCao" }).warnings.join(" ")).not.toMatch(/30% or less/);
    // a bag isn't an authorized outer packaging
    expect(plan(item, { liRating: "160", container: "5H2", state: "solid" }, { regKey: "cfr", mode: "airCao" }).warnings.join(" ")).toMatch(/isn't one of the authorized outer packagings/);
  });

  test("small batteries on their own by aircraft (§ 173.185(c)(5)): mark AND label; non-spec packaging up to 10 kg Li-ion", () => {
    const p = plan(find(C, "UN3480"), { liRating: "50", innerQty: "8" }, { regKey: "cfr", mode: "airCao" });
    expect(p.lithium.status).toBe("smallAir");
    expect(codes(p)).toEqual(["9L", "CAO"]);
    expect(keys(p.marks)).toEqual(expect.arrayContaining(["psn", "liMark"]));
    expect(keys(p.marks)).not.toContain("spec");
    expect(keys(plan(find(C, "UN3480"), { liRating: "50", innerQty: "12" }, { regKey: "cfr", mode: "airCao" }).marks)).toContain("spec");
  });

  test("small batteries with equipment by aircraft (§ 173.185(c)(4)): 5 kg limit; contained: mark exceptions", () => {
    const packed = find(C, "UN3481", /packed/i);
    const p = plan(packed, { liRating: "50", innerQty: "6" }, { regKey: "cfr", mode: "airPax" });
    expect(p.lithium.status).toBe("excepted");
    expect(p.warnings.join(" ")).toMatch(/over the 5 kg/);
    const contained = find(C, "UN3481", /contained/i);
    expect(keys(plan(contained, { liRating: "50", liCount: "2", liSmallConsignment: true }, { regKey: "cfr", mode: "airPax" }).marks)).not.toContain("liMark");
    expect(keys(plan(contained, { liRating: "50", liCount: "3", liSmallConsignment: true }, { regKey: "cfr", mode: "airPax" }).marks)).toContain("liMark");
  });

  test("contained in equipment, fully regulated: no UN spec packaging needed", () => {
    const p = plan(find(C, "UN3481", /contained/i), { liRating: "200" }, { regKey: "cfr", mode: "airCao" });
    expect(p.lithium.spec).toBe(false);
    expect(keys(p.marks)).not.toContain("spec");
    expect(codes(p)[0]).toBe("9L");
  });

  test("damaged batteries: blocked by air; by highway PG I packaging and the damaged/defective mark", () => {
    const item = find(C, "UN3480");
    expect(plan(item, { liRating: "50", liDamaged: true }, { regKey: "cfr", mode: "airCao" }).blocked).toMatch(/highway, rail or vessel only/);
    const p = plan(item, { liRating: "50", liDamaged: true, container: "4A" }, { regKey: "cfr", mode: "highway" });
    expect(p.marks.find((m) => m.key === "liDamaged").text).toBe("DAMAGED/DEFECTIVE LITHIUM ION BATTERY");
    expect(p.marks.find((m) => m.key === "spec").text).toMatch(/^4A\/X/);
    expect(plan(item, { liRating: "50", liDamaged: true, container: "4G" }, { regKey: "cfr", mode: "highway" }).warnings.join(" ")).toMatch(/isn't on the § 173.185\(f\)\(3\) list/);
  });

  test("A101: lithium metal contained in equipment over 12 g per cell", () => {
    const p = plan(find(C, "UN3091", /contained/i), { liUnit: "cell", liRating: "13" }, { regKey: "cfr", mode: "airCao" });
    expect(p.warnings.join(" ")).toMatch(/A101/);
  });
});

describe("AFMAN packaging, marking and labeling", () => {
  test("excepted (A3.3.9.2.3): Table A3.5 counts, the lithium battery mark with a telephone number, UN3090 passenger mark", () => {
    const metal = find(A, "UN3090");
    const p = plan(metal, { liUnit: "cell", liRating: "0.8", liCount: "10" }, { regKey: "afman", mode: "airPax" });
    expect(p.lithium.status).toBe("excepted");
    expect(p.warnings.join(" ")).toMatch(/no more than 8 per package/);
    expect(p.marks.find((m) => m.key === "liMark")).toMatchObject({ un: "UN3090", phone: true });
    expect(keys(p.marks)).toContain("liPax");
    expect(p.labels).toEqual([]);
  });

  test("fully regulated (A13.7): Class 9 lithium battery label, PG II outer list", () => {
    const p = plan(find(A, "UN3480"), { liRating: "300" }, { regKey: "afman", mode: "airPax" });
    expect(codes(p)[0]).toBe("9L");
    expect(p.packaging.some((s) => /A13.7.2.1/.test(s.cite))).toBe(true);
  });

  test("damaged batteries are prohibited from air movement", () => {
    expect(plan(find(A, "UN3480"), { liRating: "50", liDamaged: true }, { regKey: "afman", mode: "airPax" }).blocked).toMatch(/A3.3.9.2.2/);
  });
});

describe("drawing", () => {
  test("the lithium battery mark and the Class 9 lithium battery label are drawn", () => {
    const item = find(C, "UN3480");
    const p = plan(item, { liRating: "50", innerQty: "8" }, { regKey: "cfr", mode: "airCao" });
    render(<svg>{<PackageDrawing plan={p} item={item} air />}</svg>);
    expect(screen.getByText("Lithium battery mark UN3480")).toBeInTheDocument();
    expect(screen.getByText("Class 9 lithium battery label")).toBeInTheDocument();
    expect(Object.keys(calloutNumbers(p))).toEqual(expect.arrayContaining(["liMark", "hazard-9L"]));
  });

  test("an excepted package (no shipping name) still draws", () => {
    const item = find(C, "UN3480");
    const p = plan(item, { liRating: "50" }, { regKey: "cfr", mode: "highway" });
    render(<PackageDrawing plan={p} item={item} />);
    expect(screen.getByText(/FORBIDDEN FOR/)).toBeInTheDocument();
  });
});

describe("lithium content calculator", () => {
  test("math: Wh = V × Ah; estimated grams; per cell and per battery", () => {
    expect(wattHours("3.6", "3000", "mAh")).toBeCloseTo(10.8);
    expect(wattHours("14.4", "6.8", "Ah")).toBeCloseTo(97.92);
    expect(estimateLithiumGrams("2", "Ah")).toBeCloseTo(0.6);
    const r = classifyRating("ion", 25, 4);
    expect(r).toMatchObject({ perBattery: 100, air: "small" }); // the battery limit applies to a battery, not its cells
    expect(classifyRating("ion", 25, 1)).toMatchObject({ air: "full", ground: "highwayOnly" }); // a 25 Wh cell
    expect(classifyRating("ion", 80, 4)).toMatchObject({ perBattery: 320, air: "full", ground: "full" });
    expect(classifyRating("metal", 0.2, 5)).toMatchObject({ perBattery: 1, air: "small" });
  });

  test("UI: a 14.4 V 6.8 Ah drone battery is 97.9 Wh — a smaller battery", () => {
    render(
      <MemoryRouter>
        <LithiumCalculator />
      </MemoryRouter>
    );
    fireEvent.change(screen.getByLabelText(/^Cells in the battery/), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText(/^Nominal voltage/), { target: { value: "14.4" } });
    fireEvent.change(screen.getAllByLabelText(/^Rated capacity/)[0], { target: { value: "6.8" } });
    fireEvent.change(screen.getByLabelText("Capacity unit"), { target: { value: "Ah" } });
    expect(screen.getAllByText("97.92 Wh")).toHaveLength(2); // per battery, and the total for 1 battery
    expect(screen.getByText("24.48 Wh")).toBeInTheDocument(); // per cell
    expect(screen.getAllByText(/Smaller battery/).length).toBeGreaterThan(0);
    expect(screen.getByText(/UN3480 Lithium ion batteries/)).toBeInTheDocument();
  });
});

describe("calculator tabs", () => {
  const { act } = require("@testing-library/react");
  const App = require("./App").default;
  const { loadRegulation } = require("./regulations/RegulationContext");

  test("one calculator at a time; ?calc=lithium opens the lithium one; switching with the dropdown", async () => {
    window.location.hash = "#/calculators?calc=lithium";
    render(<App />);
    await act(() => loadRegulation("afman"));
    expect(screen.getByRole("combobox", { name: "Calculator" })).toHaveDisplayValue("Lithium battery content");
    expect(screen.getByRole("heading", { name: "Lithium battery content" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Compressed gas cylinder contents" })).toBeNull();

    fireEvent.change(screen.getByRole("combobox", { name: "Calculator" }), { target: { value: "cylinder" } });
    expect(screen.getByRole("heading", { name: "Compressed gas cylinder contents" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Lithium battery content" })).toBeNull();
    expect(window.location.hash).not.toMatch(/calc=/);
  });
});

describe("how many cells", () => {
  const { countCells, parseSP, CELL_GUIDE } = require("./utils/cells");
  const { BATTERY_TYPES } = require("./utils/articles");

  test("a cell guide for every identifiable battery type", () => {
    const types = Object.entries(BATTERY_TYPES).filter(([, b]) => b.lookFor).map(([k]) => k);
    expect(types.every((k) => CELL_GUIDE[k]?.how.length > 0)).toBe(true);
  });

  test("series/parallel codes", () => {
    expect(parseSP("6S2P")).toEqual({ series: 6, parallel: 2 });
    expect(parseSP("4s")).toEqual({ series: 4, parallel: 1 });
    expect(countCells({ code: "13S4P" })).toMatchObject({ total: 52 });
  });

  test("from voltage, and capacity for cells in parallel", () => {
    expect(countCells({ chemistry: "leadAcid", volts: "12" })).toMatchObject({ series: 6, total: 6, exact: true });
    expect(countCells({ chemistry: "nicd", volts: "24" })).toMatchObject({ series: 20 });
    expect(countCells({ chemistry: "liIon", volts: "14.4", batteryAh: "6.8", cellAh: "3.4" })).toMatchObject({ series: 4, parallel: 2, total: 8 });
    expect(countCells({ chemistry: "lifepo4", volts: "12.8" })).toMatchObject({ series: 4, exact: true });
    expect(countCells({ chemistry: "liIon", volts: "12" }).exact).toBe(false); // 12 V isn't a whole number of 3.6 V cells
  });

  test("Battery cells tab: code dropdown, common battery, walkthrough; hands the count to the lithium calculator", async () => {
    const { act } = require("@testing-library/react");
    const App = require("./App").default;
    const { loadRegulation } = require("./regulations/RegulationContext");
    window.location.hash = "#/calculators?calc=cells";
    render(<App />);
    await act(() => loadRegulation("afman"));

    // code
    fireEvent.change(screen.getByLabelText("Code on the label"), { target: { value: "6S2P" } });
    expect(screen.getByText("12 cells")).toBeInTheDocument();

    // common battery
    fireEvent.change(screen.getByLabelText("What do you know?"), { target: { value: "battery" } });
    fireEvent.change(screen.getByLabelText("Battery"), { target: { value: "4" } }); // 12 V lead-acid
    expect(screen.getByText("6 cells")).toBeInTheDocument();
    const ba = require("./utils/cells").COMMON_BATTERIES.findIndex((b) => /BA-5590/.test(b.name));
    fireEvent.change(screen.getByLabelText("Battery"), { target: { value: String(ba) } });
    expect(screen.getByText("10 cells")).toBeInTheDocument();

    // walkthrough: Li-ion, no code, 14.4 V, 6.8 Ah battery of 3.4 Ah cells → 8
    fireEvent.change(screen.getByLabelText("What do you know?"), { target: { value: "walk" } });
    fireEvent.change(screen.getByLabelText("Battery chemistry"), { target: { value: "liIon" } });
    fireEvent.click(screen.getAllByLabelText("No")[0]);
    fireEvent.change(screen.getByLabelText("Voltage on the label"), { target: { value: "14.4" } });
    fireEvent.click(screen.getAllByLabelText("Yes")[1]);
    fireEvent.change(screen.getByLabelText("Battery capacity (Ah)"), { target: { value: "6.8" } });
    fireEvent.change(screen.getByLabelText("One cell's capacity (Ah)"), { target: { value: "3.4" } });
    expect(screen.getByText("8 cells")).toBeInTheDocument();
    expect(screen.getByText(/14.4 V ÷ 3.6 V per cell = 4.00 → 4 cells in series/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Use 8 cells in the lithium content calculator" }));
    expect(screen.getByRole("combobox", { name: "Calculator" })).toHaveDisplayValue("Lithium battery content");
    expect(screen.getByLabelText(/^Cells in the battery/)).toHaveValue(8);
  });
});
