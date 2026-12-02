import { fireEvent, render, screen, within } from "@testing-library/react";
import { TextDecoder, TextEncoder } from "util";
import App from "./App";
import { normalizeLink, readLink } from "./components/PdfLinkLoader";
import { exemptions, expirationStatus, normalizePermitText, parsePermit, permitChecklist, permitNumber, plainWords } from "./utils/specialPermit";

// a made-up permit laid out the way PHMSA issues them (as pdf.js extracts the text)
const SAMPLE = `June 1, 2025
U.S. Department 1200 New Jersey Avenue, SE
of Transportation
Pipeline and Hazardous
Materials Safety
Administration
DOT - SP 99999
(THIRD REVISION)
EXPIRATION DATE: 2027 - 05 - 31
(FOR RENEWAL, SEE 49 CFR 107.109)
1. GRANTEE : (See individual authorization letter)
2. PURPOSE AND LIMITATION :
a. This special permit authorizes the transportation in commerce of certain non - DOT
specification cylinders containing carbon dioxide. This special permit provides no relief from
the Hazardous Materials Regulations (HMR) other than as specifically stated herein.
b. The safety analyses performed in development of this special permit only
considered the hazards and risks associated with transportation in commerce.
3. REGULATORY SYSTEM AFFECTED : 49 CFR Parts 106, 107 and 171 - 180.
4. REGULATIONS FROM WHICH EXEMPTED : 49 CFR § 173.301(a)(1) in that non - DOT
specification cylinders are not authorized; § 172.301(c) in that the cylinders are marked as
prescribed herein.
Tracking Number: 2025000001
st
Continuation of DOT - SP 99999 (3 Rev.) Page 2
June 1, 2025
5. BASIS : This special permit is based on the application of Example Gas Co. dated
January 2, 2025.
6. HAZARDOUS MATERIALS (49 CFR 172.101) :
Hazardous Materials Description
Proper Shipping Name Hazard Identi - Packing
Class/ fication Group
Division Number
Carbon dioxide 2.2 UN1013 N/A
Nitrogen, compressed 2.2 UN1066 N/A
7. SAFETY CONTROL MEASURES :
a. PACKAGING : Prescribed packagings are cylinders as described in the application. Each
cylinder shall be packed in a strong wooden box.
b. OPERATIONAL CONTROLS : Cylinders shall be secured against movement.
8. SPECIAL PROVISIONS :
a. A person who is not a holder of this special permit who receives a package
covered by this special permit may reoffer it for transportation provided no modification
or change is made to the package or its contents.
b. A current copy of this special permit must be maintained at each facility where
the package is offered or reoffered for transportation.
9. MODES OF TRANSPORTATION AUTHORIZED : Motor vehicle, rail freight, and cargo
aircraft only.
10. MODAL REQUIREMENTS : A current copy of this special permit must be carried
aboard each cargo aircraft used to transport packages covered by this special permit.
11. COMPLIANCE : Failure by a person to comply with any of the following may result in
suspension or revocation of this special permit. Each "Hazmat employee" must receive training on the requirements and conditions of this special permit.
12. REPORTING REQUIREMENTS : Shipments are subject to 49 CFR 171.15 and 171.16.
Issued in Washington, D.C.:
for Example Person`;

const today = new Date("2026-12-01T12:00:00");

describe("special permit reader", () => {
  test("permitNumber reads the usual ways of writing it", () => {
    expect(permitNumber("DOT-SP 9232")).toBe("9232");
    expect(permitNumber("sp7573")).toBe("7573");
    expect(permitNumber("DOT E-4368")).toBe("4368");
    expect(permitNumber("")).toBe("");
  });

  test("normalizing joins spaced hyphens and drops page headers", () => {
    const t = normalizePermitText(SAMPLE);
    expect(t).toMatch(/DOT-SP 99999/);
    expect(t).toMatch(/2027-05-31/);
    expect(t).not.toMatch(/Continuation of/);
    expect(t).not.toMatch(/Tracking Number/);
  });

  test("header, sections, materials, modes and who can use it", () => {
    const p = parsePermit(SAMPLE, { today });
    expect(p).toMatchObject({ number: "99999", revision: "THIRD REVISION", issued: "June 1, 2025", expiration: "2027-05-31", kind: "transport", found: 12 });
    expect(p.expiry.status).toBe("valid");
    expect(p.materials).toEqual([
      { name: "Carbon dioxide", cls: "2.2", un: "UN1013", pg: "N/A" },
      { name: "Nitrogen, compressed", cls: "2.2", un: "UN1066", pg: "N/A" },
    ]);
    expect(p.modes.map((m) => m.key)).toEqual(["highway", "rail", "cao"]);
    expect(p.whoCanUse.join(" ")).toMatch(/own authorization letter/);
    expect(p.whoCanUse.join(" ")).toMatch(/ship it on without holding the permit/);
    expect(p.sections.reporting).not.toMatch(/Issued in/);
  });

  test("regulations exempted: each rule with what it normally requires", () => {
    const e = exemptions(parsePermit(SAMPLE).sections.exempted);
    expect(e).toHaveLength(2);
    expect(e[0].rules).toBe("§ 173.301(a)(1)");
    expect(e[0].why).toBe("non-DOT specification cylinders are not authorized");
    expect(e[0].normally[0]).toMatch(/gases in cylinders/);
    expect(e[1].normally[0]).toMatch(/marking non-bulk packages/);
  });

  test("plain words", () => {
    expect(plainWords("This special permit authorizes the transportation in commerce of gas. Cylinders shall be secured herein.")).toBe(
      "This permit allows the shipping of gas. Cylinders must be secured in this permit."
    );
  });

  test("expiration: valid, expiring soon, expired (with the renewal rule), none", () => {
    expect(expirationStatus("2027-05-31", today).status).toBe("valid");
    expect(expirationStatus("2027-01-15", today).status).toBe("soon");
    const old = expirationStatus("2026-09-30", today);
    expect(old.status).toBe("expired");
    expect(old.text).toMatch(/107\.109\(b\)/);
    expect(expirationStatus("", today).status).toBe("none");
  });

  test("checklist: mark DOT-SP, shipping paper or AFMAN copy, copies, training", () => {
    const p = parsePermit(SAMPLE, { today });
    const cfr = permitChecklist(p, "cfr").map((c) => c.text);
    expect(cfr[0]).toBe("Mark each package “DOT-SP 99999”, near the shipping name.");
    expect(cfr.join(" ")).toMatch(/shipping paper/);
    expect(cfr.join(" ")).toMatch(/aboard each cargo aircraft/);
    expect(cfr.join(" ")).toMatch(/trained/);
    const afman = permitChecklist(p, "afman");
    expect(afman.map((c) => c.cite).join(" ")).toMatch(/AFMAN 24-604, 2\.4\.1/);
    expect(afman.map((c) => c.text).join(" ")).toMatch(/international/);
  });

  test("the page: lookup links, paste a permit, plain breakdown", async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false }));
    window.location.hash = "#/permits";
    render(<App />);
    fireEvent.change(await screen.findByLabelText("Permit number"), { target: { value: "DOT-SP 9232" } });
    expect(screen.getByRole("link", { name: "Look up SP 9232 on PHMSA" })).toHaveAttribute("href", expect.stringContaining("spn=9232"));
    fireEvent.change(screen.getByLabelText("Permit text"), { target: { value: SAMPLE } });
    fireEvent.click(screen.getByRole("button", { name: "Read it" }));
    const glance = screen.getByRole("region", { name: "At a glance" });
    expect(within(glance).getByRole("heading", { name: /DOT-SP 99999/ })).toBeInTheDocument();
    expect(within(glance).getByText("Current")).toBeInTheDocument();
    expect(screen.getByText(/You looked up SP 9232, but this file is DOT-SP 99999/)).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "UN1013" })).toBeInTheDocument();
  });
});

// jsdom has no TextEncoder / TextDecoder (browsers do)
global.TextEncoder = global.TextEncoder || TextEncoder;
global.TextDecoder = global.TextDecoder || TextDecoder;

describe("reading a PDF from a link", () => {
  const response = (body, { ok = true, status = 200, type = "text/plain" } = {}) =>
    Promise.resolve({ ok, status, headers: { get: () => type }, arrayBuffer: () => Promise.resolve(new TextEncoder().encode(body).buffer) });

  test("normalizeLink adds https and makes Dropbox links direct; rejects non-web links", () => {
    expect(normalizeLink("example.com/sds.pdf")).toBe("https://example.com/sds.pdf");
    expect(normalizeLink("https://www.dropbox.com/s/abc/sds.pdf?dl=0")).toBe("https://www.dropbox.com/s/abc/sds.pdf?raw=1");
    expect(normalizeLink("javascript:alert(1)")).toBe("");
    expect(normalizeLink("")).toBe("");
  });

  test("a site that blocks other websites, an error page, a web page instead of the PDF", async () => {
    expect(await readLink("https://x.test/a.pdf", () => Promise.reject(new TypeError("Failed to fetch")))).toMatchObject({ blocked: true, error: expect.stringMatching(/doesn't let other websites/) });
    expect(await readLink("https://x.test/a.pdf", () => response("", { ok: false, status: 404 }))).toMatchObject({ error: expect.stringMatching(/404/) });
    expect(await readLink("https://x.test/page", () => response("<html></html>", { type: "text/html" }))).toMatchObject({ error: expect.stringMatching(/web page, not the PDF/) });
  });

  test("the permit page reads a link the site allows", async () => {
    global.fetch = jest.fn((url) => (String(url).includes("permits/index.json") ? Promise.resolve({ ok: false }) : response(SAMPLE)));
    window.location.hash = "#/permits";
    render(<App />);
    fireEvent.change(await screen.findByLabelText("Link to the permit PDF"), { target: { value: "https://example.test/SP99999.txt" } });
    fireEvent.click(screen.getByRole("button", { name: "Read link" }));
    const glance = await screen.findByRole("region", { name: "At a glance" });
    expect(within(glance).getByRole("heading", { name: /DOT-SP 99999/ })).toBeInTheDocument();
  });

  test("a blocked link offers to open it instead", async () => {
    global.fetch = jest.fn((url) => (String(url).includes("permits/index.json") ? Promise.resolve({ ok: false }) : Promise.reject(new TypeError("Failed to fetch"))));
    window.location.hash = "#/permits";
    render(<App />);
    fireEvent.change(await screen.findByLabelText("Link to the permit PDF"), { target: { value: "https://www.phmsa.dot.gov/x.pdf" } });
    fireEvent.click(screen.getByRole("button", { name: "Read link" }));
    expect(await screen.findByRole("link", { name: "Open the link" })).toHaveAttribute("href", "https://www.phmsa.dot.gov/x.pdf");
    expect(screen.getByRole("status")).toHaveTextContent(/doesn't let other websites/);
  });
});
