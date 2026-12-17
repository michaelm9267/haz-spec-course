import afman from "./regulations/afman";
import cfr from "./regulations/cfr";
import { articleKind } from "./utils/articles";
import { CONTAINERS, INNERS, airInnerLimit, declarationLines, newPackage, packagingPlan } from "./utils/packaging";

let A;
let C;
beforeAll(async () => {
  A = await afman.load();
  C = await cfr.load();
});

const find = (data, un, pred = () => true) => data.items.find((i) => i.un === un && pred(i));
// articles get an item name unless the test says otherwise
const plan = (item, o, opts) => packagingPlan(item, { ...newPackage(item), description: "Test item", fuelAmount: "1", ...o }, opts);
const all = (p) => [...p.warnings, ...p.notes, ...p.packaging.map((x) => x.text)].join("\n");

describe("packaging types (49 CFR 178.502)", () => {
  test("outer, single, bag and composite packagings with their Part 178 section", () => {
    expect(CONTAINERS["4B"]).toMatchObject({ kind: "combination", shape: "box", spec: "§ 178.512" });
    expect(CONTAINERS["5M2"]).toMatchObject({ kind: "single", shape: "bag", states: ["solid"] });
    expect(CONTAINERS["6PG2"]).toMatchObject({ kind: "single", states: ["liquid"], spec: "§ 178.523" });
    expect(CONTAINERS["1A2o"].declarationType).toBe("Steel drum, removable head (1A2)");
    expect(CONTAINERS["1H1"].declarationType).toBe("Plastic drum (1H1)");
  });

  test("bags: solids only, flagged for PG I", () => {
    const item = find(C, "UN1381", (i) => i.pg === "I") || C.items.find((i) => i.pg === "I" && /SOLID/i.test(i.name) && i.hazardClass.startsWith("4.2"));
    const p = plan(item, { state: "solid", container: "5H2", innerQty: "10", unit: "kg" }, { regKey: "cfr", mode: "highway" });
    expect(p.shape).toBe("bag");
    expect(p.warnings.join(" ")).toMatch(/rarely authorized for Packing Group I/);
  });
});

describe("inner packagings", () => {
  const acetone = () => find(C, "UN1090", (i) => i.pg === "II"); // 5 L passenger, 60 L cargo

  test("49 CFR 173.27(f): breakable vs rigid inner limits by aircraft", () => {
    expect(airInnerLimit(acetone(), "airPax", INNERS.glassBottle)).toMatchObject({ value: 1, unit: "L" });
    expect(airInnerLimit(acetone(), "airPax", INNERS.plasticBottle)).toMatchObject({ value: 5, unit: "L" });
    expect(airInnerLimit(acetone(), "airCao", INNERS.glassBottle)).toMatchObject({ value: 5, unit: "L" });
    expect(airInnerLimit(acetone(), "highway", INNERS.glassBottle)).toBeNull();
  });

  test("a glass bottle over the limit is flagged; plastic of the same size isn't", () => {
    const opts = { regKey: "cfr", mode: "airPax" };
    const glass = plan(acetone(), { state: "liquid", container: "4G", inner: "glassBottle", innerQty: "2", unit: "L" }, opts);
    expect(glass.warnings.join(" ")).toMatch(/over the 1 L allowed/);
    const plastic = plan(acetone(), { state: "liquid", container: "4G", inner: "plasticBottle", innerQty: "2", unit: "L" }, opts);
    expect(plastic.warnings.join(" ")).not.toMatch(/allowed for this inner/);
    expect(all(plastic)).toMatch(/Inner packagings: plastic bottle or jar/);
  });
});

describe("vehicles, engines and machinery (unpackaged)", () => {
  test("article entries start as articles", () => {
    const gen = find(C, "UN3528");
    expect(articleKind(gen)).toBe("engineLiquid");
    expect(newPackage(gen)).toMatchObject({ state: "article", container: "unpacked", fuel: "residual" });
    expect(articleKind(find(C, "UN3166", (i) => /gas powered/.test(i.name) && !/liquid/.test(i.name)))).toBe("vehicleGas");
    expect(articleKind(find(C, "UN1090"))).toBeNull();
  });

  test("49 CFR generator: fuel by air is flagged, by highway it isn't", () => {
    const gen = find(C, "UN3528");
    const air = plan(gen, { fuel: "half" }, { regKey: "cfr", mode: "airCao" });
    expect(air.warnings.join(" ")).toMatch(/vehicle ferry operations/);
    expect(all(air)).toMatch(/§ 173.220\(h\)\(2\)|no marking, labels/);
    const road = plan(gen, { fuel: "half" }, { regKey: "cfr", mode: "highway" });
    expect(road.warnings).toEqual([]);
    expect(all(road)).toMatch(/aren't subject to any other HMR requirements/);
  });

  test("49 CFR diesel self-propelled vehicle isn't drained", () => {
    const v = find(C, "UN3166", (i) => /liquid/.test(i.name));
    const p = plan(v, { fuel: "half", diesel: true }, { regKey: "cfr", mode: "airCao" });
    expect(p.warnings).toEqual([]);
  });

  test("lithium metal battery vehicle on a passenger aircraft is flagged", () => {
    const v = find(C, "UN3171");
    const p = plan(v, { battery: "lithiumMetal" }, { regKey: "cfr", mode: "airPax" });
    expect(p.warnings.join(" ")).toMatch(/forbidden on passenger aircraft/);
  });

  test("AFMAN generator (A7.11): 500 mL is fine, half a tank is flagged; drained and purged is nonhazardous", () => {
    const gen = find(A, "UN3528");
    expect(plan(gen, { fuel: "residual" }, { regKey: "afman", mode: "airPax" }).warnings).toEqual([]);
    expect(plan(gen, { fuel: "half" }, { regKey: "afman", mode: "airPax" }).warnings.join(" ")).toMatch(/More than 500 mL/);
    const purged = plan(gen, { fuel: "purged", battery: "none" }, { regKey: "afman", mode: "airPax" });
    expect(purged.article.nonRegulated).toBe(true);
    expect(purged.notes[0]).toMatch(/nonhazardous for transportation/);
  });

  test("AFMAN vehicle (A13.4): over half a tank, and fuel on a pallet, are flagged", () => {
    const v = find(A, "UN3166", (i) => /LIQUID/.test(i.name));
    expect(plan(v, { fuel: "threeQuarter" }, { regKey: "afman", mode: "airPax" }).warnings.join(" ")).toMatch(/one-half tank/);
    expect(plan(v, { fuel: "quarter", container: "pallet" }, { regKey: "afman", mode: "airPax" }).warnings.join(" ")).toMatch(/drain the fuel tanks/);
  });

  test("not upright and not crated: needs a strong rigid outer packaging", () => {
    const gen = find(C, "UN3528");
    expect(plan(gen, { notUpright: true }, { regKey: "cfr", mode: "highway" }).warnings.join(" ")).toMatch(/strong, rigid outer packaging/);
    expect(plan(gen, { notUpright: true, container: "crate" }, { regKey: "cfr", mode: "highway" }).warnings.join(" ")).not.toMatch(/rigid outer/);
  });

  test("dangerous goods in machinery (§ 173.222 / A13.13): per-item limits", () => {
    expect(all(plan(find(C, "UN3363"), {}, { regKey: "cfr", mode: "airCao" }))).toMatch(/1 kg of solids, 0.5 L of liquids/);
    expect(all(plan(find(A, "UN3363"), {}, { regKey: "afman", mode: "airPax" }))).toMatch(/500 mL \(17 oz\) of liquids/);
  });

  test("goes on the declaration as unpackaged", () => {
    const gen = find(C, "UN3528");
    const { lines } = declarationLines([{ ...newPackage(gen), innerQty: "120", unit: "kg" }], C.items, { regKey: "cfr", mode: "airCao" });
    expect(lines[0]).toMatchObject({ packageType: "Unpackaged", quantity: "120", unit: "kg", article: true }); // no item entered yet
  });
});

describe("articles on the declaration: the item is the type of packing", () => {
  const { packagesText, newLine: line, checkDeclaration, blankDeclaration } = require("./utils/declaration");

  test("“1 × 808 Generator × 1,200 kg”, not “Unpackaged”", () => {
    const gen = find(A, "UN3528");
    const { lines } = declarationLines([{ ...newPackage(gen), description: "808 Generator", innerQty: "1200", unit: "kg" }], A.items, { regKey: "afman", mode: "airPax" });
    expect(lines[0]).toMatchObject({ packageType: "808 Generator", article: true });
    expect(packagesText(lines[0])).toBe("1 × 808 Generator × 1,200 kg");
  });

  test("the guide asks for the item, and Checks flags a missing one", () => {
    const truck = find(C, "UN3166", (i) => /liquid/.test(i.name));
    expect(plan(truck, { description: "" }, { regKey: "cfr", mode: "highway" }).warnings.join(" ")).toMatch(/Enter what the item is/);
    expect(plan(truck, { description: "6-PAX Truck" }, { regKey: "cfr", mode: "highway" }).warnings.join(" ")).not.toMatch(/Enter what the item is/);
    const l = { ...line(truck, "cfr"), quantity: "2500", unit: "kg" };
    expect(l).toMatchObject({ article: true, packageType: "" });
    const decl = { ...blankDeclaration("cfr"), shipper: "S", consignee: "C", emergencyPhone: "800-555-0100", signatory: "J", lines: [l] };
    expect(checkDeclaration(decl, C.items, "cfr").some((i) => /enter what the item is/.test(i.text))).toBe(true);
    expect(packagesText({ ...l, packageType: "6-PAX Truck" })).toBe("1 × 6-PAX Truck × 2,500 kg");
  });
});

describe("Additional Handling Information from fuel and batteries (AFMAN Key 19.8.1)", () => {
  const { handlingEntries, handlingLine, metricWithUs } = require("./utils/articles");

  test("metric first, U.S. units in parentheses", () => {
    expect(metricWithUs("10", "gal")).toBe("37.9 L (10 gal)");
    expect(metricWithUs("38", "L")).toBe("38 L (10 gal)");
    expect(metricWithUs("20", "lb")).toBe("9.1 kg (20 lb)");
    expect(metricWithUs("300", "mL")).toBe("300 mL (10.1 fl oz)");
  });

  test("fuel: drained and purged, drained to 500 mL or less, or the amount (in mL, L or gal)", () => {
    const e = (o) => handlingEntries("engineLiquid", { fuelType: "diesel", ...o })[0];
    expect(e({ fuel: "purged" })).toBe("Drained and Purged");
    expect(e({ fuel: "residual" })).toBe("Diesel Fuel, Class 3, Drained to less than 500 mL");
    expect(e({ fuel: "residual", fuelAmount: "300", fuelUnit: "mL" })).toBe("Diesel Fuel, Class 3, Drained to less than 500 mL");
    expect(e({ fuel: "quarter", fuelAmount: "750", fuelUnit: "mL" })).toBe("Diesel Fuel, Class 3, 750 mL (25.4 fl oz)");
  });

  test("fuel by PSN, class and quantity; batteries counted; extinguishers and jerricans", () => {
    const d = { description: "808 Generator", fuel: "quarter", fuelType: "diesel", fuelAmount: "0.5", fuelUnit: "gal", battery: "wet", batteryCount: "2", extinguishers: "1", jerricans: "2", jerricanL: "19" };
    expect(handlingEntries("engineLiquid", d)).toEqual([
      "Diesel Fuel, Class 3, 1.9 L (0.5 gal)",
      "2 ea. Batteries, Wet, Filled with Acid, Class 8",
      "1 ea. Fire Extinguishers, Class 2.2",
      "Diesel Fuel, Class 3, 2 Jerricans X 19 L",
    ]);
    expect(handlingLine("engineLiquid", d)).toMatch(/^808 Generator: Diesel Fuel, Class 3/);
  });

  test("drained and purged; non-spillable is a non-hazardous battery; JP-8 wording", () => {
    expect(handlingEntries("vehicleLiquid", { fuel: "purged", fuelType: "diesel", battery: "nonSpillable" })).toEqual(["Drained and Purged", "Non-hazardous battery installed"]);
    expect(handlingEntries("vehicleLiquid", { fuel: "half", fuelType: "jp8", fuelAmount: "38", fuelUnit: "L" })[0]).toBe("Fuel, Aviation, Turbine Engine, Class 3, 38 L (10 gal)");
    expect(handlingEntries("battery", { battery: "lithiumIon", batteryCount: "4" })).toEqual(["4 ea. Lithium Ion Batteries, Class 9"]);
  });

  test("the guide asks for the fuel amount (not when drained to 500 mL), and flags a battery nobody identified", () => {
    const gen = find(A, "UN3528");
    const p = plan(gen, { fuel: "half", fuelAmount: "", battery: "unknown" }, { regKey: "afman", mode: "airPax" });
    expect(p.warnings.join(" ")).toMatch(/amount of fuel.*Key 19.8.1.1/);
    expect(p.warnings.join(" ")).toMatch(/Identify the battery/);
    expect(plan(gen, { fuel: "residual", fuelAmount: "" }, { regKey: "afman", mode: "airPax" }).warnings.join(" ")).not.toMatch(/amount of fuel/);
  });

  test("the details travel from the guide to the declaration line", () => {
    const gen = find(A, "UN3528");
    const { lines } = declarationLines(
      [{ ...newPackage(gen), description: "808 Generator", innerQty: "1200", unit: "kg", fuelAmount: "2", fuelUnit: "L", battery: "wet", batteryCount: "1" }],
      A.items,
      { regKey: "afman", mode: "airPax" }
    );
    expect(lines[0].details).toMatchObject({ fuelType: "diesel", fuelAmount: "2", battery: "wet", batteryCount: "1" });
    expect(handlingLine("engineLiquid", { ...lines[0].details, description: lines[0].packageType })).toBe(
      "808 Generator: Diesel Fuel, Class 3, Drained to less than 500 mL; 1 ea. Batteries, Wet, Filled with Acid, Class 8"
    );
  });
});

describe("declaration page: Additional Handling Information fills itself", () => {
  const { act, fireEvent, render, screen, within } = require("@testing-library/react");
  const App = require("./App").default;
  const { loadRegulation } = require("./regulations/RegulationContext");
  const { blankDeclaration, newLine } = require("./utils/declaration");

  beforeEach(() => {
    localStorage.clear();
  });

  test("from the generator's fuel and battery; editing it keeps the edit; Fill from items rebuilds it", async () => {
    const gen = find(A, "UN3528");
    const line = {
      ...newLine(gen, "afman"),
      packageType: "808 Generator",
      quantity: "1200",
      unit: "kg",
      details: { fuel: "residual", fuelType: "diesel", fuelAmount: "2", fuelUnit: "L", battery: "wet", batteryCount: "1" },
    };
    localStorage.setItem("hazref.declaration.afman", JSON.stringify({ ...blankDeclaration("afman"), lines: [line] }));
    window.location.hash = "#/declaration";
    render(<App />);
    await act(() => loadRegulation("afman"));

    const box = screen.getByLabelText(/Additional handling information/);
    // one statement per line, each with the item it belongs to
    expect(box.value).toBe("808 Generator: Diesel Fuel, Class 3, Drained to less than 500 mL\n808 Generator: 1 ea. Batteries, Wet, Filled with Acid, Class 8");
    expect(screen.getByText(/one statement per line \(AFMAN 24-604 Key 19\)/)).toBeInTheDocument();

    // two batteries: the text follows
    fireEvent.change(screen.getByLabelText("Number of batteries"), { target: { value: "2" } });
    expect(screen.getByLabelText(/Additional handling information/).value).toMatch(/2 ea. Batteries, Wet/);

    // edited by hand, then rebuilt
    fireEvent.change(screen.getByLabelText(/Additional handling information/), { target: { value: "My own note" } });
    expect(screen.getByLabelText(/Additional handling information/).value).toBe("My own note");
    fireEvent.click(screen.getByRole("button", { name: "Fill from items" }));
    expect(screen.getByLabelText(/Additional handling information/).value).toMatch(/^808 Generator: Diesel Fuel/);
  });

  test("“Not sure” opens the battery guide", async () => {
    const gen = find(A, "UN3528");
    const line = { ...newLine(gen, "afman"), packageType: "808 Generator", details: { battery: "unknown" } };
    localStorage.setItem("hazref.declaration.afman", JSON.stringify({ ...blankDeclaration("afman"), lines: [line] }));
    window.location.hash = "#/declaration";
    render(<App />);
    await act(() => loadRegulation("afman"));
    const help = screen.getByText("How do I tell which battery it has?").closest("details");
    expect(help).toHaveAttribute("open");
    expect(within(help).getByText(/Removable vent caps/)).toBeInTheDocument();
  });
});

describe("more fuel types, and battery pictures", () => {
  const { FUEL_TYPES, FUEL_GROUPS, handlingEntries } = require("./utils/articles");
  const { BATTERY_PICTURES } = require("./components/BatteryPictures");
  const { BATTERY_TYPES } = require("./utils/articles");

  test("every fuel has a group, and a PSN and class unless it's “other”", () => {
    for (const [k, f] of Object.entries(FUEL_TYPES)) {
      expect(FUEL_GROUPS).toContain(f.group);
      if (!f.other) expect([k, f.psn, f.cls].every(Boolean)).toBe(true);
    }
    expect(Object.keys(FUEL_TYPES).length).toBeGreaterThanOrEqual(20);
  });

  test("declared by their 49 CFR names", () => {
    const e = (fuelType, kind = "vehicleLiquid", o = {}) => handlingEntries(kind, { fuel: "half", fuelType, fuelAmount: "10", fuelUnit: "L", ...o })[0];
    expect(e("jetA")).toBe("Fuel, Aviation, Turbine Engine, Class 3, 10 L (2.6 gal)");
    expect(e("avgas")).toMatch(/^Gasoline, Class 3/);
    expect(e("e85")).toMatch(/^Ethanol and Gasoline Mixture, Class 3/);
    expect(e("methanol")).toMatch(/^Methanol, Class 3 \(6.1\)/);
    expect(e("cng", "vehicleGas", { fuelUnit: "kg" })).toBe("Natural Gas, Compressed, Class 2.1, 10 kg (22 lb)");
  });

  test("other: the name and class entered; no class for a non-hazardous fuel", () => {
    expect(handlingEntries("engineLiquid", { fuel: "half", fuelType: "other", fuelName: "Synthetic Fuel XYZ", fuelClass: "3", fuelAmount: "5", fuelUnit: "L" })[0]).toBe(
      "Synthetic Fuel XYZ, Class 3, 5 L (1.3 gal)"
    );
    expect(handlingEntries("engineLiquid", { fuel: "half", fuelType: "other", fuelName: "Vegetable Oil", fuelAmount: "5", fuelUnit: "L" })[0]).toBe("Vegetable Oil, 5 L (1.3 gal)");
  });

  test("a picture for every identifiable battery type, shown in the guide", () => {
    const types = Object.entries(BATTERY_TYPES).filter(([, b]) => b.lookFor).map(([k]) => k);
    expect(types.every((k) => BATTERY_PICTURES[k])).toBe(true);
    const { render, screen } = require("@testing-library/react");
    const { BatteryHelp } = require("./components/ArticleDetails");
    const { MemoryRouter } = require("react-router-dom");
    render(
      <MemoryRouter>
        <BatteryHelp open />
      </MemoryRouter>
    );
    expect(screen.getByRole("img", { name: /removable vent caps/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /NON-SPILLABLE/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /do not recharge/i })).toBeInTheDocument();
  });
});
