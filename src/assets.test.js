import React, { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import cfr from "./regulations/cfr";
import { ASSETS, findAsset, searchAssets, usualEntry } from "./data-file/assets";
import AssetPicker from "./components/AssetPicker";
import { batteryFor } from "./utils/articles";
import { newPackage, packagingPlan } from "./utils/packaging";

describe("asset list", () => {
  test("covers the common categories, with unique names", () => {
    const cats = new Set(ASSETS.map((a) => a.category));
    ["Forklifts and material handling", "UTVs, ATVs and motorcycles", "Carts", "AGE (Aerospace Ground Equipment)", "Aircraft loaders and flightline vehicles", "Helicopters and aircraft", "Drones (UAS)", "Cranes", "Tractors", "Lifts and aerial work platforms", "CE (civil engineering) and construction equipment", "Generators"].forEach((c) =>
      expect(cats.has(c)).toBe(true)
    );
    expect(new Set(ASSETS.map((a) => a.name)).size).toBe(ASSETS.length);
    expect(ASSETS.every((a) => /^[DGJPBL]+$/.test(a.power))).toBe(true);
  });

  test("search: every word must match (name, category or alias), the entry's kind first", () => {
    const fork = searchAssets("10k fork");
    expect(fork.map((a) => a.name)).toEqual(expect.arrayContaining(["10K Forklift", "10K AT Forklift (All Terrain)"]));
    expect(fork.every((a) => /10k/i.test(a.name) || /10k/i.test(a.aliases))).toBe(true);
    expect(searchAssets("humvee")[0].name).toMatch(/HMMWV/); // by alias
    expect(searchAssets("", { prefer: "machinery" })[0].type).toBe("machinery");
    expect(searchAssets("", { prefer: "vehicle" })[0].type).toBe("vehicle");
  });

  test("nothing drops off the list: every category shows for vehicle and machinery entries alike", () => {
    const cats = new Set(ASSETS.map((a) => a.category));
    for (const prefer of ["vehicle", "machinery"]) {
      const shown = new Set(searchAssets("", { prefer }).map((a) => a.category));
      expect([...cats].filter((c) => !shown.has(c))).toEqual([]);
    }
    expect(searchAssets("age").some((a) => a.category.startsWith("AGE"))).toBe(true);
    expect(searchAssets("grader").map((a) => a.name)).toContain("Motor Grader (Cat 12/120M/140)");
    expect(searchAssets("-86")[0].name).toBe("A/M32A-86D Generator Set (-86)");
  });

  test("usual entry from type and power", () => {
    expect(usualEntry(findAsset("808 Generator")).un).toBe("UN3528");
    expect(usualEntry(findAsset("Propane Forklift")).kind).toBe("vehicleGas");
    expect(usualEntry(findAsset("RQ-11 Raven")).un).toBe("UN3171");
    expect(batteryFor(findAsset("RQ-11 Raven"))).toBe("lithiumIon");
  });

  test("a propane forklift under the liquid-fuel vehicle entry gets a note", async () => {
    const C = await cfr.load();
    const liquid = C.items.find((i) => i.un === "UN3166" && /liquid/.test(i.name));
    const p = packagingPlan(liquid, { ...newPackage(liquid), description: "Propane Forklift" }, { regKey: "cfr", mode: "highway" });
    expect(p.notes[0]).toMatch(/usually propane powered.*UN3166 Vehicle, flammable gas powered/);
    const ok = packagingPlan(liquid, { ...newPackage(liquid), description: "6K Forklift" }, { regKey: "cfr", mode: "highway" });
    expect(ok.notes.join(" ")).not.toMatch(/Check you picked the right entry/);
  });
});

describe("AssetPicker", () => {
  const Harness = ({ prefer = "machinery", onPick = () => {} }) => {
    const [v, setV] = useState("");
    return (
      <>
        <AssetPicker value={v} onChange={setV} onPick={onPick} prefer={prefer} />
        <output data-testid="value">{v}</output>
      </>
    );
  };

  test("suggestions narrow as you type; click picks one", () => {
    const picked = jest.fn();
    render(<Harness onPick={picked} />);
    const input = screen.getByRole("combobox", { name: "Item" });
    fireEvent.change(input, { target: { value: "mep 806" } });
    const list = screen.getByRole("listbox");
    const options = within(list).getAllByRole("option");
    expect(options).toHaveLength(1);
    fireEvent.mouseDown(options[0]);
    expect(screen.getByTestId("value").textContent).toBe("MEP-806A/B Generator (60 kW)");
    expect(picked).toHaveBeenCalledWith(expect.objectContaining({ power: "D" }));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  test("arrow keys and Enter pick; anything else can be typed", () => {
    render(<Harness prefer="vehicle" />);
    const input = screen.getByRole("combobox", { name: "Item" });
    fireEvent.change(input, { target: { value: "bomb lift" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByTestId("value").textContent).toBe("MHU-83 Munitions Lift Truck");

    fireEvent.change(input, { target: { value: "Custom Widget Mk 2" } });
    expect(screen.getByText(/will be used as typed/)).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.getByTestId("value").textContent).toBe("Custom Widget Mk 2");
  });
});
