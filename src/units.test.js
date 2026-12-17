import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { convert, formatQuantity, unitsFor } from "./utils/units";
import UnitConverter from "./components/UnitConverter";

describe("convert", () => {
  test("mass, volume and pressure with exact factors", () => {
    expect(convert(1, "lb", "kg")).toBeCloseTo(0.45359237, 10);
    expect(convert(1, "kg", "lb")).toBeCloseTo(2.20462262, 7);
    expect(convert(1, "ton", "lb")).toBeCloseTo(2000, 8);
    expect(convert(1, "gal", "L")).toBeCloseTo(3.785411784, 10);
    expect(convert(1, "gal", "in3")).toBeCloseTo(231, 8);
    expect(convert(500, "mL", "floz")).toBeCloseTo(16.907, 3);
    expect(convert(2216, "psi", "kPa")).toBeCloseTo(15278.8, 1);
    expect(convert(1, "atm", "psi")).toBeCloseTo(14.696, 3);
  });

  test("liquid volume ↔ weight through specific gravity", () => {
    expect(convert(1, "L", "kg", { sg: 1 })).toBeCloseTo(1, 10);
    expect(convert(5, "gal", "lb", { sg: 0.79 })).toBeCloseTo(32.96, 2); // acetone
    expect(convert(10, "kg", "L", { sg: 1.84 })).toBeCloseTo(5.435, 3); // sulfuric acid
    expect(convert(1, "L", "kg", { sg: "" })).toBeNull();
    expect(convert(1, "psi", "kg", { sg: 1 })).toBeNull();
  });

  test("units offered for each state", () => {
    expect(unitsFor("solid", "mass")).toContain("lb");
    expect(unitsFor("solid", "volume")).toEqual([]);
    expect(unitsFor("gas", "pressure")).toEqual(["kPa", "MPa", "bar", "psi", "atm"]);
  });

  test("formatQuantity", () => {
    expect(formatQuantity(3.785411784)).toBe("3.78541");
    expect(formatQuantity(15278.82)).toBe("15,278.8");
    expect(formatQuantity(null)).toBe("—");
  });
});

describe("UnitConverter", () => {
  const result = () => screen.getByTestId("unit-result").textContent;

  test("converts what you have to what you want, and lists every unit", () => {
    render(<UnitConverter />);
    expect(result()).toBe("3.78541 L"); // 1 gal
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Unit you want"), { target: { value: "lb" } });
    fireEvent.change(screen.getByLabelText(/^Specific gravity/), { target: { value: "0.79" } });
    expect(result()).toBe("32.9643 lb");
    expect(screen.getByRole("row", { name: /US quarts/ })).toHaveTextContent("20");
  });

  test("solid offers weights only; gas pressure stays in pressure units", () => {
    render(<UnitConverter />);
    fireEvent.click(screen.getByLabelText("Solid"));
    expect(screen.queryByLabelText(/^Specific gravity/)).not.toBeInTheDocument();
    expect(within(screen.getByLabelText("Unit you have")).queryByText("liters (L)")).not.toBeInTheDocument();
    expect(result()).toBe("0.453592 kg");

    fireEvent.click(screen.getByLabelText("Gas"));
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "2216" } });
    expect(result()).toBe("15,278.8 kPa");
    expect(within(screen.getByLabelText("Unit you want")).queryByText("pounds (lb)")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Unit you have"), { target: { value: "lb" } });
    expect(screen.getByLabelText("Unit you want").value).toBe("kg");
  });
});
