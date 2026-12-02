// Reading a DOT special permit (DOT-SP) and putting it in plain words.
//
// PHMSA issues every special permit in the same numbered layout (49 CFR Part 107,
// Subpart B): 1 Grantee, 2 Purpose and limitations, 3 Regulatory system affected,
// 4 Regulations from which exempted, 5 Basis, 6 Hazardous materials, 7 Safety control
// measures, 8 Special provisions, 9 Modes of transportation authorized, 10 Modal
// requirements, 11 Compliance, 12 Reporting requirements. This finds those sections in
// the text of the permit (from its PDF) and explains each one. It's pattern matching on
// the permit's own words: the permit itself is what governs.

export const PHMSA_SEARCH = (n) => `https://www.phmsa.dot.gov/approvals-and-permits/hazmat/special-permits-search${n ? `?spn=${n}` : ""}`;
export const PHMSA_PDF = (n) => `https://www.phmsa.dot.gov/hazmat/documents/offer/SP${n}.pdf/offerserver/SP${n}`;
export const ARCHIVE_PDF = (n) => `https://web.archive.org/web/2/${PHMSA_PDF(n)}`;

/** "DOT-SP 7573", "SP7573", "dot sp-7573", "E-4368" → "7573". */
export const permitNumber = (s) => {
  const m = /(?:SP|E)?\s*-?\s*(\d{3,6})\b/i.exec(String(s || "").replace(/DOT/i, ""));
  return m ? m[1] : "";
};

// ---------- sections ----------
export const PERMIT_SECTIONS = [
  { key: "grantee", n: 1, re: /^GRANTEES?\b/, title: "Who holds it", what: "The company or agency the permit was issued to." },
  { key: "purpose", n: 2, re: /^PURPOSE/, title: "What it allows", what: "What the permit lets you do that the regulations normally don't, and its limits." },
  { key: "system", n: 3, re: /^REGULATORY SYSTEM/, title: "Regulations it falls under", what: "Which parts of 49 CFR the permit sits within." },
  { key: "exempted", n: 4, re: /^REGULATIONS? FROM WHICH/, title: "Rules it lets you bend", what: "The exact regulations you don't have to meet, and in what way." },
  { key: "basis", n: 5, re: /^BASIS/, title: "Why it was issued", what: "The application or review the permit is based on." },
  { key: "materials", n: 6, re: /^HAZARDOUS MATERIALS?/, title: "Materials it covers", what: "Only these materials can ship under the permit." },
  { key: "safety", n: 7, re: /^SAFETY CONTROL/, title: "How to pack and handle", what: "The packaging, testing and handling you must follow — the heart of the permit." },
  { key: "provisions", n: 8, re: /^SPECIAL PROVISIONS?/, title: "Special provisions", what: "Extra conditions: who else may use it, copies to keep, limits." },
  { key: "modes", n: 9, re: /^MODES? OF TRANSPORTATION/, title: "How it can travel", what: "Truck, rail, ship, cargo or passenger aircraft." },
  { key: "modal", n: 10, re: /^MODAL REQUIREMENTS?/, title: "Carrying the permit", what: "Extra rules for each way of shipping, usually a copy of the permit aboard." },
  { key: "compliance", n: 11, re: /^COMPLIANCE/, title: "Staying legal", what: "What happens if it isn't followed, and the training required." },
  { key: "reporting", n: 12, re: /^REPORTING/, title: "If something goes wrong", what: "Incident reporting." },
];

// Lines that are page furniture, not content.
const FURNITURE = [
  /^Continuation of DOT/i,
  /^(st|nd|rd|th)$/i,
  /^Tracking Number:/i,
  /^Page \d+/i,
  /^PO:\s*\w*$/i,
];

/** Clean up pdf.js text: rejoin spaced hyphens ("one - time" → "one-time") and drop page headers. */
export function normalizePermitText(raw) {
  const lines = String(raw || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim());
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l) continue;
    if (FURNITURE.some((re) => re.test(l))) {
      // the page header is followed by the issue date again
      if (/^Continuation of DOT/i.test(l) && /^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(lines[i + 1] || "")) i += 1;
      continue;
    }
    // a hyphen at the end of a line joins the next one ("N14.1 -" / "2012")
    if (/\s-$/.test(l) && lines[i + 1]) {
      lines[i + 1] = `${l.replace(/\s-$/, "-")}${lines[i + 1]}`;
      continue;
    }
    out.push(l.replace(/(\w) - (?=\w)/g, "$1-").replace(/,\s*-\s*(?=\d)/g, ", -").replace(/\( /g, "(").replace(/ \)/g, ")").replace(/ ([,.;:])(?=\s|$)/g, "$1"));
  }
  return out.join("\n");
}

const MONTH_DATE = /^([A-Z][a-z]+ \d{1,2}, \d{4})$/m;

/** Lettered paragraphs "a. … b. …" of a section, each with its nested text. */
export function paragraphs(body) {
  const parts = [];
  for (const line of body.split("\n")) {
    const m = /^([a-z])\.\s+(.*)$/.exec(line);
    if (m && (parts.length === 0 ? m[1] === "a" : m[1].charCodeAt(0) === parts[parts.length - 1].letter.charCodeAt(0) + 1)) parts.push({ letter: m[1], text: m[2] });
    else if (parts.length) parts[parts.length - 1].text += `\n${line}`;
    else parts.push({ letter: "", text: line });
  }
  return parts.map((p) => ({ ...p, text: p.text.trim() })).filter((p) => p.text);
}

/** Join wrapped lines into running text, keeping (1), (i), (A) sub-items on their own lines. */
export const flow = (text) =>
  String(text || "")
    .split("\n")
    .reduce((acc, line) => (/^(\((?:\d{1,2}|[ivx]{1,5}|[A-Z])\)\s|o |• )/.test(line) || !acc ? `${acc}${acc ? "\n" : ""}${line}` : `${acc} ${line}`), "")
    .trim();

// ---------- hazardous materials table (section 6) ----------
const TABLE_HEAD = /Hazardous Materials Description|Proper Shipping Name|^Class\/|^Division|Number$|^fication|Identi-?$|Packing Group|^Hazard\b.*Packing/i;
const ROW = /^(.*?)\s+(\d(?:\.\d)?[A-Z]?|Various|N\/A|See below)\s+((?:UN|NA)\s?\d{4}|Various|N\/A)\s*((?:I{1,3}|N\/A|Various)(?:,?\s*(?:I{1,3})?(?:\s*(?:or|and)\s*I{1,3})?)*)?\s*$/i;

export function materialsTable(body) {
  const rows = [];
  for (const line of body.split("\n")) {
    if (TABLE_HEAD.test(line)) continue;
    const m = ROW.exec(line);
    if (m && m[1]) rows.push({ name: m[1].trim(), cls: m[2], un: m[3].replace(/\s/, ""), pg: (m[4] || "").trim() });
    else if (rows.length) rows[rows.length - 1].name += ` ${line}`;
  }
  return rows;
}

// ---------- modes (section 9) ----------
export const MODES = [
  { key: "highway", re: /motor vehicle|highway/i, label: "Truck (highway)" },
  { key: "rail", re: /rail/i, label: "Rail" },
  { key: "vessel", re: /vessel/i, label: "Ship (vessel)" },
  { key: "cao", re: /cargo aircraft only|cargo-only aircraft|cargo aircraft/i, label: "Cargo aircraft only" },
  { key: "pax", re: /passenger[- ]carrying aircraft|passenger aircraft/i, label: "Passenger aircraft" },
];
export const modesIn = (text) => MODES.filter((m) => m.re.test(String(text || "").replace(/\s+/g, " ")));

// ---------- regulations exempted (section 4) ----------
// What the most common sections normally require, for "normally … / this permit …".
export const CFR_TITLES = {
  "Part 172": "hazard communication: shipping papers, marking, labeling, placarding, emergency response information and training",
  "Part 173": "the general requirements for shipments and packagings",
  "Part 175": "the rules for carriage by aircraft",
  "Part 177": "the rules for carriage by public highway",
  "Part 178": "the specifications packagings must be built to",
  "Part 180": "continuing qualification and maintenance of packagings",
  "107.503": "cargo tank manufacturers must hold an ASME stamp",
  "171.2": "you may only offer hazmat in line with the regulations",
  "172.101": "using the Hazardous Materials Table entry (name, class, packaging, quantity limits)",
  "172.102": "following the special provisions listed for the entry",
  "172.200": "shipping papers",
  "172.202": "the basic description on the shipping paper",
  "172.203": "additional entries on the shipping paper",
  "172.204": "the shipper's certification",
  "172.300": "package marking",
  "172.301": "marking non-bulk packages with the shipping name, ID number and specification",
  "172.302": "marking bulk packagings",
  "172.400": "hazard labels",
  "172.401": "labels that don't match the contents being prohibited",
  "172.402": "subsidiary and Cargo Aircraft Only labels",
  "172.500": "placards",
  "172.504": "placarding vehicles",
  "172.600": "emergency response information",
  "172.704": "hazmat training",
  "173.22a": "only the permit holder may use packagings authorized by a special permit",
  "173.24": "the general packaging requirements",
  "173.24a": "the additional general requirements for non-bulk packagings",
  "173.24b": "the additional general requirements for bulk packagings",
  "173.27": "the extra packaging requirements for air",
  "173.28": "reuse and reconditioning of packagings",
  "173.29": "empty packagings",
  "173.56": "explosives being classed and approved",
  "173.61": "explosives not being packed with other materials",
  "173.62": "the specific packaging for explosives",
  "173.163": "the packaging for hydrogen fluoride",
  "173.185": "the packaging, marking and limits for lithium batteries",
  "173.201": "the non-bulk packaging for PG I liquids",
  "173.202": "the non-bulk packaging for PG II liquids",
  "173.203": "the non-bulk packaging for PG III liquids",
  "173.241": "bulk packaging for certain low-hazard liquids and solids",
  "173.242": "bulk packaging for certain medium-hazard liquids and solids",
  "173.243": "bulk packaging for certain high-hazard liquids and dual-hazard materials",
  "173.301": "the general requirements for shipping gases in cylinders",
  "173.301a": "extra requirements for specification cylinders",
  "173.302": "filling cylinders with non-liquefied (permanent) gases",
  "173.302a": "extra requirements for non-liquefied gases in specification cylinders",
  "173.304": "filling cylinders with liquefied gases",
  "173.304a": "extra requirements for liquefied gases in specification cylinders",
  "173.306": "limited quantities of compressed gases",
  "173.309": "fire extinguishers",
  "173.420": "the packaging for uranium hexafluoride",
  "174.3": "rail carriers only accepting shipments that meet the regulations",
  "175.3": "air carriers only accepting shipments that meet the regulations",
  "175.75": "quantity limits and loading on aircraft",
  "176.3": "vessels only accepting shipments that meet the regulations",
  "177.801": "highway carriers only accepting shipments that meet the regulations",
  "178.35": "the general requirements for specification cylinders",
  "180.205": "cylinder requalification (retesting)",
  "180.407": "cargo tank testing and inspection",
};

/** Section numbers or parts named in a clause: ["173.301", "Part 172"]. */
export const citedSections = (text) => {
  const found = [];
  for (const m of String(text).matchAll(/Parts?\s+(\d{3})(?:\s*(?:and|,|-|through)\s*(\d{3}))?/gi)) {
    found.push(`Part ${m[1]}`);
    if (m[2]) found.push(`Part ${m[2]}`);
  }
  for (const m of String(text).matchAll(/\b(1[078]\d\.\d+[a-z]?)(?:-\d+)?/g)) found.push(m[1]);
  return [...new Set(found)];
};

/** Section 4 split into "§ … in that …" clauses, each with what the rule normally requires. */
export function exemptions(body) {
  const text = flow(body).replace(/^49 CFR\s*/i, "");
  return text
    .split(/;\s*(?:and\s+)?(?=(?:49 CFR\s*)?(?:§|Parts?\b|\d{3}\.\d))|\.\s+(?=49 CFR\b)/)
    .map((clause) => {
      const [rules, why] = clause.split(/\s+in that\s+/i);
      const sections = citedSections(rules);
      return {
        rules: rules.replace(/^(?:and\s+|49 CFR\s*)/i, "").trim(),
        why: (why || "").replace(/\.$/, "").trim(),
        normally: sections.map((s) => CFR_TITLES[s]).filter(Boolean),
      };
    })
    .filter((c) => c.rules);
}

// ---------- plain wording ----------
const PLAIN = [
  [/\bThis special permit authorizes\b/g, "This permit allows"],
  [/\bthis special permit\b/gi, "this permit"],
  [/\bspecial permit\b/gi, "permit"],
  [/\btransportation in commerce of\b/gi, "shipping of"],
  [/\btransportation in commerce\b/gi, "shipping"],
  [/\bin commerce\b/gi, ""],
  [/\bHazardous Materials Regulations \(HMR\)/g, "hazmat regulations (49 CFR 171–180)"],
  [/\bthe HMR\b/g, "the hazmat regulations"],
  [/\bHMR\b/g, "hazmat regulations"],
  [/\bherein\b/gi, "in this permit"],
  [/\bhereinafter\b/gi, "from here on"],
  [/\bthereon\b/gi, "on it"],
  [/\bshall\b/gi, "must"],
  [/\bprescribed\b/gi, "required"],
  [/\bin conformance with\b/gi, "following"],
  [/\bin accordance with\b/gi, "following"],
  [/\bconforming to\b/gi, "meeting"],
  [/\bconform to\b/gi, "meet"],
  [/\bnon-DOT specification\b/gi, "non-standard (not built to a DOT specification)"],
  [/\bofferor\b/gi, "shipper"],
  [/\boffered for transportation\b/gi, "shipped"],
  [/\boffer(?:ed)? or reoffer(?:ed)?\b/gi, "shipped or reshipped"],
  [/\breoffer\b/gi, "ship it again"],
  [/\bOffice of Hazardous Materials Safety\b/g, "PHMSA's hazmat office"],
  [/\bAssociate Administrator for Hazardous Materials Safety\b/g, "PHMSA's head of hazmat safety"],
  [/\bprovided (?=no|that)/gi, "as long as "],
  [/\bsubsequent\b/gi, "later"],
  [/\bprior to\b/gi, "before"],
  [/\bin lieu of\b/gi, "instead of"],
  [/\butilize[ds]?\b/gi, "use"],
  [/\s{2,}/g, " "],
];
export const plainWords = (text) =>
  PLAIN.reduce((t, [re, to]) => t.replace(re, to), String(text || "").replace(/\s*\n\s*/g, " "))
    .replace(/ ([,.])/g, "$1")
    .replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase())
    .trim();

// ---------- who can use it ----------
export function whoCanUse(sections) {
  const purpose = sections.purpose || "";
  const grantee = flow(sections.grantee || "");
  const provisions = sections.provisions || "";
  const out = [];
  if (/individual authorization letter/i.test(grantee))
    out.push("Several companies or agencies hold this permit. Each holder (“party”) gets its own authorization letter, and you must have yours.");
  else if (grantee) out.push(`Issued to ${grantee.split("\n")[0]}.`);
  if (/No party status will be granted/i.test(purpose))
    out.push("No one else can apply to join it (“no party status”): only the holder named here may use it.");
  if (/party status may not be granted to a manufacturing permit/i.test(purpose) || /authorizes the manufacture/i.test(purpose))
    out.push("It's a manufacturing permit: the maker builds and marks the packaging under it. Anyone may then fill and ship that packaging as the permit allows (§ 173.22a), with a copy of the permit.");
  if (/not a holder of this special permit[^.]*may reoffer/i.test(provisions))
    out.push("If you receive a package shipped under this permit, you can ship it on without holding the permit, as long as you don't change the package or contents and you follow the permit.");
  if (!out.length) out.push("Check section 1 and the special provisions for who may use it. You can apply to become a party under 49 CFR 107.107.");
  return out;
}

// ---------- expiration ----------
export function expirationStatus(expiration, today = new Date()) {
  if (!expiration) return { status: "none", text: "No expiration date in this copy. Check PHMSA's search page for the current revision and date." };
  const exp = new Date(`${expiration}T23:59:59`);
  const days = Math.floor((exp - today) / 86400000);
  if (days < 0)
    return {
      status: "expired",
      days,
      text: `Expired ${expiration} (in this copy). Check PHMSA for a newer revision. If the holder applied to renew at least 60 days before it expired, it stays in force until PHMSA decides (49 CFR 107.109(b)); AFMAN 24-604 2.4.1 then needs the timely-filing letter or “Renewal Requested, Current Special Permit Still Valid”.`,
    };
  if (days <= 90) return { status: "soon", days, text: `Expires ${expiration}, in ${days} day${days === 1 ? "" : "s"}. Check that a renewal is in.` };
  return { status: "valid", days, text: `Good through ${expiration} (in this copy).` };
}

// ---------- the permit ----------
export function parsePermit(raw, { today } = {}) {
  const text = normalizePermitText(raw);
  const lines = text.split("\n");
  const sections = {};
  let current = null;
  let expect = 1;
  const head = [];
  for (const line of lines) {
    const m = /^(\d{1,2})\.\s*([A-Z][A-Z]+[^:]{0,60}?)\s*:\s*(.*)$/.exec(line);
    const sec = m && PERMIT_SECTIONS.find((s) => s.re.test(m[2].trim()));
    if (sec && Number(m[1]) >= expect) {
      current = sec.key;
      expect = Number(m[1]) + 1;
      sections[current] = m[3] ? `${m[3]}` : "";
      continue;
    }
    if (current) sections[current] += `${sections[current] ? "\n" : ""}${line}`;
    else head.push(line);
  }
  // the end matter (signature, "Address all inquiries") isn't part of section 12
  if (sections.reporting) sections.reporting = sections.reporting.split(/\nIssued (?:in|at) /i)[0];

  const all = head.join("\n");
  const number = (/DOT-?\s?SP\s?-?\s?(\d{3,6})/i.exec(text) || /DOT-?\s?E\s?-?\s?(\d{3,6})/i.exec(text) || [])[1] || "";
  const revision = ((/\(\s*([A-Z][A-Z -]*REVISION)\s*\)/i.exec(all) || [])[1] || "").replace(/\s+/g, " ").replace(/- /g, "-").trim();
  const issued = (MONTH_DATE.exec(all) || [])[1] || "";
  const expiration = (/EXPIRATION DATE\s*:\s*(\d{4}-\d{2}-\d{2})/i.exec(text) || [])[1] || "";
  const purpose = sections.purpose || "";
  const purposeParas = paragraphs(purpose);
  const what = flow(purposeParas[0]?.text || purpose);
  const kind = /authorizes the manufacture/i.test(what)
    ? "manufacturing"
    : /one-time/i.test(what)
      ? "one-time"
      : /authorizes the transportation|authorizes the (?:shipment|use)/i.test(what)
        ? "transport"
        : "other";
  const materials = materialsTable(sections.materials || "");
  const modes = modesIn(sections.modes);
  const found = PERMIT_SECTIONS.filter((s) => sections[s.key] !== undefined).length;
  return {
    text,
    number,
    revision,
    issued,
    expiration,
    expiry: expirationStatus(expiration, today),
    grantee: flow(sections.grantee || ""),
    what,
    whatPlain: plainWords(what),
    kind,
    sections,
    purposeParas,
    exemptions: sections.exempted ? exemptions(sections.exempted) : [],
    materials,
    un: [...new Set((sections.materials || "").match(/\b(?:UN|NA)\s?\d{4}\b/g) || [])].map((u) => u.replace(/\s/, "")),
    modes,
    whoCanUse: whoCanUse(sections),
    found,
  };
}

/** What anyone shipping under the permit has to do, from the regulations and the permit's own text. */
export function permitChecklist(p, regKey) {
  const n = p.number ? `DOT-SP ${p.number}` : "DOT-SP (number)";
  const afman = regKey === "afman";
  const items = [
    {
      text: `Mark each package “${n}”, near the shipping name.`,
      cite: afman ? "AFMAN 24-604, A14.3.5" : "49 CFR 172.301(c)",
    },
    {
      text: afman
        ? `Send a copy of the permit with each shipment; it must go with the cargo through the Defense Transportation System.`
        : `Enter “${n}” on the shipping paper, after the basic description of each material shipped under it.`,
      cite: afman ? "AFMAN 24-604, 2.4.1–2.4.2" : "49 CFR 172.203(a)",
    },
  ];
  const provisions = flow(p.sections.provisions || "");
  const modal = flow(p.sections.modal || "");
  if (/maintained at each facility/i.test(provisions) || afman)
    items.push({ text: "Keep a current copy of the permit at each place the package is offered or reoffered.", cite: afman ? "AFMAN 24-604, 2.4.3" : "permit, special provisions" });
  const aboard = /carried aboard each ([^.]+?)(?: used|\.|$)/i.exec(modal);
  if (aboard) items.push({ text: `Carry a current copy aboard each ${aboard[1].replace(/\s+/g, " ")}.`, cite: "permit, modal requirements" });
  if (/training/i.test(p.sections.compliance || ""))
    items.push({ text: "Everyone who does a job covered by the permit must be trained on it, on top of the normal hazmat training.", cite: "permit, compliance; 49 CFR 172.704" });
  if (/one-time/i.test(p.what)) items.push({ text: "It covers one shipment only (one-time, one-way). It can't be reused.", cite: "permit, purpose" });
  items.push({ text: "Only ship the materials, quantities and packagings the permit lists, by the modes it allows.", cite: "permit, sections 6, 7 and 9" });
  if (p.expiry.status === "expired") items.push({ text: "This copy is past its expiration date: don't use it until you've confirmed the current status with PHMSA.", cite: "permit, compliance", warn: true });
  if (afman) items.push({ text: "A DOT special permit gives no relief from international rules (ICAO/IATA): other approvals may be needed outside U.S. military installations.", cite: "AFMAN 24-604, 2.4.4" });
  return items;
}

/** Glossary for words permits use. */
export const PERMIT_TERMS = [
  ["Grantee / holder", "The company or agency the permit was issued to."],
  ["Party / party status", "Another company added to an existing permit, with its own authorization letter (49 CFR 107.107)."],
  ["HMR", "The Hazardous Materials Regulations, 49 CFR Parts 171–180."],
  ["Exempted from", "You don't have to meet that rule — but only in the way the permit describes."],
  ["Non-DOT specification", "A packaging not built to one of the standard DOT specifications in Part 178."],
  ["Reoffer", "Ship again a package you received, without opening or changing it."],
  ["Revision", "Permits are updated; the latest revision replaces all earlier ones."],
  ["OHMS / OHMSPA", "PHMSA's Office of Hazardous Materials Safety (Special Permits and Approvals)."],
  ["Timely filing", "A renewal applied for at least 60 days before expiry keeps the permit in force until PHMSA decides (49 CFR 107.109(b))."],
];
