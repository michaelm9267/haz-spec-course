import { act, fireEvent, render, screen } from "@testing-library/react";
import App from "./App";
import afman from "./regulations/afman";
import { loadRegulation } from "./regulations/RegulationContext";
import { blankDeclaration, newLine } from "./utils/declaration";
import { autoHandlingText, handlingNeeds, handlingStatements } from "./utils/handling";

let A;
beforeAll(async () => {
  A = await afman.load();
});
beforeEach(() => {
  window.location.hash = "";
  localStorage.clear();
});

const un = (code, re) => A.items.find((i) => i.un === code && i.hazardClass && (!re || re.test(i.name)));
const line = (item, o = {}) => ({ ...newLine(item, "afman"), quantity: "1", ...o });
const text = (...lines) => autoHandlingText(lines, A.items, "afman").split("\n");

describe("Additional Handling Information from the UN number (AFMAN Key 19)", () => {
  test("Class 2 cylinder: orientation (19.4.1), vertical unless horizontal is chosen", () => {
    const nitrogen = un("UN1066");
    expect(text(line(nitrogen))).toEqual(["UN1066: Ship valve up in vertical position"]);
    expect(text(line(nitrogen, { handling: { orientation: "horizontal" } }))).toEqual(["UN1066: Ship in horizontal position"]);
    // aerosols aren't cylinders
    expect(handlingNeeds(un("UN1950"), {}, "afman").orientation).toBe(false);
  });

  test("cryogenic liquid: venting statement and vent valve (19.4.3), no orientation line", () => {
    const lin = A.items.find((i) => /REFRIGERATED LIQUID/i.test(i.name) && i.hazardClass?.startsWith("2"));
    expect(text(line(lin, { handling: { ventLocation: "Top of dewar" } }))).toEqual([
      `${lin.un}: Vent valve: Top of dewar`,
      `${lin.un}: Vent container to outside of aircraft. Aircrew members monitor vent valves during flight.`,
    ]);
    expect(text(line(lin, { handling: { venting: "excepted" } }))).toEqual([`${lin.un}: Container is excepted from venting.`]);
  });

  test("organic peroxide: sunlight statement (19.6.2); temperature controlled entries ask for both temperatures (19.6.1)", () => {
    const peroxide = A.items.find((i) => i.hazardClass === "5.2" && !/TEMPERATURE CONTROLLED/i.test(i.name));
    expect(handlingStatements(line(peroxide), peroxide)).toEqual(["Protect from direct sunlight and all sources of heat and place in adequately ventilated area"]);
    const cold = A.items.find((i) => i.hazardClass === "5.2" && /TEMPERATURE CONTROLLED/i.test(i.name));
    expect(handlingStatements(line(cold), cold)).toContain("Control temperature: __ °C; Emergency temperature: __ °C");
    expect(handlingStatements(line(cold, { handling: { controlTemp: "-10", emergencyTemp: "-5", sample: true } }), cold)).toEqual(
      expect.arrayContaining(["Control temperature: -10 °C; Emergency temperature: -5 °C", "SAMPLE"])
    );
  });

  test("Class 1: NEWQD, Otto Fuel II, hypergolic statements, and A27 grandfathered munitions (19.3)", () => {
    const ammo = A.items.find((i) => i.hazardClass?.startsWith("1.4"));
    const s = handlingStatements(line(ammo, { packing: "A27.2", handling: { newqd: "22.23", ottoFuel: true, hypergolic: "escort" } }), ammo);
    expect(s[0]).toBe("NEWQD: 22.23 kg");
    expect(s[1]).toMatch(/^Contains Otto Fuel II as a liquid propellant/);
    expect(s[2]).toMatch(/^Exercise extreme caution in handling this item/);
    expect(s[3]).toBe("Technical escort required.");
    expect(s[4]).toBe("Government-owned goods packaged before January 1, 1990.");
  });

  test("general entries: CAA, DOT-SP, SDS subsidiary hazard, kit, dry ice (19.1, 19.2, 19.8.4, Key 14)", () => {
    const acetone = un("UN1090");
    expect(text(line(acetone))).toEqual([""]); // nothing applies: the box stays empty
    expect(
      handlingStatements(line(acetone, { handling: { caa: true, dotSp: "12345", subsidiarySource: "SDS", kit: true, kitPiece: "3", dryIceKg: "2" } }), acetone)
    ).toEqual([
      "PACKAGING AUTHORIZED BY COMPETENT AUTHORITY OF THE UNITED STATES OF AMERICA (USA).",
      "Hazard Class Label exempted by DOT-SP 12345",
      "Subsidiary hazard Assigned Per SDS",
      "Item is a kit",
      "contained in kit piece number 3",
      "Dry Ice, Class 9, 2 kg (4.4 lb)",
    ]);
    // a Table A4.1 KIT entry isn't flagged as a kit again
    const kit = A.items.find((i) => /\bKIT\b/i.test(i.name) && i.hazardClass);
    expect(handlingStatements(line(kit, { handling: { kit: true } }), kit)).not.toContain("Item is a kit");
  });

  test("non-pressurized gas samples (“not refrigerated liquid”) get no cryogenic or orientation statement", () => {
    ["UN3167", "UN3168", "UN3169"].forEach((code) => {
      const sample = un(code);
      expect(handlingNeeds(sample)).toMatchObject({ cryogenic: false, orientation: false });
      expect(handlingStatements(line(sample), sample)).toEqual([]);
    });
    // a real cryogenic liquid still gets its vent statement
    expect(handlingNeeds(un("UN1977"))).toMatchObject({ cryogenic: true, orientation: false });
  });

  test("each statement is its own line, with the UN number it belongs to; only AFMAN", () => {
    const s = text(line(un("UN1066")), line(un("UN1090"), { handling: { caa: true } }));
    expect(s).toEqual(["UN1066: Ship valve up in vertical position", "UN1090: PACKAGING AUTHORIZED BY COMPETENT AUTHORITY OF THE UNITED STATES OF AMERICA (USA)."]);
    expect(autoHandlingText([line(un("UN1066"))], A.items, "cfr")).toBe("");
  });

  test("declaration page: the box fills from the line, and the line's details change it", async () => {
    const nitrogen = un("UN1066");
    localStorage.setItem("hazref.declaration.afman", JSON.stringify({ ...blankDeclaration("afman"), lines: [line(nitrogen)] }));
    window.location.hash = "#/declaration";
    render(<App />);
    await act(() => loadRegulation("afman"));
    expect(screen.getByLabelText(/Additional handling information/).value).toBe("UN1066: Ship valve up in vertical position");
    fireEvent.change(screen.getByLabelText(/^Cylinder orientation/), { target: { value: "horizontal" } });
    expect(screen.getByLabelText(/Additional handling information/).value).toBe("UN1066: Ship in horizontal position");
    fireEvent.click(screen.getByLabelText(/Packaged or classified under a CAA/));
    expect(screen.getByLabelText(/Additional handling information/).value.split("\n")).toEqual([
      "UN1066: PACKAGING AUTHORIZED BY COMPETENT AUTHORITY OF THE UNITED STATES OF AMERICA (USA).",
      "UN1066: Ship in horizontal position",
    ]);
  });
});
