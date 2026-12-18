import React from "react";
import { render, screen } from "@testing-library/react";
import afman from "./regulations/afman";
import cfr from "./regulations/cfr";
import { articleKind, articleMarking } from "./utils/articles";
import { CONTAINERS, newPackage, packagingPlan } from "./utils/packaging";
import { ArticleDrawing } from "./components/PackageDrawing";

let A;
let C;
beforeAll(async () => {
  A = await afman.load();
  C = await cfr.load();
});

const find = (data, un) => data.items.find((i) => i.un === un);
const setup = (data, un, container, regKey) => {
  const item = find(data, un);
  const pkg = { ...newPackage(item), description: "Test item", fuelAmount: "1", container };
  return { item, pkg, kind: articleKind(item, pkg), plan: packagingPlan(item, pkg, { regKey, mode: "air" }) };
};

describe("articleMarking", () => {
  test("AFMAN: an unpackaged engine needs no marks or labels (A14.3.15, A15.1.7)", () => {
    const { plan } = setup(A, "UN3528", "unpacked", "afman");
    // only the DoD identification and address marking (MIL-STD-129R 5.3.2.6), no hazmat marks
    expect(plan.marks.map((m) => m.key)).toEqual(["address", "ident"]);
    expect(plan.marks[0].cite).toBe("MIL-STD-129R, 5.2.2, 5.3.2.6");
    expect(plan.labels).toEqual([]);
  });

  test("AFMAN: a crated vehicle is marked and labeled on the crate", () => {
    const { plan } = setup(A, "UN3166", "crate", "afman");
    expect(plan.marks.map((m) => m.key)).toEqual(["psn", "address", "ident"]);
    expect(plan.labels.map((l) => l.code)).toEqual(["9"]);
  });

  test("AFMAN: a gas-powered engine in a crate gets a 2.1 label", () => {
    const { plan } = setup(A, "UN3529", "crate", "afman");
    expect(plan.labels[0]).toMatchObject({ code: "2.1", cite: "AFMAN 24-604, A15.1.7" });
  });

  test("AFMAN: machinery is always marked, labeled only when enclosed", () => {
    const loose = setup(A, "UN3363", "unpacked", "afman").plan;
    expect(loose.marks.map((m) => m.key)).toEqual(["psn", "address", "ident"]);
    expect(loose.labels).toEqual([]);
    expect(setup(A, "UN3363", "crate", "afman").plan.labels).toHaveLength(1);
  });

  test("49 CFR: vehicles and engines are exempt from marking and labeling (§ 173.220(h))", () => {
    ["UN3166", "UN3171", "UN3528", "UN3529", "UN3530"].forEach((un) => {
      const { plan } = setup(C, un, "crate", "cfr");
      expect(plan.marks).toEqual([]);
      expect(plan.labels).toEqual([]);
      expect(plan.notes.join(" ")).toMatch(/173\.220\(h\)/);
    });
  });

  test("49 CFR: machinery is marked and labeled", () => {
    const item = find(C, "UN3363");
    const m = articleMarking(item, { container: "unpacked" }, { regKey: "cfr", container: CONTAINERS.unpacked });
    expect(m.marks.map((x) => x.key)).toEqual(["psn"]);
    expect(m.labels.map((x) => x.code)).toEqual(["9"]);
  });
});

describe("ArticleDrawing", () => {
  test("shows the item, its crate and numbered marks and labels", () => {
    const { item, kind, plan } = setup(A, "UN3166", "crate", "afman");
    const { container } = render(<ArticleDrawing plan={plan} kind={kind} item={item} />);
    expect(screen.getByRole("img", { name: /UN3166/ })).toBeInTheDocument();
    expect(screen.getByText(/Strong, rigid outer packaging/)).toBeInTheDocument();
    expect(screen.getByText("Military shipping label (MSL)")).toBeInTheDocument();
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect([...container.querySelectorAll(".pkg-callout")].map((c) => c.textContent)).toEqual(["1", "2", "3", "4"]);
  });

  test("says so when nothing is required", () => {
    const { item, kind, plan } = setup(A, "UN3171", "pallet", "afman");
    render(<ArticleDrawing plan={plan} kind={kind} item={item} />);
    expect(screen.getByText("No hazmat marks or labels required as prepared")).toBeInTheDocument();
    // MIL-STD-129R 5.3.2.9: the MSL and identification label still go on the vehicle
    expect(screen.getByText(/Marking board: military shipping label/)).toBeInTheDocument();
    expect(plan.marks.find((m) => m.key === "address").cite).toBe("MIL-STD-129R, 5.2.2, 5.3.2.9");
    expect(screen.getByText("Pallet or skid")).toBeInTheDocument();
  });
});

describe("why nothing is required", () => {
  test("AFMAN: an unpackaged generator quotes A14.3.15 and A15.1.7", () => {
    const { item, kind, plan } = setup(A, "UN3528", "unpacked", "afman");
    expect(plan.exempt.marks).toMatchObject({ cite: "AFMAN 24-604, A14.3.15", text: expect.stringMatching(/do not require markings/) });
    expect(plan.exempt.labels).toMatchObject({ cite: "AFMAN 24-604, A15.1.7", text: expect.stringMatching(/do not require labeling/) });
    render(<ArticleDrawing plan={plan} kind={kind} item={item} />);
    expect(screen.getByText("AFMAN 24-604, A14.3.15 · AFMAN 24-604, A15.1.7")).toBeInTheDocument();
  });

  test("AFMAN: once crated there is no exemption", () => {
    expect(setup(A, "UN3528", "crate", "afman").plan.exempt).toEqual({ marks: null, labels: null });
  });

  test("49 CFR: cites (h)(1) by highway or rail and (h)(2) by air", () => {
    const item = find(C, "UN3528");
    const pkg = { ...newPackage(item), description: "Test item", fuelAmount: "1", container: "unpacked" };
    expect(packagingPlan(item, pkg, { regKey: "cfr", mode: "highway" }).exempt.marks.cite).toBe("49 CFR 173.220(h)(1)");
    expect(packagingPlan(item, pkg, { regKey: "cfr", mode: "airCao" }).exempt.labels.cite).toBe("49 CFR 173.220(h)(2)");
  });
});
