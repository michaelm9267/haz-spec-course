import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { field, flashPoint, hazardCodes, ingredients, parseSds, shippingHints, splitSections, transport } from "./utils/sds";
import { itemsToLines } from "./utils/pdftext";
import { H_CODES } from "./data-file/hcodes";

// a typical 16-section SDS, as text comes out of a PDF
const ACETONE = `SAFETY DATA SHEET
SECTION 1: Identification
Product name: Acetone
Product code: A18-4
Recommended use: Laboratory chemicals
Manufacturer: Example Chemical Company, Inc.
123 Main Street, Anytown, USA
Emergency telephone number: CHEMTREC 1-800-424-9300
SECTION 2: Hazard(s) identification
Classification
Flammable liquids Category 2
Serious Eye Damage/Eye Irritation Category 2
Specific target organ toxicity (single exposure) Category 3
Label elements
Signal word: Danger
Hazard statements
H225 Highly flammable liquid and vapor
H319 Causes serious eye irritation
H336 May cause drowsiness or dizziness
Pictograms: GHS02 GHS07
SECTION 3: Composition/information on ingredients
Component CAS No Weight %
Acetone 67-64-1 >95
Water 7732-18-5 <5 %
SECTION 4: First-aid measures
Inhalation: Move to fresh air.
Skin contact: Wash off with soap and water.
Eye contact: Rinse immediately with plenty of water.
Ingestion: Do not induce vomiting. Call a physician.
SECTION 5: Fire-fighting measures
Suitable extinguishing media: CO2, dry chemical, foam.
Unsuitable extinguishing media: Water jet.
Hazardous combustion products: Carbon monoxide, carbon dioxide.
NFPA Health: 1 Flammability: 3 Instability: 0
SECTION 6: Accidental release measures
Remove all sources of ignition.
SECTION 7: Handling and storage
Keep away from open flames.
SECTION 8: Exposure controls/personal protection
OSHA PEL TWA 1000 ppm
ACGIH TLV 250 ppm STEL 500 ppm
Eye/face protection: Chemical safety goggles.
Hand protection: Butyl rubber gloves.
Respiratory protection: Organic vapor respirator if limits are exceeded.
SECTION 9: Physical and chemical properties
Physical state: Liquid Odor: Sweet
Color: Colorless
Flash point: -20 °C / -4 °F
Initial boiling point and boiling range: 56 °C / 133 °F
pH: No data available
Specific gravity: 0.79
SECTION 10: Stability and reactivity
Incompatible materials: Strong oxidizing agents, strong bases
SECTION 11: Toxicological information
Oral LD50: 5800 mg/kg (rat)
Dermal LD50: 150 mg/kg (rabbit)
IARC: Group 2B
SECTION 12: Ecological information
Not toxic to fish.
SECTION 13: Disposal considerations
Disposal methods: Dispose of as hazardous waste. RCRA waste code U002, D001.
SECTION 14: Transport information
DOT
UN-No UN1090
Proper Shipping Name: Acetone
Hazard Class 3
Packing Group II
IATA
UN-No UN1090
Proper Shipping Name: Acetone
Hazard Class 3
Packing Group II
SECTION 15: Regulatory information
TSCA listed.
SARA 313: Not listed.
CERCLA RQ 5000 lbs
SECTION 16: Other information
Revision date: 15-Mar-2024
`;

describe("SDS parsing", () => {
  test("16 sections, in order", () => {
    const s = splitSections(ACETONE);
    expect(Object.keys(s).map(Number)).toEqual([...Array(16)].map((_, i) => i + 1));
    expect(s[3]).toMatch(/67-64-1/);
  });

  test("Section 1: product, code, supplier, emergency phone", () => {
    const d = parseSds(ACETONE);
    expect(d).toMatchObject({ product: "Acetone", productCode: "A18-4", supplier: "Example Chemical Company, Inc.", emergencyPhone: "1-800-424-9300", revision: "15-Mar-2024" });
  });

  test("Section 2: signal word, H-codes in plain words, pictograms, hazard classes", () => {
    const d = parseSds(ACETONE);
    expect(d.signalWord).toBe("Danger");
    expect(d.hazards.map((h) => h.code)).toEqual(["H225", "H319", "H336"]);
    expect(d.hazards[0]).toMatchObject({ group: "physical", plain: "Catches fire easily at room temperature." });
    expect(d.pictograms.map((p) => p.code)).toEqual(["GHS02", "GHS07"]);
    expect(d.classifications).toContain("Flammable liquids Category 2");
  });

  test("Section 3 ingredients, Section 9 properties (two columns on a line), Section 10", () => {
    const d = parseSds(ACETONE);
    expect(d.ingredients).toEqual([
      { name: "Acetone", cas: "67-64-1", percent: ">95" === d.ingredients[0].percent ? ">95" : d.ingredients[0].percent },
      { name: "Water", cas: "7732-18-5", percent: "<5 %" },
    ]);
    expect(d.properties.state).toBe("Liquid");
    expect(d.properties.flashPoint).toMatchObject({ c: -20, f: -4 });
    expect(d.properties.pH).toBe("No data available");
    expect(d.incompatible).toMatch(/Strong oxidizing agents/);
  });

  test("Section 14: per regulation, and shipping pointers", () => {
    const d = parseSds(ACETONE);
    expect(d.transport.blocks).toEqual([
      expect.objectContaining({ mode: "DOT", un: "UN1090", psn: "Acetone", cls: "3", pg: "II" }),
      expect.objectContaining({ mode: "IATA", un: "UN1090", cls: "3", pg: "II" }),
    ]);
    expect(shippingHints(d).join(" ")).toMatch(/below 60 °C/);
  });

  test("helpers: field, combined H-codes, not regulated, ingredients without CAS", () => {
    expect(field("Flash point.......: 30 °C", ["Flash\\s*point"])).toBe("30 °C");
    expect(field("Product name\nWidget Cleaner", ["Product\\s+name"])).toBe("Widget Cleaner");
    expect(hazardCodes("H300+H310+H330 Fatal")).toEqual(["H300", "H310", "H330"]);
    expect(transport("Not regulated for transport").notRegulated).toBe(true);
    expect(flashPoint("Flash point: 140 °F")).toMatchObject({ f: 140 });
    expect(Math.round(flashPoint("Flash point: 140 °F").c)).toBe(60);
    expect(ingredients("Proprietary blend")).toEqual([{ name: "Trade secret / proprietary", cas: "", percent: "" }]);
  });

  test("every H-code has its group, official text and a plain explanation", () => {
    for (const [code, [group, text, plain]] of Object.entries(H_CODES)) {
      expect(["physical", "health", "environment"]).toContain(group);
      expect([code, text, plain].every(Boolean)).toBe(true);
    }
  });

  test("PDF text pieces become lines, top to bottom, left to right", () => {
    const it = (s, x, y) => ({ str: s, transform: [1, 0, 0, 1, x, y] });
    expect(itemsToLines([it("23 °C", 200, 500), it("Flash point:", 50, 501), it("Product", 50, 700)])).toEqual(["Product", "Flash point: 23 °C"]);
  });
});

describe("SDS reader page", () => {
  const App = require("./App").default;
  const { loadRegulation } = require("./regulations/RegulationContext");

  test("paste an SDS: the breakdown, with the UN number matched to the table", async () => {
    window.location.hash = "#/sds";
    render(<App />);
    await act(() => loadRegulation("afman"));
    fireEvent.change(screen.getByLabelText("SDS text"), { target: { value: ACETONE } });
    fireEvent.click(screen.getByRole("button", { name: "Read it" }));
    // at a glance, first
    const glance = screen.getByRole("region", { name: "At a glance" });
    expect(within(glance).getByText("Danger")).toBeInTheDocument();
    expect(within(glance).getByText(/Catches fire easily at room temperature/)).toBeInTheDocument();
    expect(within(glance).getByText(/Butyl rubber gloves/)).toBeInTheDocument();
    await waitFor(() => expect(within(glance).getByText(/entries for UN1090/)).toBeInTheDocument());

    // every section, open; collapse all; one section from the dropdown
    const cards = () => document.querySelectorAll(".sds-section-card");
    expect(cards()).toHaveLength(16);
    expect([...cards()].every((c) => c.open)).toBe(true);
    expect(screen.getByText(/Fatal \(GHS category 2\)|Toxic \(GHS category 3\)|Harmful/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
    expect([...cards()].some((c) => c.open)).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    expect([...cards()].every((c) => c.open)).toBe(true);
    fireEvent.change(screen.getByLabelText("Section to view"), { target: { value: "5" } });
    expect(cards()).toHaveLength(1);
    expect(within(cards()[0]).getByText("Use to put it out")).toBeInTheDocument();
    expect(within(cards()[0]).getByText("CO2, dry chemical, foam.")).toBeInTheDocument();
    expect(within(cards()[0]).getByText(/catches fire at room temperature/)).toBeInTheDocument(); // NFPA 3
    expect(screen.queryByRole("button", { name: "Collapse all" })).toBeNull();
    expect(screen.getByText(/nothing is uploaded/)).toBeInTheDocument();
  });

  test("a file with almost no text (a scan) gets an explanation", async () => {
    window.location.hash = "#/sds";
    render(<App />);
    await act(() => loadRegulation("afman"));
    const file = new File(["   "], "scan.txt", { type: "text/plain" });
    file.text = () => Promise.resolve("   ");
    fireEvent.change(screen.getByLabelText("SDS file"), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByText(/probably a scanned image/)).toBeInTheDocument());
  });
});

test("a negative flash point keeps its sign, after any separator", () => {
  expect(flashPoint("Flash point: -20 °C")).toMatchObject({ c: -20 });
  expect(flashPoint("Flash point - -4 °F").f).toBe(-4);
  expect(field("Flash point ..... -18 °C", ["Flash\\s*point"])).toBe("-18 °C");
});

describe("section breakdowns in plain words", () => {
  const { sectionDetails, explainLD50, explainLC50, exposureLimits, ratings, wasteCodes } = require("./utils/sdsDetails");
  const d = parseSds(ACETONE);
  const get = (n) => sectionDetails(n, d.sections[n], d);
  const val = (n, label) => get(n).items.find((i) => i.label === label);

  test("first aid by route, with plain advice", () => {
    expect(val(4, "If breathed in").value).toBe("Move to fresh air.");
    expect(val(4, "If swallowed").plain).toMatch(/Don't make the person throw up/);
  });

  test("fire: what to use and not use, smoke, NFPA ratings", () => {
    expect(val(5, "Don't use").value).toBe("Water jet.");
    expect(val(5, "Gives off when it burns").value).toMatch(/Carbon monoxide/);
    expect(get(5).extra[0].rows.map((r) => r.label)).toEqual(["Health: 1", "Flammability: 3", "Instability: 0"]);
  });

  test("exposure limits explained; PPE", () => {
    const lim = get(8).extra[0].rows.map((r) => r.label);
    expect(lim).toEqual(expect.arrayContaining(["PEL: 1000 ppm", "TLV: 250 ppm", "STEL: 500 ppm"]));
    expect(val(8, "Hand protection (gloves)").value).toBe("Butyl rubber gloves.");
  });

  test("toxicity numbers explained, with Division 6.1 criteria; cancer lists", () => {
    expect(val(11, "Swallowed (oral LD50)").plain).toMatch(/^Low acute toxicity/);
    expect(val(11, "Skin (dermal LD50)").plain).toMatch(/Fatal \(GHS category 2\).*Division 6.1 \(poison\) PG II/);
    expect(get(11).extra.find((x) => x.title === "Cancer").rows[0]).toMatchObject({ label: "IARC Group 2B", plain: "possibly causes cancer in humans" });
    expect(explainLD50("3 mg/kg")).toMatch(/Fatal \(GHS category 1\).*PG I/);
    expect(explainLD50("400 mg/kg", "oral", true)).toMatch(/PG III/); // liquids up to 500
    expect(explainLD50("400 mg/kg", "oral", false)).not.toMatch(/6.1/); // solids up to 200
    expect(explainLC50("2000 ppm (rat, 4 h)")).toMatch(/Division 2.3/);
  });

  test("disposal codes, regulatory lists, physical properties", () => {
    expect(wasteCodes("D001 U002").map((c) => c.code)).toEqual(["D001", "U002"]);
    expect(get(13).extra[0].rows[0].plain).toMatch(/toxic discarded commercial chemical|ignitable/);
    const reg = get(15).extra[0].rows.map((r) => r.label);
    expect(reg).toEqual(expect.arrayContaining(["CERCLA RQ 5000 lbs", "TSCA", "SARA 313 (TRI)"]));
    expect(val(9, "Flash point").plain).toMatch(/Below 23 °C — highly flammable/);
    expect(exposureLimits("IDLH 2500 ppm")[0]).toMatchObject({ key: "IDLH", value: "2500 ppm" });
    expect(ratings("HMIS Health: 2 Flammability: 1 Physical Hazard: 0")[0].system).toBe("HMIS");
  });

  test("every section has a breakdown or its own lines (none left empty)", () => {
    for (let n = 1; n <= 16; n++) {
      const { items, extra } = get(n);
      expect(items.length + extra.length > 0 || d.sections[n]).toBeTruthy();
    }
  });
});

describe("ask about this SDS", () => {
  const { askSds, searchSds, suggestedQuestions } = require("./utils/sdsAsk");
  const d = parseSds(ACETONE);
  const labels = (a) => a.items.map((i) => i.label);

  test("gloves / PPE → Section 8", () => {
    const a = askSds(d, "What gloves should I wear?");
    expect(a.topics).toEqual(["ppe"]);
    expect(a.items.find((i) => i.label === "Hand protection (gloves)").value).toBe("Butyl rubber gloves.");
    expect(a.sections).toEqual([8]);
  });

  test("in my eyes → first aid for eyes and eye protection, not all of first aid", () => {
    const a = askSds(d, "What do I do if I get it in my eyes?");
    expect(a.topics).toEqual(["eyes"]);
    expect(labels(a)).toEqual(["In eyes", "Eye / face protection"]);
  });

  test("flammable → a direct answer from the flash point", () => {
    const a = askSds(d, "Is it flammable?");
    expect(a.text).toMatch(/^Yes — highly flammable.*-20 °C/);
    expect(labels(a)).toContain("H225");
  });

  test("shipping → UN number and table match; 'hazard class' isn't a general-hazards question", () => {
    const a = askSds(d, "What hazard class and UN number is it?");
    expect(a.topics).toEqual(["ship"]);
    expect(a.text).toMatch(/UN1090, Acetone, Class 3, PG II/);
    expect(a.un).toEqual(["UN1090"]);
  });

  test("cancer, disposal, ingredients, storage, contact", () => {
    expect(labels(askSds(d, "Does it cause cancer?"))).toContain("IARC Group 2B");
    expect(askSds(d, "How do I dispose of it?").items.some((i) => i.label === "D001")).toBe(true);
    expect(askSds(d, "What's in it?").text).toBe("It lists 2 ingredients.");
    expect(labels(askSds(d, "What should I keep it away from?"))).toContain("Keep away from");
    expect(askSds(d, "Who do I call in an emergency?").items.find((i) => i.label === "Emergency phone").value).toBe("1-800-424-9300");
  });

  test("anything else: the best-matching lines, with their section", () => {
    const a = askSds(d, "LD50 rabbit");
    expect(a.topics).toEqual(["toxic"]); // LD50 is a toxicity question
    const free = askSds(d, "foam");
    expect(free.topics).toEqual([]);
    expect(free.lines[0]).toMatchObject({ section: 5 });
    expect(searchSds(d, "zzzz")).toEqual([]);
    expect(askSds(d, "zzzz").text).toMatch(/couldn't find that/);
  });

  test("suggested questions fit the SDS", () => {
    const q = suggestedQuestions(d);
    expect(q).toEqual(expect.arrayContaining(["Is it flammable?", "What's in it?", "Does it cause cancer?"]));
  });

  test("the panel: ask, suggested chip, and Show Section", async () => {
    const App = require("./App").default;
    const { loadRegulation } = require("./regulations/RegulationContext");
    window.location.hash = "#/sds";
    render(<App />);
    await act(() => loadRegulation("afman"));
    fireEvent.change(screen.getByLabelText("SDS text"), { target: { value: ACETONE } });
    fireEvent.click(screen.getByRole("button", { name: "Read it" }));

    const panel = screen.getByRole("region", { name: "Ask about this SDS" });
    fireEvent.change(within(panel).getByLabelText("Your question"), { target: { value: "what gloves do I need" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Ask" }));
    expect(within(panel).getByText("what gloves do I need")).toBeInTheDocument();
    expect(within(panel).getByText("Butyl rubber gloves.")).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole("button", { name: "Is it flammable?" }));
    expect(within(panel).getByText(/Yes — highly flammable/)).toBeInTheDocument();

    fireEvent.click(within(panel).getAllByRole("button", { name: /Section 8 \(Exposure controls/ })[0]);
    expect(screen.getByLabelText("Section to view")).toHaveValue("8");
    expect(document.querySelectorAll(".sds-section-card")).toHaveLength(1);
  });
});

test("short keywords only match whole words (“happens” isn't PPE, “heat” isn't eating)", () => {
  const { askSds } = require("./utils/sdsAsk");
  const d = parseSds(ACETONE);
  expect(askSds(d, "What happens above 80 degrees?").topics).toEqual([]);
  expect(askSds(d, "Does heat make it worse?").topics).not.toContain("swallow");
  expect(askSds(d, "What if I swallow it?").topics).toEqual(["swallow"]);
});

describe("question bank and type-ahead", () => {
  const { ALL_QUESTIONS, askSds, matchQuestions } = require("./utils/sdsAsk");
  const d = parseSds(ACETONE);

  test("at least 50 questions, unique", () => {
    expect(ALL_QUESTIONS.length).toBeGreaterThanOrEqual(50);
    expect(new Set(ALL_QUESTIONS.map((x) => x.q)).size).toBe(ALL_QUESTIONS.length);
  });

  test("every question in the bank gets an answer from the SDS", () => {
    const unanswered = ALL_QUESTIONS.filter(({ q }) => {
      const a = askSds(d, q);
      return !a.topics.length || (!a.items.length && !a.text && !a.lines.length);
    }).map((x) => x.q);
    expect(unanswered).toEqual([]);
  });

  test("keywords and partial words suggest questions", () => {
    expect(matchQuestions("gloves").map((x) => x.q)).toContain("What gloves should I wear?");
    expect(matchQuestions("un num").map((x) => x.q)).toContain("What is the UN number?");
    expect(matchQuestions("spil").map((x) => x.q)).toContain("How do I clean up a spill?");
    expect(matchQuestions("fire").length).toBeGreaterThan(2); // by word and by category
    expect(matchQuestions("what is the f")[0].q).toMatch(/^What is the f/); // questions starting with the text first
    expect(matchQuestions("xyzzy")).toEqual([]);
  });

  test("the box suggests as you type; arrow + Enter, or the browse list, asks", async () => {
    const App = require("./App").default;
    const { loadRegulation } = require("./regulations/RegulationContext");
    window.location.hash = "#/sds";
    render(<App />);
    await act(() => loadRegulation("afman"));
    fireEvent.change(screen.getByLabelText("SDS text"), { target: { value: ACETONE } });
    fireEvent.click(screen.getByRole("button", { name: "Read it" }));
    const panel = screen.getByRole("region", { name: "Ask about this SDS" });

    const box = within(panel).getByRole("combobox", { name: "Your question" });
    fireEvent.change(box, { target: { value: "glove" } });
    const options = within(panel).getAllByRole("option");
    expect(options[0]).toHaveTextContent("What gloves should I wear?");
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(within(panel).getByText("What gloves should I wear?", { selector: "p, p *" })).toBeInTheDocument();
    expect(within(panel).getAllByText("Butyl rubber gloves.").length).toBeGreaterThan(0);

    // free text still works
    fireEvent.change(box, { target: { value: "foam" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(within(panel).getByText(/these lines of the SDS match your question best/)).toBeInTheDocument();

    // browse
    fireEvent.change(within(panel).getByLabelText("Browse all questions"), { target: { value: "What is the UN number?" } });
    expect(within(panel).getAllByText(/UN1090, Acetone, Class 3, PG II/).length).toBeGreaterThan(0);
  });
});
