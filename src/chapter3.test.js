import { act, fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App";
import afman from "./regulations/afman";
import { loadRegulation } from "./regulations/RegulationContext";
import { blankDeclaration, checkDeclaration, newLine } from "./utils/declaration";
import { loadChapter3, saveChapter3 } from "./utils/chapter3";
import { newPackage, packagingPlan } from "./utils/packaging";

let A;
beforeAll(async () => {
  A = await afman.load();
});
beforeEach(() => {
  localStorage.clear();
  window.location.hash = "";
});

const find = (un, pred = () => true) => A.items.find((i) => i.un === un && pred(i));
const plan = (item, o, chapter3) => packagingPlan(item, { ...newPackage(item), description: "Test item", fuelAmount: "1", ...o }, { regKey: "afman", mode: "airCao", chapter3 });
const warns = (p) => p.warnings.join(" ");
const all = (p) => [...p.warnings, ...p.notes, ...p.packaging.map((x) => x.text)].join("\n");

describe("AFMAN Chapter 3 rules", () => {
  test("the setting is shared and remembered", () => {
    expect(loadChapter3()).toBe(false);
    saveChapter3(true);
    expect(loadChapter3()).toBe(true);
    saveChapter3(false);
    expect(loadChapter3()).toBe(false);
  });

  test("vehicles (A13.4.2.5): ¾ tank only under Chapter 3; ½ on the cargo ramp", () => {
    const v = find("UN3166", (i) => /LIQUID/.test(i.name));
    expect(warns(plan(v, { fuel: "threeQuarter" }, false))).toMatch(/Only an approved Chapter 3 mission allows up to three-fourths/);
    expect(warns(plan(v, { fuel: "threeQuarter" }, true))).not.toMatch(/three-fourths|one-half/);
    expect(warns(plan(v, { fuel: "full" }, true))).toMatch(/no more than three-fourths full per tank \(A13\.4\.2\.5\.1\)/);
    expect(warns(plan(v, { fuel: "threeQuarter", onRamp: true }, true))).toMatch(/cargo ramp.*one-half/);
    expect(all(plan(v, { fuel: "half" }, true))).toMatch(/Chapter 3: each liquid fuel tank no more than three-fourths full/);
  });

  test("engine-powered SE (A7.11.2.2): wheeled ½ tank, Hobart-86 ¼, non-wheeled 500 mL", () => {
    const gen = find("UN3528");
    expect(warns(plan(gen, { fuel: "half" }, false))).toMatch(/approved Chapter 3 mission/);
    expect(warns(plan(gen, { fuel: "half" }, true))).toMatch(/Non-wheeled SE: drain to 500 mL even under Chapter 3/);
    expect(plan(gen, { fuel: "half", wheeled: true }, true).warnings).toEqual([]);
    expect(warns(plan(gen, { fuel: "half", wheeled: true, description: "Hobart-86 Generator" }, true))).toMatch(/Hobart-86 under Chapter 3: no more than one-quarter/);
    expect(plan(gen, { fuel: "quarter", wheeled: true, description: "Hobart-86 Generator" }, true).warnings).toEqual([]);
  });

  test("Chapter 3 has no effect outside AFMAN", () => {
    const v = find("UN3166", (i) => /LIQUID/.test(i.name));
    const p = packagingPlan(v, { ...newPackage(v), description: "x", fuelAmount: "1", fuel: "half" }, { regKey: "cfr", mode: "highway", chapter3: true });
    expect(all(p)).not.toMatch(/Chapter 3/);
  });

  test("Cargo Aircraft Only on a passenger aircraft: participants aren't passengers (3.6)", () => {
    const cao = A.items.find((i) => i.cargoOnly && !/^1/.test(i.hazardClass) && i.hazardClass && !i.forbidden);
    const p = (ch3) => packagingPlan(cao, newPackage(cao), { regKey: "afman", mode: "airPax", chapter3: ch3 });
    expect(warns(p(false))).toMatch(/can't go on a passenger aircraft/);
    expect(warns(p(true))).not.toMatch(/can't go on a passenger aircraft/);
    expect(p(true).notes.join(" ")).toMatch(/unit participants aren't passengers.*Key 7/);
  });

  test("explosives (A5.2) and lithium batteries (3.5.1.6, A13.8.3) get the Chapter 3 notes", () => {
    const ex = A.items.find((i) => /^1\./.test(i.hazardClass) && !i.forbidden);
    expect(plan(ex, { state: "solid", innerQty: "1", unit: "kg" }, true).notes.join(" ")).toMatch(/A5\.2/);
    expect(plan(ex, { state: "solid", innerQty: "1", unit: "kg" }, false).notes.join(" ")).not.toMatch(/A5\.2/);
    const li = find("UN3481");
    expect(plan(li, { liRating: "50" }, true).notes.join(" ")).toMatch(/hand carry the minimum spares/);
  });

  test("declaration (A17.3): TCN wanted in Key 5; CAO still marked in Key 7; radioactive kept separate", () => {
    const cao = A.items.find((i) => i.cargoOnly && !/^1/.test(i.hazardClass) && i.hazardClass && !i.forbidden);
    const decl = { ...blankDeclaration("afman"), shipper: "A", consignee: "B", emergencyPhone: "1", signatory: "S", mode: "airPax", chapter3: true, lines: [{ ...newLine(cao, "afman"), quantity: "1" }] };
    const text = checkDeclaration(decl, A.items, "afman").map((i) => i.text).join(" ");
    expect(text).toMatch(/enter the transportation control number \(TCN\) in Key 5/);
    expect(text).toMatch(/Key 7 must still show Cargo Aircraft Only \(A17\.3\.4\.3\)/);
    const rad = A.items.find((i) => /^7/.test(i.hazardClass));
    const mixed = { ...decl, reference: "TCN1", mode: "airCao", lines: [...decl.lines, { ...newLine(rad, "afman"), quantity: "1" }] };
    expect(checkDeclaration(mixed, A.items, "afman").map((i) => i.text).join(" ")).toMatch(/separate Shipper's Declaration/);
    expect(checkDeclaration({ ...decl, chapter3: false }, A.items, "afman").map((i) => i.text).join(" ")).not.toMatch(/TCN/);
  });
});

describe("Chapter 3 on the pages", () => {
  test("ticking it on the Packaging guide carries to the Shipper's Dec and Compatibility", async () => {
    await act(() => loadRegulation("afman"));
    localStorage.setItem("hazref.regulation", "afman");
    window.location.hash = "#/packaging";
    const { unmount } = render(<App />);
    const box = await screen.findByRole("checkbox", { name: /Chapter 3 mission/ });
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    expect(box).toBeChecked();
    expect(screen.getByText(/Before you use Chapter 3/)).toBeInTheDocument();
    unmount();

    window.location.hash = "#/declaration";
    const second = render(<App />);
    expect(await screen.findByRole("checkbox", { name: /Chapter 3 mission/ })).toBeChecked();
    expect(screen.getByText(/Chapter 3 \/ mobility declaration \(A17\.3\)/)).toBeInTheDocument();
    // A17.3.4.1 / Table A17.1 Keys 1, 2, 8, 9
    fireEvent.click(screen.getByRole("button", { name: "Classified shipper: use WORLDWIDE MOBILITY" }));
    expect(screen.getByLabelText("Shipper (name and address)")).toHaveValue("WORLDWIDE MOBILITY");
    fireEvent.click(screen.getByRole("button", { name: "Classified consignee: use WORLDWIDE MOBILITY" }));
    expect(screen.getByLabelText("Consignee (name and address)")).toHaveValue("WORLDWIDE MOBILITY");
    fireEvent.click(screen.getByRole("button", { name: "Classified departure airport: use WORLDWIDE MOBILITY" }));
    expect(screen.getByLabelText("Airport of departure")).toHaveValue("WORLDWIDE MOBILITY");
    fireEvent.click(screen.getByRole("button", { name: "Classified destination airport: use WORLDWIDE MOBILITY" }));
    expect(screen.getByLabelText("Airport of destination")).toHaveValue("WORLDWIDE MOBILITY");
    second.unmount();

    window.location.hash = "#/compatibility";
    render(<App />);
    const modes = await screen.findByRole("radiogroup", { name: "Rule set" });
    expect(within(modes).getByRole("radio", { name: /Chapter 3/ })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(within(modes).getByRole("radio", { name: /Chapter 2/ }));
    expect(loadChapter3()).toBe(false);
  });
});
