import { act, fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App";
import afman from "./regulations/afman";
import cfr from "./regulations/cfr";
import { loadRegulation } from "./regulations/RegulationContext";
import { basicDescription, blankDeclaration, checkDeclaration, newLine, properName, psnOptions, shippingName } from "./utils/declaration";
import { declarationLines, newPackage, packagingPlan } from "./utils/packaging";
import { declarationFromXml, declarationToXml } from "./utils/declarationXml";

let A;
let C;
beforeAll(async () => {
  A = await afman.load();
  C = await cfr.load();
});
beforeEach(() => {
  window.location.hash = "";
  localStorage.clear();
});

const byName = (data, re) => data.items.find((i) => re.test(i.name) && i.hazardClass);

describe("choosing one proper shipping name from an “or” entry", () => {
  test.each([
    ["Carbon dioxide, solid or Dry ice", ["Carbon dioxide, solid", "Dry ice"]],
    ["Acetic acid, glacial or Acetic acid solution, with more than 80 percent acid, by mass", ["Acetic acid, glacial", "Acetic acid solution, with more than 80 percent acid, by mass"]],
    ["Bicyclo [2,2,1] hepta-2,5-diene, stabilized or 2,5-Norbornadiene, stabilized", ["Bicyclo [2,2,1] hepta-2,5-diene, stabilized", "2,5-Norbornadiene, stabilized"]],
    ["Alkyl sulfonic acids, solid or Aryl sulfonic acids, solid, with more than 5 percent free sulfuric acid", ["Alkyl sulfonic acids, solid", "Aryl sulfonic acids, solid, with more than 5 percent free sulfuric acid"]],
    ["ACETIC ACID, GLACIAL or ACETIC ACID SOLUTION, with more than 80% acid, by mass", ["ACETIC ACID, GLACIAL", "ACETIC ACID SOLUTION, with more than 80% acid, by mass"]],
  ])("splits %s", (name, options) => expect(psnOptions(name)).toEqual(options));

  test.each([
    "Aluminum dross, wet or hot",
    "Ammunition, illuminating with or without burster, expelling charge or propelling charge",
    "Acetyl peroxide, solid, or with more than 25 percent in solution",
    "Aerosols, corrosive, Packing Group II or III, (each not exceeding 1 L capacity)",
    "AEROSOLS, non-flammable, containing substances in Division 6.1, Packing Group I or II",
    "Activated carbon or Activated charcoal, see CARBON, ACTIVATED (UN1362)",
    "Acetone",
  ])("no choice in %s", (name) => expect(psnOptions(name)).toEqual([]));

  test("the chosen name goes in the description; until then the declaration says to choose", () => {
    const item = byName(C, /^Carbon dioxide, solid or Dry ice/);
    const decl = { ...blankDeclaration("cfr"), shipper: "S", consignee: "C", emergencyPhone: "800-555-0100", signatory: "J", lines: [{ ...newLine(item, "cfr"), quantity: "1" }] };
    expect(checkDeclaration(decl, C.items, "cfr").map((i) => i.text).join("\n")).toMatch(/offers a choice of names.*172\.101\(c\)\(2\)/);
    const line = { ...decl.lines[0], psn: "Dry ice" };
    expect(shippingName(line, item)).toBe("Dry ice");
    expect(basicDescription(line, item)).toBe(`UN1845, Dry ice, 9`);
    expect(checkDeclaration({ ...decl, lines: [line] }, C.items, "cfr").map((i) => i.text).join("\n")).not.toMatch(/choice of names/);
    // a choice that isn't one of the entry's names is ignored
    expect(properName(item, "Something else")).toBe(item.name);
  });

  test("packaging: the shipping name mark uses the chosen name and carries to the declaration", () => {
    const item = byName(A, /^CARBON DIOXIDE, SOLID or DRY ICE/);
    const unchosen = packagingPlan(item, { ...newPackage(item), innerQty: "2" }, { regKey: "afman", mode: "airPax" });
    expect(unchosen.warnings.join(" ")).toMatch(/choice of names.*A4\.5\.3\.2/);
    const pkg = { ...newPackage(item), innerQty: "2", psn: "DRY ICE" };
    const plan = packagingPlan(item, pkg, { regKey: "afman", mode: "airPax" });
    expect(plan.marks.find((m) => m.key === "psn")?.text ?? "").not.toMatch(/ or /);
    expect(plan.warnings.join(" ")).not.toMatch(/choice of names/);
    const { lines } = declarationLines([pkg], A.items, { regKey: "afman", mode: "airPax" });
    expect(lines[0].psn).toBe("DRY ICE");
  });

  test("the choice is saved in the declaration file", async () => {
    const item = byName(C, /^Carbon dioxide, solid or Dry ice/);
    const decl = { ...blankDeclaration("cfr"), lines: [{ ...newLine(item, "cfr"), psn: "Dry ice", quantity: "1" }] };
    const xml = declarationToXml(decl, "cfr", C.items);
    expect(xml).toMatch(/<Description>UN1845, Dry ice, 9<\/Description>/);
    const back = await declarationFromXml(xml, async () => C.items);
    expect((back.decl || back).lines[0].psn).toBe("Dry ice");
  });

  test("declaration page: pick the name from the list", async () => {
    localStorage.setItem("hazref.regulation", "cfr");
    window.location.hash = "#/declaration";
    render(<App />);
    await act(() => loadRegulation("cfr"));
    fireEvent.change(screen.getByRole("searchbox", { name: "Add a hazardous material" }), { target: { value: "1090" } });
    fireEvent.click(await screen.findByRole("button", { name: /UN1090/ }));
    expect(screen.queryByLabelText(/Proper shipping name \(required\)/)).not.toBeInTheDocument(); // acetone: no choice
    fireEvent.change(screen.getByRole("searchbox", { name: "Add a hazardous material" }), { target: { value: "1845" } });
    fireEvent.click((await screen.findAllByRole("button", { name: /UN1845 Carbon dioxide, solid or Dry ice/ }))[0]);
    const select = screen.getByLabelText(/Proper shipping name \(required\)/);
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Choose one of the names in this entry…", "Carbon dioxide, solid", "Dry ice"]);
    fireEvent.change(select, { target: { value: "Dry ice" } });
    const saved = JSON.parse(localStorage.getItem("hazref.declaration.cfr")).lines;
    expect(saved[saved.length - 1].psn).toBe("Dry ice");
  });
});
