// Shipper's declarations saved as XML files and opened again (utils/declarationXml.js).
import fs from "fs";
import path from "path";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import afman from "./regulations/afman";
import cfr from "./regulations/cfr";
import iata from "./regulations/iata";
import { loadRegulation } from "./regulations/RegulationContext";
import { blankDeclaration, newLine } from "./utils/declaration";
import { declarationBaseName, declarationFileName, declarationFromXml, declarationToHtml, declarationToXml, declarationXmlIn, DeclarationFileError, XML_NS } from "./utils/declarationXml";

const data = {};
beforeAll(async () => {
  [data.afman, data.cfr, data.iata] = await Promise.all([afman.load(), cfr.load(), iata.load()]);
});
beforeEach(() => {
  window.location.hash = "";
  localStorage.clear();
});
const itemsFor = (reg) => data[reg].items;
const find = (reg, un) => data[reg].items.find((i) => i.un === un && i.hazardClass);

/** A declaration with every kind of value: text with markup characters and line breaks, booleans, auto fields, nested details. */
const sample = (reg) => {
  const gasoline = find(reg, "UN1203");
  const lithium = find(reg, "UN3480");
  return {
    ...blankDeclaration(reg, null),
    shipper: 'FA5030 773 LRS LGRT\n5257 "A" ST & <BLDG 1>\nJBER, AK 99506',
    shipperPhone: "(907) 552-2131",
    shipperDsn: "317-552-2131",
    consignee: "FB4486 65 LRS\nLAJES FIELD, PT — Açores",
    reference: "TCN FA5030-6340-0001",
    date: "2026-12-07",
    international: true,
    emergencyInfo: undefined,
    additionalInfo: "Keep away from heat\n24 hr: 800-555-0100",
    ergOnForm: true,
    signatory: "J. Smith",
    lines: [
      { ...newLine(gasoline, reg), packages: "4", quantity: "20", rq: true },
      { ...newLine(lithium, reg), packages: "1", quantity: "12.5", unit: "kg", details: { battery: "lithiumIon", batteryCount: "2", diesel: false, fuelAmount: 0 } },
    ],
  };
};

describe.each(["afman", "cfr", "iata"])("%s declaration", (reg) => {
  test("saved and opened again, it is the same declaration", async () => {
    const decl = sample(reg);
    const xml = declarationToXml(decl, reg, itemsFor(reg), { now: new Date("2026-12-07T12:00:00Z") });
    const opened = await declarationFromXml(xml, itemsFor);
    expect(opened.regKey).toBe(reg);
    expect(opened.notes).toEqual([]);
    expect(opened.decl).toEqual(decl);
  });

  test("the file is readable XML with the printed descriptions", () => {
    const xml = declarationToXml(sample(reg), reg, itemsFor(reg));
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
    expect(doc.documentElement.namespaceURI).toBe(XML_NS);
    expect(doc.documentElement.getAttribute("regulation")).toBe(reg);
    const items = doc.getElementsByTagName("Item");
    expect(items).toHaveLength(2);
    expect(items[0].getAttribute("un")).toBe("UN1203");
    expect(items[0].getElementsByTagName("Description")[0].textContent).toMatch(/UN1203, (Gasoline|Motor spirit)/i);
    expect(xml).toContain("&amp; &lt;BLDG 1&gt;");
    expect(xml).toContain('<emergencyInfo auto="true"/>');
  });
});

test("items are matched by UN number and name when the table has changed", async () => {
  const decl = sample("cfr");
  const xml = declarationToXml(decl, "cfr", itemsFor("cfr"));
  // as if the table had been reordered: the saved positions now point at other materials
  const moved = xml.replace(/<id type="number">(\d+)<\/id>/g, (_, id) => `<id type="number">${Number(id) + 1}</id>`);
  const opened = await declarationFromXml(moved, itemsFor);
  expect(opened.decl.lines.map((l) => l.id)).toEqual(decl.lines.map((l) => l.id));
  expect(opened.notes).toHaveLength(2);
  expect(opened.notes[0]).toMatch(/UN1203 .*matched to/);
});

test("an item no longer in the table is left out and reported", async () => {
  const xml = declarationToXml(sample("cfr"), "cfr", itemsFor("cfr")).replace('un="UN1203" name="', 'un="UN9999" name="Gone ');
  const opened = await declarationFromXml(xml.replace(/<id type="number">\d+<\/id>/, '<id type="number">999999</id>'), itemsFor);
  expect(opened.decl.lines).toHaveLength(1);
  expect(opened.notes[0]).toMatch(/UN9999 .*not in the current 49 CFR table/);
});

test("files that aren't declarations are refused", async () => {
  await expect(declarationFromXml("", itemsFor)).rejects.toThrow(DeclarationFileError);
  await expect(declarationFromXml("not xml <", itemsFor)).rejects.toThrow(/valid XML/);
  await expect(declarationFromXml("<invoice/>", itemsFor)).rejects.toThrow(/isn't a HazRef/);
  await expect(declarationFromXml(`<ShippersDeclaration xmlns="${XML_NS}" version="1" regulation="imdg"/>`, itemsFor)).rejects.toThrow(/Unknown regulation/);
  // an entity can't pull in a local file
  const xxe = `<?xml version="1.0"?><!DOCTYPE d [<!ENTITY x SYSTEM "file:///etc/passwd">]><ShippersDeclaration xmlns="${XML_NS}" version="1" regulation="cfr"><Shipment><shipper>&x;</shipper></Shipment><Items/></ShippersDeclaration>`;
  const opened = await declarationFromXml(xxe, itemsFor).catch((e) => e);
  if (!(opened instanceof Error)) expect(opened.decl.shipper).not.toMatch(/root:/);
});

test("a file from a newer version opens, keeping the fields this version knows", async () => {
  const xml = declarationToXml(sample("afman"), "afman", itemsFor("afman"))
    .replace('version="1"', 'version="2"')
    .replace("<Shipment>", "<Shipment>\n    <somethingNew>x</somethingNew>");
  const opened = await declarationFromXml(xml, itemsFor);
  expect(opened.decl.somethingNew).toBeUndefined();
  expect(opened.decl.shipper).toMatch(/^FA5030/);
  expect(opened.notes[0]).toMatch(/newer version/);
});

test("files are named <TCN>_DAF7507 (the form's name for the other regulations)", () => {
  // AFMAN keeps the TCN in the reference box; 49 CFR and IATA have their own TCN field
  expect(declarationFileName({ reference: "fa50306340a0010xx", date: "2026-12-07" }, "afman", "html")).toBe("FA50306340A0010XX_DAF7507.html");
  expect(declarationFileName({ reference: " FA5030 6340/A001 ", date: "2026-12-07" }, "afman")).toBe("FA50306340A001_DAF7507.xml");
  expect(declarationFileName({ tcn: "FB44866340B0020XX", reference: "BOL 12", date: "2026-12-07" }, "cfr")).toBe("FB44866340B0020XX_ShippingPaper.xml");
  expect(declarationFileName({ tcn: "FB44866340B0020XX", date: "2026-12-07" }, "iata")).toBe("FB44866340B0020XX_DGD.xml");
  // no TCN yet: the form and the date
  expect(declarationFileName({ reference: "", date: "2026-12-07" }, "afman")).toBe("DAF7507_2026-12-07.xml");
  expect(declarationBaseName({ reference: "FA50306340A0010XX" }, "afman")).toBe("FA50306340A0010XX_DAF7507");
});

test("the schema in public/ is well-formed XML", () => {
  const xsd = fs.readFileSync(path.join(__dirname, "..", "public", "declaration.xsd"), "utf8");
  expect(new DOMParser().parseFromString(xsd, "application/xml").getElementsByTagName("parsererror")).toHaveLength(0);
});

test("the page saves a declaration to a file and opens one, switching regulation when needed", async () => {
  window.location.hash = "#/declaration";
  const saved = [];
  const created = jest.fn((blob) => {
    saved.push(blob);
    return "blob:declaration";
  });
  const names = [];
  URL.createObjectURL = created;
  URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function remember() {
    names.push(this.download);
  });
  const textOf = (blob) =>
    new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.readAsText(blob);
    });
  render(<App />);
  await act(() => loadRegulation("afman"));
  fireEvent.change(screen.getByLabelText("Shipper (name and address)"), { target: { value: "75 LRS\nHill AFB, UT" } });
  // the data alone, as XML
  fireEvent.click(screen.getByRole("button", { name: "Save XML data" }));
  expect(names[0]).toMatch(/^DAF7507_\d{4}-\d\d-\d\d\.xml$/);
  expect(await textOf(saved[0])).toContain("<shipper>75 LRS\nHill AFB, UT</shipper>");
  // the page: generates the form first, then saves it as shown, with the data inside
  fireEvent.click(screen.getByRole("button", { name: "Save as file" }));
  expect(screen.getByLabelText("Shipper's declaration (editable)")).toBeInTheDocument();
  await waitFor(() => expect(saved).toHaveLength(2), { timeout: 2000 });
  expect(names[1]).toMatch(/^DAF7507_\d{4}-\d\d-\d\d\.html$/);
  const page = await textOf(saved[1]);
  expect(page).toMatch(/^<!DOCTYPE html>/);
  expect(page).toContain("DAF FORM 7507");
  expect(page).not.toContain("contenteditable");
  expect(declarationXmlIn(page)).toContain("<shipper>75 LRS\nHill AFB, UT</shipper>");
  click.mockRestore();

  // open a 49 CFR declaration: the page switches to 49 CFR with the file's contents
  const cfrXml = declarationToXml(sample("cfr"), "cfr", itemsFor("cfr"));
  const input = document.querySelector('input[type="file"]');
  window.confirm = jest.fn(() => true);
  await act(async () => {
    fireEvent.change(input, { target: { files: [new File([cfrXml], "shipment.xml", { type: "application/xml" })] } });
  });
  await waitFor(() => expect(screen.getByRole("status", { name: "" })).toHaveTextContent(/Opened “shipment.xml” \(49 CFR; switched to that regulation\)/));
  await waitFor(() => expect(screen.getByLabelText("Shipper (name and address)").value).toMatch(/^FA5030 773 LRS LGRT/));
  expect(screen.getByLabelText("Consignee (name and address)").value).toMatch(/^FB4486 65 LRS/);

  // a file that isn't a declaration is reported, and the form is left as it was
  await act(async () => {
    fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [new File(["<invoice/>"], "invoice.xml")] } });
  });
  await waitFor(() => expect(screen.getByText(/Couldn't open “invoice.xml”: This XML file isn't a HazRef shipper's declaration/)).toBeInTheDocument());
  expect(screen.getByLabelText("Shipper (name and address)").value).toMatch(/^FA5030/);
});

test("an item with fields missing (older or hand-edited file) gets the defaults", async () => {
  const xml = `<ShippersDeclaration xmlns="${XML_NS}" version="1" regulation="cfr"><Shipment><shipper>X</shipper></Shipment>
    <Items><Item un="UN1203" name="${find("cfr", "UN1203").name}"><quantity>5</quantity></Item></Items></ShippersDeclaration>`;
  const opened = await declarationFromXml(xml, itemsFor);
  expect(opened.decl.lines).toHaveLength(1);
  expect(opened.decl.lines[0]).toMatchObject({ id: find("cfr", "UN1203").id, quantity: "5", technicalName: "", packages: "1" });
  expect(opened.decl.shipper).toBe("X");
  expect(opened.decl.consignee).toBe("");
  // and saving a line like that still gives a description
  expect(declarationToXml({ ...blankDeclaration("cfr", null), lines: [{ id: find("cfr", "UN1203").id, quantity: "5" }] }, "cfr", itemsFor("cfr"))).toMatch(/<Description>UN1203, /);
});

test("a saved page opens again, and only HazRef's pages are accepted", async () => {
  const decl = sample("iata");
  const xml = declarationToXml(decl, "iata", itemsFor("iata"));
  const page = declarationToHtml({ xml, formHtml: '<div class="decl-doc">FORM</div>', css: ".x{}</style><script>bad()</script>" });
  expect(page).not.toMatch(/<\/style><script>bad/);
  // the embedded data can't close its block early, even with </script> in a value
  const tricky = declarationToXml({ ...decl, shipper: "</script><b>x</b>" }, "iata", itemsFor("iata"));
  const trickyPage = declarationToHtml({ xml: tricky, formHtml: "" });
  expect((await declarationFromXml(trickyPage, itemsFor)).decl.shipper).toBe("</script><b>x</b>");
  const opened = await declarationFromXml(page, itemsFor);
  expect(opened.regKey).toBe("iata");
  expect(opened.decl).toEqual(decl);
  await expect(declarationFromXml("<!DOCTYPE html><html><body>hi</body></html>", itemsFor)).rejects.toThrow(/wasn't saved by HazRef/);
});

test("with a TCN, the saved files and the PDF are named <TCN>_DAF7507", async () => {
  window.location.hash = "#/declaration";
  const names = [];
  URL.createObjectURL = jest.fn(() => "blob:x");
  URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function remember() {
    names.push(this.download);
  });
  let printedAs = null;
  window.print = jest.fn(() => {
    printedAs = document.title;
  });
  render(<App />);
  await act(() => loadRegulation("afman"));
  fireEvent.change(screen.getByLabelText("Transportation control number (TCN)"), { target: { value: "FA50306340A0010XX" } });
  fireEvent.click(screen.getByRole("button", { name: "Save XML data" }));
  expect(names).toEqual(["FA50306340A0010XX_DAF7507.xml"]);
  fireEvent.click(screen.getByRole("button", { name: "Save as file" }));
  await waitFor(() => expect(names[1]).toBe("FA50306340A0010XX_DAF7507.html"), { timeout: 2000 });
  // Print / save as PDF: the browser names the PDF after the page title
  const before = document.title;
  fireEvent.click(screen.getByRole("button", { name: "Print / save as PDF" }));
  await waitFor(() => expect(window.print).toHaveBeenCalled());
  expect(printedAs).toBe("FA50306340A0010XX_DAF7507");
  window.dispatchEvent(new Event("afterprint"));
  expect(document.title).toBe(before);
  click.mockRestore();
});
