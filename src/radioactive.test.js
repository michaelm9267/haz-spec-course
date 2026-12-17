import { fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App";
import { activityFraction, afmanNuclides, cfrNuclides, limitedActivity, transportIndex } from "./utils/radioactive";
import afman from "../public/data/afman/containers/attachment-11.json";
import cfr from "../public/data/cfr/sections/173.435.json";

test("reads A1 and A2 from both regulation tables without confusing footnotes with values", () => {
  for (const nuclides of [afmanNuclides(afman), cfrNuclides(cfr)]) {
    expect(nuclides.length).toBeGreaterThan(300);
    expect(nuclides.find((row) => row.name === "Br-77")).toMatchObject({ a1: 3, a2: 3 });
    expect(nuclides.find((row) => row.name === "Ir-192")).toMatchObject({ a1: null, a2: 0.6 });
    expect(nuclides.find((row) => row.name === "Re-187")).toMatchObject({ a1: Infinity, a2: Infinity });
  }
});

test("checks single and mixed activity without rounding the contributions", () => {
  expect(activityFraction("460", "GBq", 3) + activityFraction("0.25", "TBq", 0.6)).toBeCloseTo(0.57);
  expect(activityFraction("600", "GBq", 0.6)).toBe(1);
  expect(activityFraction("", "TBq", 1)).toBeNull();
  expect(activityFraction("-1", "TBq", 1)).toBeNull();
  expect(activityFraction("1", "TBq", Infinity)).toBe(0);
});

test("uses the limited-quantity package limits and includes both tritiated-water boundaries", () => {
  expect(limitedActivity("solid-other", 1)).toBe(0.001);
  expect(limitedActivity("liquid", 1)).toBe(0.0001);
  expect(limitedActivity("tritium-gas", 40)).toBe(0.8);
  expect(limitedActivity("tritiated-water", null, "0.00369")).toBe(37);
  expect(limitedActivity("tritiated-water", null, "0.0037")).toBe(3.7);
  expect(limitedActivity("tritiated-water", null, "0.037")).toBe(3.7);
  expect(limitedActivity("tritiated-water", null, "0.038")).toBe(0.037);
  expect(limitedActivity("tritiated-water", null, "")).toBeNull();
});

test("calculates TI at one meter, rounds upward and uses the higher label category", () => {
  expect(transportIndex("0.005", "mrem/h", "0.5")).toMatchObject({ index: 0, category: "I-White" });
  expect(transportIndex("0.0005", "mSv/h", "0.005")).toMatchObject({ index: 0, category: "I-White" });
  expect(transportIndex("0.00051", "mSv/h", "")).toMatchObject({ index: 0.1, category: null });
  expect(transportIndex("0.008", "mSv/h", "0.6")).toMatchObject({ index: 0.8, category: "III-Yellow" });
  expect(transportIndex("1.01", "mrem/h", "0.1")).toMatchObject({ index: 1.1, category: "III-Yellow" });
  expect(transportIndex("0.008", "mSv/h", "0.1", true)).toMatchObject({ category: "III-Yellow" });
  expect(transportIndex("0.008", "mSv/h", "")).toMatchObject({ category: null });
  expect(transportIndex("", "mSv/h", "")).toBeNull();
});

test("exposes the three calculators through the Calculators route", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => afman });
  window.location.hash = "#/calculators?calc=radionuclide";
  try {
    render(<App />);
    const choose = async (symbol) => {
      const select = await screen.findByLabelText("Radionuclide", { exact: true, selector: "select" });
      const option = within(select).getByRole("option", { name: symbol });
      fireEvent.change(select, { target: { value: option.value } });
    };
    const enter = (name, value) => fireEvent.change(screen.getByLabelText(name, { exact: true }), { target: { value } });
    await choose("Br-77");
    enter("Activity unit", "TBq");
    enter("Activity", "3");
    expect(screen.getByText(/within type a activity limit/i)).toBeInTheDocument();
    enter("Radionuclide check", "rq");
    await choose("Silver-112");
    enter("Activity unit", "TBq");
    enter("Activity", "3.7");
    expect(screen.getByText(/meets or exceeds the reportable quantity/i)).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: "Calculator" }), { target: { value: "limited-quantity" } });
    await choose("Br-77");
    enter("Activity unit", "TBq");
    enter("Activity", "0.004");
    expect(screen.getByText(/exceeds the activity limit/i)).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox", { name: "Calculator" }), { target: { value: "transport-index" } });
    enter("Maximum dose rate at 1 meter", "0.008");
    enter("Maximum surface dose rate (optional)", "0.6");
    expect(screen.getByText("0.8 · III-Yellow")).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
    window.location.hash = "";
  }
});
