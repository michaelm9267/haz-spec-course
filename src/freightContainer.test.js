import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App";
import afman from "./regulations/afman";
import { loadRegulation } from "./regulations/RegulationContext";
import { freightContainerPlan, inaccessibleRule } from "./utils/freightContainer";
import { newPackage, packagingPlan } from "./utils/packaging";

let A;
beforeAll(async () => {
  A = await afman.load();
});
beforeEach(() => {
  window.location.hash = "";
  localStorage.clear();
});

const un = (code, re) => A.items.find((i) => i.un === code && i.hazardClass && (!re || re.test(i.name)));
const entry = (item, o = {}, mode = "airCao") => {
  const pkg = { ...newPackage(item), innerQty: "1", unit: "L", description: "Test item", fuelAmount: "1", ...o };
  return { pkg, item, plan: packagingPlan(item, pkg, { regKey: "afman", mode }) };
};
const fc = (entries, o = {}) => freightContainerPlan({ type: "isu90", entries, ...o });

describe("freight container (AFMAN 1.10.2, 1.11, A14.3.8)", () => {
  test("one label per hazard class inside, Cargo Aircraft Only last when any of it is", () => {
    const cao = A.items.find((i) => i.cargoOnly && i.hazardClass === "3" && !i.forbidden);
    const p = fc([entry(un("UN1203")), entry(un("UN1066")), entry(cao)]);
    expect(p.container.name).toBe("ISU-90");
    expect(p.labels.map((l) => l.code)).toEqual(["3", "2.2", "CAO"]);
    expect(p.labels[0].from).toEqual(expect.arrayContaining(["UN1203", cao.un]));
    expect(p.notes.join(" ")).toMatch(/isn't the outer packaging or an overpack.*1\.10\.2/);
    expect(p.notes.join(" ")).toMatch(/no shipping name or UN number.*A14\.3\.8/);
  });

  test("Attachment 18: contents that need separation can't share one ISU", () => {
    const p = fc([entry(un("UN1830")), entry(un("UN1428"))]);
    expect(p.warnings.join(" ")).toMatch(/UN1830.*UN1428.*463L pallet position.*separate containers/);
  });

  test("a vehicle inside: drain and purge low flash point fuel, take out a wet battery", () => {
    const truck = un("UN3166", /LIQUID/);
    const p = fc([entry(truck, { fuel: "half", fuelType: "gasoline", battery: "wet" })]);
    const w = p.warnings.join("\n");
    expect(w).toMatch(/drain the fuel tank \(A13\.4\.2\.10\)/);
    expect(w).toMatch(/purge the tank.*A13\.4\.2\.10/);
    expect(w).toMatch(/wet \(acid or alkali\) battery.*A13\.4\.3\.3/);
    // the unpackaged vehicle still puts its class on the container
    expect(p.labels.map((l) => l.code)).toEqual(["9"]);
  });

  test("inaccessible: only the 1.11.1–1.11.9 list", () => {
    expect(inaccessibleRule(un("UN1044"))).toMatchObject({ status: "ok", cite: "AFMAN 24-604, 1.11.2" });
    expect(inaccessibleRule(un("UN1066"))).toMatchObject({ status: "conditional", cite: "AFMAN 24-604, 1.11.7" });
    expect(inaccessibleRule(un("UN2915"))).toMatchObject({ status: "ok", cite: "AFMAN 24-604, 1.11.5" });
    expect(inaccessibleRule(un("UN0012"))).toMatchObject({ status: "ok", cite: "AFMAN 24-604, 1.11.6" });
    expect(inaccessibleRule(un("UN1203"))).toMatchObject({ status: "no" });
    const truck = un("UN3166", /LIQUID/);
    expect(inaccessibleRule(truck, { fuel: "residual", fuelType: "diesel" }).status).toBe("ok");
    expect(inaccessibleRule(truck, { fuel: "residual", fuelType: "gasoline" }).status).toBe("no");

    const reachable = fc([entry(un("UN1203"))]);
    expect(reachable.warnings).toEqual([]);
    const locked = fc([entry(un("UN1203"))], { accessible: false });
    expect(locked.warnings.join(" ")).toMatch(/UN1203.*Not on the 1\.11 list/);
  });
});

describe("463L pallet (1.10, A15.1.6, A18.2.4)", () => {
  const pal = (entries, o = {}) => freightContainerPlan({ type: "pallet463l", entries, ...o });

  test("labels must show; the pallet notes replace the container ones; no 1.11 question", () => {
    const p = pal([entry(un("UN1203")), entry(un("UN1066"))], { accessible: false });
    expect(p.container.name).toBe("463L pallet");
    expect(p.labels.map((l) => l.code)).toEqual(["3", "2.2"]);
    expect(p.warnings).toEqual([]); // 1.11 is for closed containers
    const notes = p.notes.join("\n");
    expect(notes).toMatch(/1\.10\.8.*A15\.2\.5/);
    expect(notes).toMatch(/marking board.*A15\.1\.6/);
    expect(notes).toMatch(/food or MREs.*1\.8\.4/);
    expect(notes).toMatch(/isn't a palletized unit load.*Table III/);
    expect(notes).not.toMatch(/A14\.3\.8/);
  });

  test("Attachment 18: O pairs go on separate pallets, X pairs can't share one", () => {
    expect(pal([entry(un("UN1830")), entry(un("UN1428"))]).warnings.join(" ")).toMatch(/UN1830.*UN1428.*pallet position.*A18\.2\.4.*build them on separate pallets/);
  });

  test("a palletized vehicle: drain the tanks (A13.4.2.4)", () => {
    const truck = un("UN3166", /LIQUID/);
    expect(pal([entry(truck, { fuel: "half", fuelType: "diesel" })]).warnings.join(" ")).toMatch(/when palletized, drain the fuel tanks.*A13\.4\.2\.4/);
    expect(pal([entry(truck, { fuel: "residual", fuelType: "diesel" })]).warnings).toEqual([]);
  });
});

describe("packaging guide page", () => {
  test("pick an ISU: the container card shows its labels and the 1.11 table", async () => {
    const gas = un("UN1203");
    const n2 = un("UN1066");
    localStorage.setItem("hazref.regulation", "afman");
    localStorage.setItem(
      "hazref.packaging.afman",
      JSON.stringify({ mode: "airCao", packages: [{ ...newPackage(gas), innerQty: "1", unit: "L" }, newPackage(n2)] })
    );
    window.location.hash = "#/packaging";
    render(<App />);
    await act(() => loadRegulation("afman"));
    expect(screen.queryByRole("region", { name: /Loaded in the/ })).toBeNull();

    fireEvent.change(screen.getByLabelText(/^Freight container/), { target: { value: "isu60" } });
    const card = screen.getByRole("region", { name: "Loaded in the ISU-60" });
    expect(within(card).getByText("Class 3 hazard label")).toBeInTheDocument();
    expect(within(card).getByText("Class 2.2 hazard label")).toBeInTheDocument();
    expect(within(card).getByRole("img", { name: /ISU-60/ })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/where the aircrew can reach it/));
    expect(within(card).getByText(/Can it ride where the aircrew can't reach it/)).toBeInTheDocument();
    expect(within(card).getByRole("alert")).toHaveTextContent(/UN1203.*Not on the 1\.11 list/);

    // a 463L pallet: no aircrew-access checkbox, labels that must show
    fireEvent.change(screen.getByLabelText(/^Freight container/), { target: { value: "pallet463l" } });
    const pallet = screen.getByRole("region", { name: "Built up on a 463L pallet" });
    expect(screen.queryByLabelText(/where the aircrew can reach it/)).toBeNull();
    expect(within(pallet).getByText("Labels that must show")).toBeInTheDocument();
    expect(within(pallet).getByRole("img", { name: /463L pallet built up under its nets/ })).toBeInTheDocument();
  });
});
