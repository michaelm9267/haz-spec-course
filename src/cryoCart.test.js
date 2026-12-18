import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import App from "./App";
import { loadRegulation } from "./regulations/RegulationContext";
import { containersFor, declarationLines, newPackage, packagingPlan } from "./utils/packaging";
import PackageDrawing, { touches } from "./components/PackageDrawing";
import { CRYO_CARTS } from "./utils/cryoCart";

let A;
let C;
beforeAll(async () => {
  [A, C] = await Promise.all([loadRegulation("afman"), loadRegulation("cfr")]);
});
beforeEach(() => {
  window.location.hash = "";
  localStorage.clear();
});

const find = (data, un) => data.items.find((i) => i.un === un && i.hazardClass);
const cart = (item, cryoCart, o = {}) => ({ ...newPackage(item), state: "gas", container: "cryoCart", cryoCart, innerQty: "189", unit: "L", ...o });
const plan = (item, p, regKey = "afman") => packagingPlan(item, p, { regKey, mode: "airCao" });

describe("LOX/LIN cart (AFMAN A6.11)", () => {
  test("offered only for liquid oxygen or nitrogen under AFMAN", () => {
    expect(containersFor("gas", { item: find(A, "UN1073"), regKey: "afman" })).toContain("cryoCart");
    expect(containersFor("gas", { item: find(A, "UN1977"), regKey: "afman" })).toContain("cryoCart");
    expect(containersFor("gas", { item: find(A, "UN1066"), regKey: "afman" })).not.toContain("cryoCart");
    expect(containersFor("gas", { item: find(C, "UN1073"), regKey: "cfr" })).not.toContain("cryoCart");
    expect(containersFor("gas")).toEqual(["cyl", "cylWood", "cylFiber"]);
    // a saved cart under 49 CFR falls back to a cylinder
    expect(plan(find(C, "UN1073"), cart(find(C, "UN1073"), "tmu70"), "cfr").shape).toBe("cylinder");
  });

  test("LOX in a TMU-70/M: the A6.11.2 steps, vent rate and arrows, 2.2 + 5.1 labels", () => {
    const lox = find(A, "UN1073");
    const p = plan(lox, cart(lox, "tmu70"));
    expect(p.shape).toBe("cart");
    expect(p.warnings).toEqual([]);
    const steps = p.packaging.map((s) => `${s.text} (${s.cite})`).join("\n");
    expect(steps).toMatch(/TMU-70\/M.*A6\.11\.2\.8/);
    expect(steps).toMatch(/T\.O\. 37C2-8-1-127/);
    expect(steps).toMatch(/Figure A3\.4/);
    expect(steps).toMatch(/15 ft.*no rubber tubing for liquid oxygen.*A3\.3\.2\.16\.2/);
    expect(steps).toMatch(/Additional Handling Information.*A17\.5\.2/);
    expect(p.marks.map((m) => m.key)).toEqual(["psn", "address", "ident", "arrows", "ventRate"]);
    expect(p.marks.find((m) => m.key === "ventRate").cite).toBe("AFMAN 24-604, A14.4.2.3");
    expect(p.labels.map((l) => l.code)).toEqual(expect.arrayContaining(["2.2", "5.1"]));
    expect(p.notes.join(" ")).toMatch(/OXYGEN.*A15\.4\.2\.1/);
    expect(p.notes.join(" ")).toMatch(/grease, oil.*A6\.11\.1/);
  });

  test("LIN: no LOX trailer, the supplemental oxygen note; MIL-T-38170 and 500 gal notes", () => {
    const lin = find(A, "UN1977");
    expect(plan(lin, cart(lin, "tmu70")).warnings.join(" ")).toMatch(/LOX servicing trailer.*A6\.11\.2\.8/);
    expect(plan(lin, cart(lin, "trailer500")).notes.join(" ")).toMatch(/Up to three.*A6\.11\.2\.18/);
    expect(plan(lin, cart(lin, "tmu27")).notes.join(" ")).toMatch(/40 psig.*5 psig.*A6\.11\.2\.13/);
    expect(plan(lin, cart(lin, "c1")).notes.join(" ")).toMatch(/supplemental oxygen.*A22\.1\.3/);
    expect(plan(lin, cart(lin, "")).warnings.join(" ")).toMatch(/Choose the cart/);
    // the declaration's packing type names the cart
    const [line] = declarationLines([cart(lin, "nru5e")], { [lin.id]: lin }, { regKey: "afman", mode: "airCao" }).lines;
    expect(line.packageType).toBe("NRU-5/E tank");
  });

  test("every cart type draws, with no mark or label touching another", () => {
    const lox = find(A, "UN1073");
    Object.keys(CRYO_CARTS).forEach((k) => {
      const view = renderToStaticMarkup(<PackageDrawing plan={plan(lox, cart(lox, k))} item={lox} air />);
      expect(view).toMatch(new RegExp(CRYO_CARTS[k].short.replace(/[/()]/g, "\\$&")));
      const boxes = [...view.matchAll(/data-box="([^:"]+):([^"]+)"/g)].map(([, key, v]) => {
        const [x, y, w, h] = v.split(",").map(Number);
        return { key, x, y, w, h };
      });
      expect(boxes.length).toBeGreaterThanOrEqual(7);
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(`${a.key}/${b.key} ${touches(a, b, 2)}`).toBe(`${a.key}/${b.key} false`)));
    });
  });

  test("packaging guide: pick the cart and its type", async () => {
    const lox = find(A, "UN1073");
    localStorage.setItem("hazref.regulation", "afman");
    localStorage.setItem("hazref.packaging.afman", JSON.stringify({ mode: "airCao", packages: [{ ...newPackage(lox), state: "gas" }] }));
    window.location.hash = "#/packaging";
    render(<App />);
    await act(() => loadRegulation("afman"));
    const card = screen.getByRole("region", { name: new RegExp(`${lox.un} `) });
    fireEvent.change(within(card).getByLabelText(/^Packaging/), { target: { value: "cryoCart" } });
    fireEvent.change(within(card).getByLabelText(/^Cart, trailer or tank/), { target: { value: "tmu70" } });
    expect(within(card).getByText(/TMU-70\/M \(MIL-A-85415\) LOX servicing trailer/)).toBeInTheDocument();
    expect(within(card).getByRole("img", { name: /UN1073/ })).toBeInTheDocument();
  });
});

describe("gas cylinders mounted on a servicing cart (AFMAN A3.3.2.13)", () => {
  const bottles = (item, o = {}) => ({ ...newPackage(item), state: "gas", container: "gasCart", cartBottles: "6", innerQty: "9", unit: "kg", ...o });

  test("offered for Division 2.2 gases under AFMAN, not for LOX/LIN, flammable gas or 49 CFR", () => {
    expect(containersFor("gas", { item: find(A, "UN1066"), regKey: "afman" })).toContain("gasCart");
    expect(containersFor("gas", { item: find(A, "UN1002"), regKey: "afman" })).toContain("gasCart");
    expect(containersFor("gas", { item: find(A, "UN1073"), regKey: "afman" })).not.toContain("gasCart");
    expect(containersFor("gas", { item: find(A, "UN1049"), regKey: "afman" })).not.toContain("gasCart");
    expect(containersFor("gas", { item: find(C, "UN1066"), regKey: "cfr" })).not.toContain("gasCart");
  });

  test("nitrogen bottle cart: the mounted-cylinder steps, stamped spec mark, 2.2 label, A22.1.3", () => {
    const n2 = find(A, "UN1066");
    const p = plan(n2, bottles(n2, { cylSpec: "DOT 3AA", cartManifold: true }));
    expect(p.shape).toBe("gasCart");
    expect(p.warnings).toEqual([]);
    const steps = p.packaging.map((s) => `${s.text} (${s.cite})`).join("\n");
    expect(steps).toMatch(/6 cylinders secured in the cart's holders.*A3\.3\.2\.13, A3\.3\.2\.3\.4/);
    expect(steps).toMatch(/manifold.*178\.74.*A3\.3\.2\.5/);
    expect(steps).toMatch(/MIL-STD-101.*A3\.3\.2\.8/);
    expect(steps).toMatch(/Net quantity in each cylinder: 9 kg; 6 cylinders on the cart/);
    expect(p.marks.map((m) => m.key)).toEqual(["psn", "address", "ident", "spec"]);
    expect(p.labels.map((l) => l.code)).toEqual(["2.2"]);
    expect(p.notes.join(" ")).toMatch(/supplemental oxygen.*A22\.1\.3/);
    expect(p.notes.join(" ")).not.toMatch(/DD Form 2521/);
    // a cylinder that needs an outer packaging can't ride on the cart (A3.3.2.7)
    expect(plan(n2, bottles(n2, { cylSpec: "DOT 3HT" })).warnings.join(" ")).toMatch(/A3\.3\.2\.7/);
    const [line] = declarationLines([bottles(n2)], { [n2.id]: n2 }, { regKey: "afman", mode: "airCao" }).lines;
    expect(line.packageType).toBe("Cylinders mounted on a cart");
  });

  test("draws the cart with no mark or label touching another", () => {
    const n2 = find(A, "UN1066");
    ["1", "6"].forEach((n) => {
      const view = renderToStaticMarkup(<PackageDrawing plan={plan(n2, bottles(n2, { cartBottles: n }))} item={n2} air />);
      expect(view).toMatch(new RegExp(`${n} cylinders?`));
      const boxes = [...view.matchAll(/data-box="([^:"]+):([^"]+)"/g)].map(([, key, v]) => {
        const [x, y, w, h] = v.split(",").map(Number);
        return { key, x, y, w, h };
      });
      expect(boxes.length).toBeGreaterThanOrEqual(5);
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(`${a.key}/${b.key} ${touches(a, b, 2)}`).toBe(`${a.key}/${b.key} false`)));
    });
  });
});
