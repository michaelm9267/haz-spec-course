// Safety Data Sheet reader: splits an SDS's text into its 16 sections (GHS / OSHA HazCom
// format) and pulls out what a hazmat preparer needs, in plain words. Pattern matching on
// the standard layout — every SDS is formatted a little differently, so anything not found
// is shown as "not found" and the original text is always available.

import { H_CODES } from "../data-file/hcodes";

export const SECTIONS = {
  1: { title: "Identification", what: "What the product is, who makes it, and their emergency phone number." },
  2: { title: "Hazard identification", what: "What can hurt you: the hazard classes, the signal word, the pictograms and the hazard (H) and precautionary (P) statements." },
  3: { title: "Composition / ingredients", what: "What's in it: the chemicals, their CAS numbers and how much of each." },
  4: { title: "First-aid measures", what: "What to do if someone breathes it, swallows it, or gets it on their skin or in their eyes." },
  5: { title: "Fire-fighting measures", what: "How to put out a fire involving it, and what it gives off when it burns." },
  6: { title: "Accidental release measures", what: "How to clean up a spill or leak safely." },
  7: { title: "Handling and storage", what: "How to handle and store it safely, and what to keep it away from." },
  8: { title: "Exposure controls / personal protection", what: "The exposure limits and the PPE to wear (gloves, goggles, respirator)." },
  9: { title: "Physical and chemical properties", what: "What it's like: solid/liquid/gas, flash point, boiling point, pH — used to classify it." },
  10: { title: "Stability and reactivity", what: "What it reacts with and what to keep it away from (incompatible materials)." },
  11: { title: "Toxicological information", what: "How it affects the body, with the test data behind the health hazards." },
  12: { title: "Ecological information", what: "How it affects fish, plants and the environment." },
  13: { title: "Disposal considerations", what: "How to dispose of it and its container." },
  14: { title: "Transport information", what: "How it ships: UN number, proper shipping name, hazard class, packing group (DOT, IATA, IMDG). Always verify against the regulation." },
  15: { title: "Regulatory information", what: "Other laws that apply (EPA, SARA, TSCA, state lists, RQs)." },
  16: { title: "Other information", what: "Revision date and anything else the maker wants to add." },
};

const HEADINGS = /^(IDENTIFICATION|HAZARD|COMPOSITION|INFORMATION ON INGREDIENTS|FIRST[\s-]?AID|FIRE[\s-]?FIGHTING|ACCIDENTAL|HANDLING|EXPOSURE|PHYSICAL|STABILITY|TOXICOLOGICAL|ECOLOGICAL|DISPOSAL|TRANSPORT|REGULATORY|OTHER)/i;

/** Split SDS text into { 1: "…", 2: "…", … 16: "…" } by its section headings. */
export function splitSections(text) {
  const lines = (text || "").split(/\r?\n/);
  const starts = [];
  let next = 1;
  lines.forEach((line, i) => {
    const t = line.trim();
    const m =
      /^SECTION\s*(\d{1,2})\b/i.exec(t) ||
      (/^(\d{1,2})\s*[.):-]?\s+(.*)$/.exec(t) && HEADINGS.test(/^(\d{1,2})\s*[.):-]?\s+(.*)$/.exec(t)[2]) ? /^(\d{1,2})/.exec(t) : null);
    if (!m) return;
    const num = parseInt(m[1], 10);
    // headings run 1 → 16 in order; skip numbered lines that aren't the next section
    if (num >= next && num <= 16 && num <= next + 2) {
      starts.push({ num, line: i });
      next = num + 1;
    }
  });
  const out = {};
  starts.forEach((s, k) => {
    const end = k + 1 < starts.length ? starts[k + 1].line : lines.length;
    out[s.num] = lines.slice(s.line, end).join("\n").trim();
  });
  return out;
}

// strip leading separators (": ", "- ", "...") but keep a minus sign: "-20 °C" stays negative
const clean = (s) => (s || "").replace(/\s+/g, " ").replace(/^(?:[\s:.–—]|-(?!\d))+/, "").trim();
// two-column layouts put the next field on the same line: "Solid Vapor Pressure (mm Hg): …" → "Solid"
const NEXT_LABEL = /\s+(?:[A-Z][A-Za-z]*[\s/-]){0,4}[A-Z]?[A-Za-z]+(?:\s*\([^)]{0,30}\))?\s*:\s/;
const firstValue = (v) => {
  const m = NEXT_LABEL.exec(v);
  let out = m && m.index > 0 ? v.slice(0, m.index) : v;
  // "Not applicable Odor Type" → "Not applicable"
  const na = /^(Not\s+(?:applicable|available|determined|established|relevant)|N\/A|No\s+data(?:\s+available)?)\b/i.exec(out);
  if (na) out = na[1];
  return clean(out);
};

/** The value after the first label that appears ("Product name: Acetone" → "Acetone"). */
export function field(text, labels) {
  for (const label of labels) {
    const re = new RegExp(`(?:^|\\n)\\s*(?:${label})\\s*(?:[:\\-–—]|\\.{2,})\\s*([^\\n]+)`, "i");
    const m = re.exec(text || "");
    if (m && firstValue(m[1])) return firstValue(m[1]);
    // label alone on its line, value on the next
    const re2 = new RegExp(`(?:^|\\n)\\s*(?:${label})\\s*:?\\s*\\n\\s*([^\\n]+)`, "i");
    const m2 = re2.exec(text || "");
    if (m2 && firstValue(m2[1])) return firstValue(m2[1]);
  }
  return "";
}

/**
 * Like field(), but follows the answer onto the next lines, for sentences that wrap
 * ("Methods for cleaning up: Absorb with sand and / place in a closed container."). It stops
 * at a blank line, the next "Label:" line, a page header or the next section (at most 6 lines).
 */
export function fieldLong(text, labels) {
  const t = text || "";
  for (const label of labels) {
    const re = new RegExp(`(?:^|\\n)[ \\t]*(?:${label})[ \\t]*(?:[:\\-–—]|\\.{2,})?[ \\t]*([^\\n]*)`, "i");
    const m = re.exec(t);
    if (!m) continue;
    const rest = t.slice(m.index + m[0].length).split("\n");
    const parts = [m[1]];
    for (const line of rest.slice(1, 7)) {
      const l = line.trim();
      if (!l || /^[A-Z][A-Za-z ,/()'-]{2,60}:/.test(l) || /^(SECTION|Page\s+\d|Product\s+Name:|Revision\s+Date:|SAFETY DATA SHEET)/i.test(l) || /^\d{1,2}\.\d/.test(l)) break;
      parts.push(l);
    }
    const v = clean(parts.join(" "));
    if (v) return /^(Not\s+(?:applicable|available|determined)|No\s+data(?:\s+available)?)\b/i.test(v) ? firstValue(v) : v.slice(0, 600);
  }
  return "";
}

const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\+\d{1,3}[\s.-]?\d[\d\s.-]{6,}\d/g;

/** H-codes in a text: ["H225", "H319", …], with combined statements ("H300+H310") split. */
export function hazardCodes(text) {
  const found = new Set();
  for (const m of (text || "").matchAll(/\bH(2\d\d|3\d\d|4\d\d)(i)?\b/g)) found.add(`H${m[1]}${m[2] || ""}`);
  return [...found].sort();
}

const PICTOGRAMS = [
  ["GHS01", /GHS0?1\b|exploding bomb/i, "Exploding bomb (explosive)"],
  ["GHS02", /GHS0?2\b|\bflame\b(?! over)/i, "Flame (flammable)"],
  ["GHS03", /GHS0?3\b|flame over circle/i, "Flame over circle (oxidizer)"],
  ["GHS04", /GHS0?4\b|gas cylinder/i, "Gas cylinder (gas under pressure)"],
  ["GHS05", /GHS0?5\b|corrosion/i, "Corrosion (corrosive)"],
  ["GHS06", /GHS0?6\b|skull and crossbones/i, "Skull and crossbones (acute toxicity)"],
  ["GHS07", /GHS0?7\b|exclamation mark/i, "Exclamation mark (irritant, harmful)"],
  ["GHS08", /GHS0?8\b|health hazard/i, "Health hazard (cancer, organ damage)"],
  ["GHS09", /GHS0?9\b|environment/i, "Environment (aquatic toxicity)"],
];

const CAS = /\b(\d{2,7}-\d{2}-\d)\b/;
const PCT = /([<>≤≥]?\s*\d+(?:\.\d+)?\s*(?:-|–|to)\s*[<>≤≥]?\s*\d+(?:\.\d+)?|[<>≤≥]?\s*\d+(?:\.\d+)?)\s*%/;

/** Ingredients from Section 3: [{ name, cas, percent }] — one per line with a CAS number. */
export function ingredients(text) {
  const out = [];
  for (const line of (text || "").split("\n")) {
    const c = CAS.exec(line);
    if (!c) continue;
    const before = line.slice(0, c.index).replace(/CAS\s*(No\.?|number|#)?\s*:?\s*$/i, "");
    const after = line.slice(c.index + c[1].length);
    const pct = PCT.exec(after) || PCT.exec(before);
    const name = clean(before.replace(PCT, "")) || clean(after.replace(PCT, "").replace(/\d+-\d+-\d/, "")) || "(name not given)";
    if (!out.some((x) => x.cas === c[1])) out.push({ name: name.slice(0, 90), cas: c[1], percent: pct ? clean(pct[0]) : "" });
  }
  if (/trade secret|proprietary/i.test(text || "") && !out.length) out.push({ name: "Trade secret / proprietary", cas: "", percent: "" });
  return out;
}

/** Flash point as { c, f, text } from Section 9 text. */
export function flashPoint(text) {
  const v = field(text, ["Flash\\s*point", "Flashpoint"]);
  if (!v) return null;
  const c = /(-?\d+(?:\.\d+)?)\s*°?\s*C\b/i.exec(v);
  const f = /(-?\d+(?:\.\d+)?)\s*°?\s*F\b/i.exec(v);
  const cv = c ? parseFloat(c[1]) : f ? (parseFloat(f[1]) - 32) / 1.8 : null;
  return { text: v, c: cv, f: f ? parseFloat(f[1]) : cv !== null ? cv * 1.8 + 32 : null };
}

const MODES = [
  ["DOT", /^\s*(?:US\s*)?DOT\b|^\s*49\s*CFR|^\s*(?:land|ground|road)\b|^\s*U\.?S\.? Department of Transportation/i],
  ["IATA", /^\s*(?:IATA|ICAO)\b|^\s*air\b/i],
  ["IMDG", /^\s*IMDG\b|^\s*(?:sea|marine|ocean)\b/i],
  ["ADR/RID", /^\s*(?:ADR|RID|ADN)\b/i],
  ["TDG", /^\s*TDG\b|^\s*Canada/i],
];

const transportFrom = (text) => {
  const un = /\b(?:UN|NA)\s?-?\s?(\d{4})\b/.exec(text) || /(?:UN|ID)\s*(?:\/\s*NA\s*)?(?:No\.?|number)?\s*[:#]?\s*(\d{4})\b/i.exec(text);
  const prefix = un && /\bNA\s?-?\s?\d{4}/.test(un[0]) ? "NA" : "UN";
  const cls = /(?:transport\s+)?hazard\s+class(?:\s*\(es\))?\s*[:-]?\s*([1-9](?:\.\d)?)/i.exec(text) || /(?:^|\n)\s*Class(?:\s*\/\s*Division)?\s*[:-]?\s*([1-9](?:\.\d)?)/i.exec(text);
  const pg = /packing\s+group\s*[:-]?\s*(III|II|I)\b/i.exec(text) || /\bPG\s*[:-]?\s*(III|II|I)\b/.exec(text);
  return {
    un: un ? `${prefix}${un[1]}` : "",
    psn: field(text, ["(?:UN\\s+)?proper\\s+shipping\\s+name", "Shipping\\s+name", "Technical\\s+name"]),
    cls: cls ? cls[1] : "",
    pg: pg ? pg[1] : "",
    notRegulated: /not\s+regulated|not\s+(?:classified\s+as\s+)?(?:dangerous|hazardous)\s+(?:goods|material)|not\s+restricted/i.test(text),
  };
};

/** Section 14 → { blocks: [{ mode, un, psn, cls, pg, notRegulated }], …first block's fields }. */
export function transport(text) {
  const lines = (text || "").split("\n");
  const blocks = [];
  let cur = null;
  lines.forEach((line) => {
    // a regulation heading is a short line ("DOT (US)", "IATA:"), not a sentence that mentions IATA
    const mode = line.trim().length <= 60 && MODES.find(([, re]) => re.test(line));
    if (mode) {
      cur = { mode: mode[0], lines: [line] };
      blocks.push(cur);
    } else if (cur) cur.lines.push(line);
  });
  const parsed = blocks.map((b) => ({ mode: b.mode, ...transportFrom(b.lines.join("\n")) })).filter((b) => b.un || b.psn || b.notRegulated);
  const all = transportFrom(text || "");
  const unAll = [...new Set([...(text || "").matchAll(/\b(UN|NA)\s?-?\s?(\d{4})\b/g)].map((m) => `${m[1]}${m[2]}`))];
  return { ...all, unAll, blocks: parsed.length ? parsed : all.un || all.notRegulated ? [{ mode: "", ...all }] : [] };
}

/** Read an SDS's text into the summary. */
export function parseSds(text) {
  const sections = splitSections(text);
  const s = (n) => sections[n] || "";
  const s1 = s(1) || (text || "").slice(0, 3000);
  const s2 = s(2) || text;
  const hCodes = hazardCodes(s2);
  const sigMatch = /signal\s+word\s*[:-]?\s*(danger|warning)/i.exec(s2) || /\b(DANGER|WARNING)\b/.exec(s2);
  const fp = flashPoint(s(9) || text);
  const tr = transport(s(14));
  return {
    found: Object.keys(sections).length,
    sections,
    product: field(s1, ["Product\\s+name", "Product\\s+identifier", "Trade\\s+name", "Product", "Material\\s+name", "Identification\\s+of\\s+the\\s+substance"]),
    productCode: field(s1, ["Product\\s+(?:code|number)", "Part\\s+(?:number|no\\.?)", "Catalog\\s+(?:number|no\\.?)", "NSN"]),
    use: field(s1, ["Recommended\\s+use", "Relevant\\s+identified\\s+uses", "Use"]),
    supplier: (() => {
      const v = field(s1, ["Manufacturer", "Supplier", "Company(?:\\s+name)?", "Distributor", "Responsible\\s+party"]);
      if (v && !/^(no\.?\s*)?\d/i.test(v)) return v;
      // the label gave an address (or nothing): look for a line that names a company
      const co = s1.split("\n").map(clean).find((l) => /\b(Inc\.?|LLC|L\.L\.C\.|Ltd\.?|Limited|Corp\.?|Corporation|Co\.|GmbH|S\.A\.|AG|Werks|Company)\b/.test(l) && !/:\s*$/.test(l) && l.length < 80);
      return co || v;
    })(),
    emergencyPhone: (field(s1, ["Emergency\\s+(?:tele)?phone(?:\\s+number)?", "Emergency\\s+(?:contact|number)", "24[\\s-]*h(?:ou)?r"]) || "").match(PHONE)?.[0] || ((s1.match(/emergency[^\n]*/i) || [""])[0].match(PHONE) || [""])[0],
    signalWord: sigMatch ? sigMatch[1][0].toUpperCase() + sigMatch[1].slice(1).toLowerCase() : "",
    hazards: hCodes.map((code) => {
      const h = H_CODES[code] || H_CODES[code.replace(/i$/, "")];
      return { code, group: h?.[0] || "health", text: h?.[1] || "", plain: h?.[2] || "" };
    }),
    classifications: [...new Set((s2.match(/[A-Z][A-Za-z ,\-()/]+?,?\s*(?:Category|Cat\.)\s*\d[A-Za-z]?/g) || []).map(clean))].slice(0, 12),
    pictograms: (() => {
      // GHS codes anywhere; pictogram names only on the lines about pictograms / symbols
      const lines = s2.split("\n");
      const near = lines.filter((l, i) => /pictogram|symbol/i.test(l) || /pictogram|symbol/i.test(lines[i - 1] || "")).join("\n");
      return PICTOGRAMS.filter(([code, re]) => new RegExp(`\\b${code}\\b|\\bGHS0?${code.slice(-1)}\\b`).test(s2) || re.test(near))
        .filter(([, re]) => !/not\s+applicable|none/i.test(near) || re.source.startsWith("GHS"))
        .map(([code, , name]) => ({ code, name }));
    })(),
    ingredients: ingredients(s(3)),
    properties: {
      state: field(s(9), ["Physical\\s+state", "Appearance", "Form"]),
      color: field(s(9), ["Colou?r"]),
      odor: field(s(9), ["Odou?r"]),
      flashPoint: fp,
      boilingPoint: field(s(9), ["(?:Initial\\s+)?boiling\\s+point(?:\\s+and\\s+boiling\\s+range)?", "Boiling\\s+range"]),
      pH: field(s(9), ["pH"]),
      specificGravity: field(s(9), ["(?:Relative\\s+density|Specific\\s+gravity)(?:\\s*\\(water\\s*=\\s*1\\))?", "Density"]),
      vaporPressure: field(s(9), ["Vapou?r\\s+pressure"]),
    },
    incompatible: field(s(10), ["Incompatible\\s+materials", "Materials\\s+to\\s+avoid", "Incompatibility"]),
    transport: tr,
    revision: field(s(16) || text, ["Revision\\s+date", "Date\\s+of\\s+(?:issue|revision|preparation)", "Issue\\s+date", "Revised"]),
  };
}

/** Plain-words shipping pointers from the summary (never a classification). */
export function shippingHints(sds) {
  const out = [];
  const t = sds.transport;
  const fp = sds.properties.flashPoint;
  if (t.notRegulated && !t.un) out.push("The SDS says it isn't regulated for transport. Check that against the composition and the regulation — SDSs are sometimes out of date or only cover one mode.");
  if (!t.un && !t.notRegulated) out.push("No UN number found in Section 14. Read Section 14 below; if it's blank, classify the material from Sections 2, 3 and 9.");
  if (fp?.c !== null && fp?.c !== undefined) {
    if (fp.c < 60) out.push(`Flash point ${Math.round(fp.c)} °C (${Math.round(fp.f)} °F) is below 60 °C: it meets the Class 3 flammable liquid definition (PG I/II below 23 °C, PG III 23–60 °C, by flash point and boiling point).`);
    else if (fp.c <= 93) out.push(`Flash point ${Math.round(fp.c)} °C (${Math.round(fp.f)} °F): over 60 °C, so not Class 3 by air, but it may be a combustible liquid by ground in the U.S. (flash point 60–93 °C).`);
  }
  if (sds.hazards.some((h) => ["H410", "H411"].includes(h.code)))
    out.push("H410/H411: likely an environmentally hazardous substance / marine pollutant — check for the mark and for UN3077/UN3082 if nothing else applies.");
  if (sds.hazards.some((h) => ["H330", "H331"].includes(h.code))) out.push("Toxic if inhaled (H330/H331): check whether it's a toxic-inhalation (PIH/TIH) material — those have strict limits and are often forbidden by air.");
  if (sds.hazards.some((h) => ["H260", "H261"].includes(h.code))) out.push("Dangerous when wet (H260/H261): keep dry; Division 4.3 by transport.");
  if ((t.unAll || [t.un]).some((u) => ["UN3090", "UN3091", "UN3480", "UN3481"].includes(u)))
    out.push("Lithium batteries: how they ship depends on the Wh rating (lithium ion) or lithium content (lithium metal) of each cell and battery, and whether they're packed with or contained in equipment. Use the Packaging guide and the lithium calculators.");
  if ((t.unAll || []).length > 1) out.push(`Section 14 mentions ${t.unAll.join(", ")}: pick the one that matches how you're shipping it.`);
  return out;
}
