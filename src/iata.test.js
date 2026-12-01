import { render, screen } from "@testing-library/react";
import iata from "./regulations/iata";
import { CERTIFICATIONS, blankDeclaration, checkDeclaration, newLine } from "./utils/declaration";
import { fedexRefuses, fedexVariations } from "./utils/fedex";
import DafForm7507 from "./components/DafForm7507";

let I;
beforeAll(async () => {
  I = await iata.load();
});

const byUn = (un, pg) => I.items.find((i) => i.un === un && (!pg || i.pg === pg));
const filled = (items, o = {}) => ({
  ...blankDeclaration("iata"),
  shipper: "Shipper",
  consignee: "Consignee",
  emergencyPhone: "800-555-0100",
  signatory: "J. Smith",
  lines: items.map((i) => ({ ...newLine(i, "iata"), quantity: "1", packing: "353" })),
  ...o,
});
const texts = (issues) => issues.map((i) => i.text).join("\n");

describe("IATA list from public data", () => {
  test("UN/ID entries only: no NA numbers, no domestic-only (D) entries", () => {
    expect(I.items.length).toBeGreaterThan(2500);
    expect(I.items.every((i) => /^(UN|ID)\d{4}$/.test(i.un))).toBe(true);
    expect(I.items.some((i) => i.symbols.includes("D"))).toBe(false);
    expect(byUn("UN1090")).toBeTruthy();
  });

  test("only A special provisions, and the FedEx variations tab", () => {
    expect(I.provisions.length).toBeGreaterThan(10);
    expect(I.provisions.every((p) => /^A\d+$/.test(p.code))).toBe(true);
    expect(I.variations.map((v) => v.code)).toEqual(expect.arrayContaining(["FX-01", "FX-04", "FX-18"]));
  });
});

describe("FedEx variations", () => {
  test("refused entries", () => {
    expect(fedexRefuses(byUn("UN1001"))).toBe(true); // acetylene, FX-04(d)
    expect(fedexRefuses(byUn("UN0081"))).toBe(true); // 1.1D explosive, FX-01(b)
    expect(fedexRefuses(byUn("UN1017"))).toBe(true); // chlorine, toxic gas, FX-02(b)
  });

  test("accepted with conditions", () => {
    expect(fedexRefuses(byUn("UN2031"))).toBe(false); // nitric acid: only over 40%
    expect(fedexVariations(byUn("UN1072")).some((v) => /DOT31FP/.test(v.why))).toBe(true);
    expect(fedexVariations(byUn("UN3481")).map((v) => v.code)).toContain("FX-05");
    expect(fedexVariations(byUn("UN1090"))).toEqual([]);
  });
});

describe("IATA Shipper's Declaration", () => {
  test("blank declaration is air, IATA certification, packing instruction left for the shipper", () => {
    const d = blankDeclaration("iata");
    expect(d.mode).toBe("airPax");
    expect(d.certification).toBe(CERTIFICATIONS.iata);
    expect(newLine(byUn("UN1090"), "iata").packing).toBe("");
  });

  test("packing instruction is required", () => {
    const decl = filled([byUn("UN1090")]);
    decl.lines[0].packing = "";
    expect(texts(checkDeclaration(decl, I.items, "iata"))).toMatch(/enter the IATA packing instruction/);
  });

  test("FedEx checks only when shipping with FedEx", () => {
    const decl = filled([byUn("UN1001")]);
    expect(texts(checkDeclaration(decl, I.items, "iata"))).not.toMatch(/FedEx/);
    const issues = checkDeclaration({ ...decl, fedex: true }, I.items, "iata");
    expect(issues.some((i) => i.level === "error" && /FX-04/.test(i.text))).toBe(true);
    expect(texts(issues)).toMatch(/FX-18/);
  });

  test("form: IATA footer and certification, no DAF form or checklist", () => {
    const item = byUn("UN1090");
    const decl = { ...filled([item]), reference: "AWB 123-4567", tcn: "TCN1" };
    const { container } = render(<DafForm7507 decl={decl} lines={[{ line: decl.lines[0], item }]} regKey="iata" />);
    const text = container.textContent;
    expect(screen.getByText("AIR WAYBILL NO.")).toBeInTheDocument();
    expect(text).toMatch(/AWB 123-4567/);
    expect(text).toMatch(/IATA DGR SUBSECTION 8\.1 FORMAT/);
    expect(text).toContain(CERTIFICATIONS.iata);
    expect(text).not.toMatch(/DAF FORM 7507/);
    expect(text).not.toMatch(/SHIPPER'S CHECKLIST/);
    expect(text).toMatch(/353/);
  });
});
