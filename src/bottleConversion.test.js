import { fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App";
import { BOTTLE_CONSTANTS, BOTTLE_DEFAULTS, BOTTLE_GASES, bottleConversion, fixed, gasGravity, validateBottle } from "./utils/bottleConversion";

const calc = (o = {}) => bottleConversion({ ...BOTTLE_DEFAULTS, ...o });

describe("gas bottle conversion (Bottle Conversion Page.xls)", () => {
  test("the workbook's Oxygen example: 1 cylinder, r 1.75 in, h 10 in, 1410 PSI", () => {
    const { result, errors } = calc();
    expect(errors).toBeUndefined();
    expect(result.specificGravity).toBe(1.103);
    expect(result.totalVolumeIn3).toBeCloseTo(96.22375, 10);
    expect(result.totalVolumeFt3).toBeCloseTo(0.05568504050925926, 15);
    expect(result.totalGasLb).toBeCloseTo(0.44340759322222223, 14);
    expect(result.totalGasKg).toBeCloseTo(0.2011296842856, 13);
  });

  test("uses the workbook constants, not Math.PI or other factors", () => {
    expect(BOTTLE_CONSTANTS).toMatchObject({ pi: 3.142, cubicInchesPerCubicFoot: 1728, gasWeightFactor: 0.00512, kilogramsPerPound: 0.4536 });
  });

  test("gas list: 18 gases with the workbook's values, Methyl Chloride spelled correctly", () => {
    expect(BOTTLE_GASES).toHaveLength(18);
    expect(gasGravity("Methyl Chloride")).toBe(1.738);
    expect(gasGravity("Methy Chloride")).toBeUndefined();
    expect(gasGravity("Sulfur Dioxide")).toBe(2.208);
    expect(gasGravity("Hydrogen")).toBe(0.069);
  });

  test("2 identical cylinders double the volumes and gas weights (count applied once)", () => {
    const one = calc().result;
    const two = calc({ count: "2" }).result;
    expect(two.volumePerCylinderIn3).toBeCloseTo(one.volumePerCylinderIn3, 12);
    for (const k of ["totalVolumeIn3", "totalVolumeFt3", "totalGasLb", "totalGasKg"]) expect(two[k]).toBeCloseTo(one[k] * 2, 12);
  });

  test("equivalent PSI and kPa give the same results", () => {
    const psi = calc().result;
    const kpa = calc({ pressure: String(1410 * BOTTLE_CONSTANTS.kpaPerPsi), pressureUnit: "kpa" }).result;
    expect(kpa.pressurePsi).toBeCloseTo(1410, 9);
    expect(kpa.totalGasKg).toBeCloseTo(psi.totalGasKg, 12);
    expect(kpa.totalGasLb).toBeCloseTo(psi.totalGasLb, 12);
  });

  test("zero pressure gives zero gas", () => {
    const { result } = calc({ pressure: "0" });
    expect(result.totalGasLb).toBe(0);
    expect(result.totalGasKg).toBe(0);
    expect(result.totalVolumeIn3).toBeGreaterThan(0);
  });

  test.each([
    [{ radius: "0" }, "radius"],
    [{ radius: "-1" }, "radius"],
    [{ height: "" }, "height"],
    [{ height: "abc" }, "height"],
    [{ count: "0" }, "count"],
    [{ count: "1.5" }, "count"],
    [{ count: "" }, "count"],
    [{ pressure: "-5" }, "pressure"],
    [{ pressure: "" }, "pressure"],
    [{ pressure: "Infinity" }, "pressure"],
    [{ gas: "Unobtainium" }, "gas"],
    [{ pressureUnit: "bar" }, "pressure"],
  ])("rejects %p", (input, field) => {
    const r = calc(input);
    expect(r.result).toBeUndefined();
    expect(validateBottle({ ...BOTTLE_DEFAULTS, ...input })[field]).toEqual(expect.any(String));
  });

  test("never returns Infinity or NaN for huge inputs", () => {
    const r = calc({ radius: "1e200", height: "1e200" });
    expect(r.result).toBeUndefined();
    expect(r.errors.form).toMatch(/too large/);
  });

  test("display rounding", () => {
    const { result } = calc();
    expect(fixed(result.totalGasKg, 4)).toBe("0.2011");
    expect(fixed(result.totalGasLb, 4)).toBe("0.4434");
    expect(fixed(result.totalVolumeIn3, 5)).toBe("96.22375");
    expect(fixed(result.totalVolumeFt3, 8)).toBe("0.05568504");
    expect(fixed(NaN, 2)).toBe("—");
  });
});

describe("gas bottle conversion tab", () => {
  const openTab = async () => {
    window.location.hash = "#/calculators?calc=bottle";
    render(<App />);
    return screen.findByRole("heading", { name: "Gas bottle conversion" });
  };

  test("defaults show the workbook result; inline errors and Reset", async () => {
    await openTab();
    const panel = screen.getByRole("region", { name: "Gas bottle conversion" });
    expect(within(panel).getByLabelText("Gas")).toHaveValue("Oxygen");
    expect(within(panel).getByText("1.103", { selector: "output" })).toBeInTheDocument();
    expect(within(panel).getByText("0.2011 kg")).toBeInTheDocument();
    expect(within(panel).getByText("96.22375 in³")).toBeInTheDocument();
    expect(within(panel).getByText("0.05568504 ft³")).toBeInTheDocument();

    const radius = within(panel).getByLabelText("Cylinder radius (not diameter)");
    fireEvent.change(radius, { target: { value: "0" } });
    expect(radius).toHaveAttribute("aria-invalid", "true");
    expect(within(panel).getByText("Enter a radius greater than 0 inches.")).toBeInTheDocument();
    expect(within(panel).queryByText(/kg$/)).not.toBeInTheDocument();
    expect(panel.textContent).not.toMatch(/NaN|Infinity/);

    fireEvent.change(within(panel).getByLabelText("Gas"), { target: { value: "Helium" } });
    expect(within(panel).getByText("0.138", { selector: "output" })).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole("button", { name: "Reset" }));
    expect(within(panel).getByLabelText("Gas")).toHaveValue("Oxygen");
    expect(within(panel).getByLabelText("Cylinder radius (not diameter)")).toHaveValue(1.75);
    expect(within(panel).getByText("0.2011 kg")).toBeInTheDocument();
  });

  test("kPa input gives the same result as the PSI equivalent", async () => {
    await openTab();
    const panel = screen.getByRole("region", { name: "Gas bottle conversion" });
    fireEvent.change(within(panel).getByLabelText("Pressure unit"), { target: { value: "kpa" } });
    fireEvent.change(within(panel).getByLabelText("Pressure"), { target: { value: String(1410 * BOTTLE_CONSTANTS.kpaPerPsi) } });
    expect(within(panel).getByText("0.2011 kg")).toBeInTheDocument();
  });
});
