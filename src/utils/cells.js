// How many cells are in a battery: by battery type, plus a counter from voltage / capacity /
// a series-parallel code ("6S2P"). Nominal cell voltages are the standard ones for each
// chemistry; the cell maker's data sheet or the UN 38.3 test summary is always the authority.

// how to count cells for each battery type in the battery guide (keys match BATTERY_TYPES)
export const CELL_GUIDE = {
  wet: {
    perCell: "2 V per cell",
    how: [
      "Count the vent caps or fill holes on top: there's one per cell.",
      "Or divide the battery voltage by 2: 6 V = 3 cells, 12 V = 6 cells, 24 V = 12 cells.",
      "Forklift and other traction batteries are a tray of separate 2 V cells: count them (a 36 V forklift battery has 18).",
    ],
    example: "12 V truck battery → 6 caps → 6 cells",
  },
  nonSpillable: {
    perCell: "2 V per cell",
    how: [
      "There are no caps to count: divide the voltage by 2 (12 V = 6 cells).",
      "Ridges or seams across the lid often show where each cell is.",
    ],
    example: "12 V AGM (e.g. a 6TL) → 6 cells",
  },
  wetAlkali: {
    perCell: "1.2 V per cell",
    how: [
      "Count the individual cells in the steel case: each has its own filler cap and two terminals linked to its neighbors.",
      "Or divide the voltage by 1.2: a 24 V aircraft battery has 19–20 cells.",
    ],
    example: "24 V Ni-Cd → 20 cells",
  },
  lithiumIon: {
    perCell: "3.6–3.7 V per cell (3.2 V for LiFePO4)",
    how: [
      "Look for a series/parallel code on the label: “4S” = 4 cells in series; “6S2P” = 6 in series × 2 in parallel = 12 cells. Cells = S × P.",
      "No code: divide the voltage by 3.6 (3.7 for some, 3.2 for LiFePO4) for the cells in series. 14.4 V ÷ 3.6 = 4.",
      "Cells in parallel don't change the voltage. If you know one cell's capacity: battery Ah ÷ cell Ah = cells in parallel. Multiply by the series count.",
      "The UN 38.3 test summary or data sheet states the number of cells.",
    ],
    example: "14.4 V, 6.8 Ah drone battery with 3.4 Ah cells → 4S2P → 8 cells",
  },
  lithiumMetal: {
    perCell: "about 3 V per cell (Li-MnO₂ 3 V, Li-SO₂ about 2.8–3 V, Li-SOCl₂ 3.6 V)",
    how: [
      "Use the data sheet or UN 38.3 test summary: it lists the number of cells and the lithium per cell — you need both for the lithium content.",
      "Some military batteries have two separate sections (12 V / 24 V switchable): count the cells in each section and add them. The BA-5590/U, for example, has 10 cells in two sections of 5.",
      "Otherwise, voltage ÷ the cell voltage for the chemistry gives the cells in series in each section.",
    ],
    example: "BA-5590/U → 2 sections × 5 cells = 10 cells",
  },
  dry: {
    perCell: "1.5 V per cell (alkaline), 1.2 V (NiMH)",
    how: [
      "Each AA, AAA, C or D is one cell.",
      "A rectangular 9 V battery has 6 cells inside.",
      "A battery pack: count the cells, or divide its voltage by 1.5 (1.2 for NiMH).",
    ],
    example: "6 V lantern battery → 4 cells",
  },
};

// nominal volts per cell, for the counter
export const CELL_VOLTS = {
  leadAcid: { label: "Lead-acid (wet or AGM/gel)", volts: 2.0 },
  nicd: { label: "Nickel-cadmium (NiCd)", volts: 1.2 },
  nimh: { label: "Nickel-metal hydride (NiMH)", volts: 1.2 },
  alkaline: { label: "Alkaline", volts: 1.5 },
  liIon: { label: "Lithium-ion (3.6–3.7 V)", volts: 3.6 },
  lifepo4: { label: "Lithium iron phosphate (LiFePO4)", volts: 3.2 },
  liMnO2: { label: "Lithium metal, Li-MnO₂", volts: 3.0 },
  liSO2: { label: "Lithium metal, Li-SO₂", volts: 2.8 },
  liSOCl2: { label: "Lithium metal, Li-SOCl₂", volts: 3.6 },
};

/** "6S2P" → { series: 6, parallel: 2 }; "4S" → { series: 4, parallel: 1 }; otherwise null. */
export function parseSP(code) {
  const m = /(\d+)\s*S\s*(?:(\d+)\s*P)?/i.exec(code || "");
  return m ? { series: parseInt(m[1], 10), parallel: m[2] ? parseInt(m[2], 10) : 1 } : null;
}

/**
 * Cells in a battery: { series, parallel, total, exact } from a series-parallel code, or from
 * the voltage (÷ volts per cell) and, optionally, battery Ah ÷ cell Ah. exact: false when the
 * voltage doesn't divide evenly (a sign the chemistry or voltage is different).
 */
export function countCells({ code, chemistry, volts, batteryAh, cellAh }) {
  const sp = parseSP(code);
  if (sp) return { ...sp, total: sp.series * sp.parallel, exact: true, from: "code" };
  const v = parseFloat(volts);
  const per = CELL_VOLTS[chemistry]?.volts;
  if (!(v > 0) || !per) return null;
  const raw = v / per;
  const series = Math.max(1, Math.round(raw));
  const b = parseFloat(batteryAh);
  const c = parseFloat(cellAh);
  const parallel = b > 0 && c > 0 ? Math.max(1, Math.round(b / c)) : 1;
  return { series, parallel, total: series * parallel, exact: Math.abs(raw - series) < 0.15, from: "voltage", parallelKnown: b > 0 && c > 0 };
}

// ---------- calculator dropdowns ----------

// common series/parallel codes, with the nominal Li-ion voltage they give
export const COMMON_CODES = [
  "1S1P", "2S1P", "2S2P", "3S1P", "3S2P", "4S1P", "4S2P", "4S3P", "6S1P", "6S2P", "7S1P", "7S2P",
  "8S1P", "10S1P", "10S2P", "10S4P", "12S1P", "13S1P", "13S4P", "14S1P", "16S1P", "20S1P",
];

// batteries whose cell count is standard; chem: key into CELL_VOLTS
export const COMMON_BATTERIES = [
  { name: "AA, AAA, C or D cell", chem: "alkaline", series: 1, parallel: 1, note: "Each is a single cell." },
  { name: "9 V rectangular battery", chem: "alkaline", series: 6, parallel: 1 },
  { name: "6 V lantern battery", chem: "alkaline", series: 4, parallel: 1 },
  { name: "6 V lead-acid", chem: "leadAcid", series: 3, parallel: 1 },
  { name: "12 V lead-acid (car, truck, generator)", chem: "leadAcid", series: 6, parallel: 1 },
  { name: "12 V AGM / gel (e.g. 6TL)", chem: "leadAcid", series: 6, parallel: 1 },
  { name: "24 V lead-acid", chem: "leadAcid", series: 12, parallel: 1 },
  { name: "36 V forklift / traction battery", chem: "leadAcid", series: 18, parallel: 1 },
  { name: "48 V forklift / traction battery", chem: "leadAcid", series: 24, parallel: 1 },
  { name: "24 V nickel-cadmium aircraft battery", chem: "nicd", series: 20, parallel: 1, note: "Some have 19 cells; count them." },
  { name: "18650 / 21700 lithium-ion cell", chem: "liIon", series: 1, parallel: 1, note: "A single cell." },
  { name: "CR123A / CR2032 lithium metal cell", chem: "liMnO2", series: 1, parallel: 1, note: "A single cell." },
  { name: "7.2–7.4 V lithium-ion pack", chem: "liIon", series: 2, parallel: 1, note: "2S; more cells if it's 2S2P or more." },
  { name: "10.8–11.1 V lithium-ion pack", chem: "liIon", series: 3, parallel: 1, note: "3S; check for parallel cells." },
  { name: "14.4–14.8 V lithium-ion pack (many drones)", chem: "liIon", series: 4, parallel: 1, note: "4S; check for parallel cells." },
  { name: "12.8 V LiFePO4 battery", chem: "lifepo4", series: 4, parallel: 1, note: "4S; larger ones have cells in parallel." },
  { name: "22.2 V lithium-ion pack", chem: "liIon", series: 6, parallel: 1, note: "6S; check for parallel cells." },
  { name: "36 V e-bike / scooter pack", chem: "liIon", series: 10, parallel: 1, note: "10S; usually several in parallel." },
  { name: "48 V e-bike / scooter pack", chem: "liIon", series: 13, parallel: 1, note: "13S; usually several in parallel." },
  { name: "BA-5590/U (lithium metal, Li-SO₂)", chem: "liSO2", series: 5, parallel: 1, sections: 2, note: "Two sections of 5 cells. Confirm on the data sheet." },
];
