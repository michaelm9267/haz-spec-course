// Shipper's declaration / shipping paper helpers.
//
// AFMAN 24-604: DAF Form 7507, Shipper's Declaration for Dangerous Goods.
// 49 CFR: shipping papers, Part 172 Subpart C (§§ 172.200–172.205) and § 172.604 emergency response number.
// IATA DGR: Shipper's Declaration for Dangerous Goods (Subsection 8.1), air only, built from public
// data (see regulations/iata.jsx): the packing instruction is entered by the shipper.

import { checkLoad } from "./compatibility";
import { division } from "./quantities";
import { ergFor, isTollFree } from "./erg";
import { articleKind } from "./articles";
import { SERVICE_NAMES, fedexChecks, fedexService } from "./fedex";
import { dsnFor, formatAddress, formatPhone, placeOf } from "./dodaac";

export const PACKAGE_TYPES = [
  "Fiberboard box (4G)",
  "Wooden box (4C1)",
  "Plywood box (4D)",
  "Steel box (4A)",
  "Solid plastic box (4H2)",
  "Steel drum (1A1)",
  "Steel drum, removable head (1A2)",
  "Plastic drum (1H1)",
  "Plastic drum, removable head (1H2)",
  "Fiber drum (1G)",
  "Steel jerrican (3A1)",
  "Plastic jerrican (3H1)",
  "Composite packaging (6HG2)",
  "Composite packaging (6HA1)",
  "Cylinder",
  "Overpack",
];

export const UNITS = {
  kg: { label: "kg", dim: "mass", toBase: 1 },
  "kg G": { label: "kg G (gross)", dim: "mass", toBase: 1 },
  g: { label: "g", dim: "mass", toBase: 0.001 },
  lb: { label: "lb", dim: "mass", toBase: 0.45359237 },
  L: { label: "L", dim: "volume", toBase: 1 },
  mL: { label: "mL", dim: "volume", toBase: 0.001 },
  gal: { label: "gal", dim: "volume", toBase: 3.785411784 },
};

export const CFR_MODES = {
  highway: "Highway",
  rail: "Rail",
  vessel: "Vessel",
  airPax: "Air — passenger and cargo aircraft",
  airCao: "Air — cargo aircraft only",
};
export const isAir = (decl) => decl.mode === "airPax" || decl.mode === "airCao";

export const CERTIFICATIONS = {
  // DAF Form 7507 (20250131) certification, as printed on the form.
  afman:
    "I hereby declare that the contents of this consignment are fully and accurately described above by the proper shipping name, and are classified, packaged, marked, and labeled/placarded, and are in all respects in proper condition for transport according to applicable international and national government regulations.  I declare that all of the applicable air transport requirements have been met.",
  cfr: "This is to certify that the above-named materials are properly classified, described, packaged, marked and labeled, and are in proper condition for transportation according to the applicable regulations of the Department of Transportation.",
  cfrAir: "I declare that all of the applicable air transport requirements have been met.",
  // IATA DGR 8.1.6.13
  iata:
    "I hereby declare that the contents of this consignment are fully and accurately described above by the proper shipping name, and are classified, packaged, marked and labelled/placarded, and are in all respects in proper condition for transport according to applicable international and national governmental regulations. I declare that all of the applicable air transport requirements have been met.",
};

// ---------- home station (default shipper) ----------
// The user's own DoDAAC, chosen on the Shipper's declaration page (by duty ZIP or from
// their location) and kept in this browser. New declarations start with it as the shipper.

const HOME_KEY = "hazref.homeShipper";

/** The saved home station: { dodaac, shipper, shipperPhone, shipperDsn, departure, place, overseas }, or null. */
export const loadHomeShipper = () => {
  try {
    const h = JSON.parse(localStorage.getItem(HOME_KEY));
    return h && typeof h.shipper === "string" && h.shipper ? h : null;
  } catch {
    return null;
  }
};

export const saveHomeShipper = (home) => {
  try {
    if (home) localStorage.setItem(HOME_KEY, JSON.stringify(home));
    else localStorage.removeItem(HOME_KEY);
  } catch {
    // storage unavailable: nothing to remember
  }
};

/**
 * Everything about the shipper a DoDAAC address gives: the name and address block, phone,
 * DSN (see dsnFor), its APOE as the airport of departure, its city as the place, and whether
 * it is overseas. Also the shape of the saved home station.
 */
export const shipperFromDodaac = (a) => ({
  dodaac: a.dodaac,
  shipper: formatAddress(a),
  shipperPhone: formatPhone(a.phone),
  shipperDsn: dsnFor(a),
  departure: a.apoe || "",
  place: placeOf(a),
  overseas: Boolean(a.overseas),
});
export const homeShipperFromDodaac = shipperFromDodaac;

/** Departure box: the airport (APOE) when flying, otherwise the origin city (49 CFR by highway, rail, vessel). */
const departureFor = (s, decl, regKey) => (regKey === "cfr" && !isAir(decl) ? s.place : s.departure) || "";

/**
 * Put a shipper (from shipperFromDodaac, or the home station) on a declaration. Its address,
 * phone and DSN replace the old shipper's; the departure and place change only when the
 * DoDAAC has one.
 */
export const fillShipper = (decl, s, regKey) => ({
  ...decl,
  shipper: s.shipper,
  shipperPhone: s.shipperPhone || "",
  shipperDsn: s.shipperDsn || "",
  departure: departureFor(s, decl, regKey) || decl.departure,
  place: s.place || decl.place,
  international: decl.international || Boolean(s.overseas),
});

/** Fill the home station into a declaration's empty shipper fields (a value already entered is kept). */
export const withShipperDefaults = (decl, regKey, home = loadHomeShipper()) => ({
  ...decl,
  shipper: decl.shipper || home?.shipper || "",
  shipperPhone: decl.shipperPhone || home?.shipperPhone || "",
  shipperDsn: decl.shipperDsn || home?.shipperDsn || "",
  departure: decl.departure || (home ? departureFor(home, decl, regKey) : ""),
  place: decl.place || home?.place || "",
});

export const blankDeclaration = (regKey, home = loadHomeShipper()) => ({
  shipper: home?.shipper || "",
  shipperPhone: home?.shipperPhone || "",
  shipperDsn: home?.shipperDsn || "",
  airWaybill: "",
  consignee: "",
  carrier: "",
  // 49 CFR: TCN (AFMAN keeps its TCN in `reference`)
  tcn: "",
  reference: "",
  date: new Date().toISOString().slice(0, 10),
  mode: regKey === "cfr" ? "highway" : "airPax",
  // highway is the 49 CFR default mode, so its departure box is the origin
  departure: home ? departureFor(home, { mode: regKey === "cfr" ? "highway" : "airPax" }, regKey) : "",
  international: Boolean(home?.overseas),
  destination: "",
  radioactive: false,
  emergencyPhone: "",
  emergencyContact: "",
  // undefined = fill automatically from the ERG guides of the materials added
  emergencyInfo: undefined,
  // DAF Form 7507: print the ERG guide lines under Additional Handling Information
  ergOnForm: false,
  // international shipments: a second 24-hour number reachable from abroad
  emergencyPhoneIntl: "",
  emergencyContactIntl: "",
  // FedEx shipment (49 CFR or IATA): check FedEx Ground / Express rules
  fedex: false,
  // undefined = filled automatically from each line (AFMAN Key 19; utils/handling.js)
  additionalInfo: undefined,
  signatory: "",
  signatoryTitle: "",
  place: home?.place || "",
  certification: CERTIFICATIONS[regKey] || CERTIFICATIONS.cfr,
  lines: [],
});

export const afmanLimitedQuantityPacking = "A19.3";

export const newLine = (item, regKey) => ({
  id: item.id,
  // the chosen name of an "A or B" entry (psnOptions); "" until one is chosen
  psn: "",
  technicalName: "",
  packages: "1",
  // vehicles, engines, machinery: the item itself is the "type of packing" ("808 Generator")
  article: Boolean(articleKind(item)),
  packageType: articleKind(item) ? "" : PACKAGE_TYPES[0],
  quantity: "",
  unit: /\bSOLID\b/i.test(item.name) ? "kg" : "L",
  // IATA packing instructions are licensed data: the shipper enters them
  packing: regKey === "afman" ? item.raw.PackingPara || "" : regKey === "iata" ? "" : item.raw.pkgNonBulk && /^\d/.test(item.raw.pkgNonBulk) ? `§173.${item.raw.pkgNonBulk}` : "",
  authorization: "",
  netExplosive: "",
  rq: false,
  limitedQuantity: false,
  waste: false,
});

// ---------- descriptions ----------

const ZONES = { 1: "A", 2: "B", 3: "C", 4: "D" };
export const inhalationZone = (item) => {
  for (const c of item.provisionCodes) if (ZONES[c]) return ZONES[c];
  return undefined;
};

export const subsidiaries = (item) =>
  (item.subsidiaryHazards || []).filter((s) => /^\d/.test(s) && division(s) !== division(item.hazardClass));

// ---------- choosing one proper shipping name ----------
// "Carbon dioxide, solid or Dry ice": the "or" offers a choice of names, and only one goes on
// the package and the declaration (49 CFR 172.101(c)(2); AFMAN A4.5.3.2). A new name starts
// with a capital, a number or "(" after "or" ("or Acetic acid solution", "or 2,5-Norbornadiene",
// "or (BIO) Medical waste"). A lower-case "or" is descriptive text ("wet or hot", "with or
// without burster"), and so is "Packing Group II or III".
const PSN_SPLIT = /,?\s+or\s+(?=[A-Z(]|\d+(?:,\d+)*-)(?!(?:I{1,3}|IV)\b)/;

/** The names to choose from in an "A or B" entry; [] when there is no choice ("see" entries included). */
export const psnOptions = (name) => {
  if (!name || /\bsee\b/i.test(name)) return [];
  const parts = name.split(PSN_SPLIT).map((p) => p.trim().replace(/,$/, "")).filter(Boolean);
  return parts.length > 1 ? parts : [];
};

/** The proper shipping name for a line or package: the chosen alternative, or the entry's name. */
export const properName = (item, choice) => (choice && psnOptions(item.name).includes(choice) ? choice : item.name);

/** The "or" entry still needs one of its names chosen. */
export const psnUnchosen = (item, choice) => psnOptions(item.name).length > 0 && properName(item, choice) === item.name;

export const PSN_CITE = { afman: "AFMAN 24-604, A4.5.3.2", cfr: "49 CFR 172.101(c)(2)", iata: "49 CFR 172.101(c)(2)" };

export const technicalNameRequired = (item, regKey) =>
  regKey === "afman" ? (item.symbols || "").includes("✭") : (item.symbols || "").includes("G");

export const shippingName = (line, item) =>
  `${line.waste ? "Waste " : ""}${properName(item, line.psn)}${line.technicalName.trim() ? ` (${line.technicalName.trim()})` : ""}`;

export const classText = (item) => {
  const subs = subsidiaries(item);
  return `${item.hazardClass}${subs.length ? ` (${subs.join(", ")})` : ""}`;
};

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};
const fmt = (n) => (Math.round(n * 1000) / 1000).toLocaleString();

export const totalQuantity = (line) => {
  const p = num(line.packages);
  const q = num(line.quantity);
  return p && q ? `${fmt(p * q)} ${line.unit}` : "";
};

/** "2 Fiberboard box (4G) × 1 L"; an article (vehicle, generator …): "1 × 808 Generator × 1,200 kg" */
export const packagesText = (line) => {
  const p = num(line.packages);
  const q = num(line.quantity);
  if (!p) return "";
  const qty = q ? ` × ${fmt(q)} ${line.unit}` : "";
  // AFMAN Table A17.1 Key 16.1.6 / IATA: "Overpack Used" after the packages it holds
  const over = line.overpack?.trim() ? `, ${line.overpack.trim()}` : "";
  return line.article ? `${p} × ${line.packageType}${qty}${over}` : `${p} ${line.packageType}${qty}${over}`;
};

/** 49 CFR basic description in § 172.202 order, with RQ in front (§ 172.203(c)). */
export const basicDescription = (line, item) =>
  [line.rq && "RQ", item.un, shippingName(line, item), classText(item), item.pg && `PG ${item.pg}`].filter(Boolean).join(", ");

/** Additional entries required by § 172.203 / AFMAN for this line. */
export const additionalDescription = (line, item, decl) => {
  const out = [];
  const zone = inhalationZone(item);
  const d = division(item.hazardClass);
  if (zone && (d === "2.3" || d === "6.1")) out.push(`${d === "2.3" ? "Toxic" : "Poison"}-Inhalation Hazard, Zone ${zone}`);
  if (line.limitedQuantity) out.push("Limited Quantity");
  if (division(item.hazardClass)?.[0] === "1" && line.netExplosive) out.push(`NEW ${line.netExplosive} kg`);
  if (decl.mode === "airCao" || (decl.mode === "airPax" && item.cargoOnly)) out.push("Cargo Aircraft Only");
  return out;
};

// ---------- checks ----------

const classNum7 = (item) => division(item.hazardClass)?.[0] === "7";

export const parseLimit = (s) => {
  const m = /^([\d.]+)\s*(kg|L|g|mL)\b/i.exec((s || "").trim());
  if (!m) return null;
  const unit = Object.keys(UNITS).find((u) => u.toLowerCase() === m[2].toLowerCase());
  return { value: parseFloat(m[1]) * UNITS[unit].toBase, dim: UNITS[unit].dim, text: s.trim() };
};

/**
 * @returns [{ level: "error" | "warn", text }]
 */
export function checkDeclaration(decl, items, regKey, substances = [], erg = null) {
  const issues = [];
  const add = (level, text) => issues.push({ level, text });
  const lines = decl.lines.map((l) => ({ line: l, item: items[l.id] })).filter((x) => x.item);

  if (!decl.shipper.trim()) add("error", "Enter the shipper's name and address.");
  if (!decl.consignee.trim()) add("error", "Enter the consignee's name and address.");
  if (!lines.length) add("error", "Add at least one hazardous material.");
  if (!decl.emergencyPhone.trim())
    add("error", regKey === "afman" ? "Enter a 24-hour emergency response telephone number." : "Enter a 24-hour emergency response telephone number (§ 172.604).");
  if (decl.international && isTollFree(decl.emergencyPhone) && !(decl.emergencyPhoneIntl || "").trim())
    add(
      "warn",
      "International shipment: a toll-free (1-800) number usually can't be dialled from outside the U.S. Add a 24-hour number that can be reached from every country on the route."
    );
  if (!decl.signatory.trim()) add("error", "Enter the name of the person signing the certification.");
  if (regKey === "cfr" && lines.length && !decl.ergOnForm)
    add("warn", "ERG guides aren't printed on the form: keep the emergency response information (e.g. the ERG guide pages) with the shipping paper (§ 172.602).");

  // AFMAN Chapter 3 / mobility (A17.3)
  if (regKey === "afman" && decl.chapter3) {
    if (!(decl.reference || "").trim()) add("warn", "Chapter 3 / mobility: enter the transportation control number (TCN) in Key 5 (A17.3.4.2, DTR 4500.9-R Part III, Appendix H).");
    if (lines.some(({ item }) => classNum7(item)) && lines.some(({ item }) => !classNum7(item))) add("warn", "Radioactive material can't share a Chapter 3 / mobility declaration with other materials: use a separate Shipper's Declaration for it (A17.3.2).");
  }

  const substanceMap = new Map(substances.map((s) => [s.substance.toLowerCase(), s]));
  // FedEx carrier rules (49 CFR or IATA; AFMAN shipments go on military aircraft)
  const fedex = regKey !== "afman" && Boolean(decl.fedex);
  const service = fedexService(regKey, decl.mode);

  lines.forEach(({ line, item }, n) => {
    const label = `Line ${n + 1} (${item.un || item.name})`;
    if (item.forbidden) add("error", `${label}: this entry is forbidden for transport.`);
    if (item.airForbidden && (isAir(decl) || regKey === "afman")) add("error", `${label}: forbidden on aircraft.`);
    if (psnUnchosen(item, line.psn))
      add("error", `${label}: “${item.name}” offers a choice of names. Choose the one proper shipping name that fits the material (${PSN_CITE[regKey] || PSN_CITE.cfr}).`);
    if (technicalNameRequired(item, regKey) && !line.technicalName.trim())
      add("error", `${label}: a technical name is required in parentheses after the shipping name.`);
    if (!num(line.packages)) add("error", `${label}: enter the number of ${line.article ? "items" : "packages"}.`);
    if (line.article && !(line.packageType || "").trim())
      add("error", `${label}: enter what the item is (e.g. 808 Generator, 6-PAX Truck): it's the type of packing, “1 × 808 Generator × 1,200 kg”.`);
    if (!num(line.quantity)) add("error", `${label}: enter the quantity per package.`);
    if (division(item.hazardClass)?.[0] === "1" && !line.netExplosive) add("warn", `${label}: enter the net explosive weight (NEW) for Class 1.`);
    if (regKey === "afman" && item.cargoOnly && decl.mode === "airPax")
      add(
        "error",
        decl.chapter3
          ? `${label}: Cargo Aircraft Only entry. On a Chapter 3 mission it may fly with unit participants (3.6), but Key 7 must still show Cargo Aircraft Only (A17.3.4.3). Select "Cargo aircraft only".`
          : `${label}: this entry is limited to cargo aircraft only (special provisions ${item.provisionCodes.filter((c) => /^P[1-4]$/.test(c)).join(", ")}). Select "Cargo aircraft only".`
      );

    if (regKey === "iata" && !line.packing.trim())
      add("error", `${label}: enter the IATA packing instruction (e.g. 353, Y341) from the current DGR.`);
    if (regKey !== "afman" && isAir(decl)) {
      const limitText = decl.mode === "airPax" ? item.raw.qtyPassenger : item.raw.qtyCargo;
      const where = decl.mode === "airPax" ? "passenger aircraft" : "cargo aircraft";
      const ref = regKey === "iata" ? " (49 CFR reference; check the IATA DGR)" : "";
      if (limitText === "Forbidden")
        add("error", `${label}: forbidden on ${where} (§ 172.101 column 9${regKey === "iata" ? "; 49 CFR reference, check the IATA DGR" : ""}).`);
      const limit = parseLimit(limitText);
      const q = num(line.quantity);
      const unit = UNITS[line.unit];
      if (limit && q && unit.dim === limit.dim && q * unit.toBase > limit.value + 1e-9)
        add(regKey === "iata" ? "warn" : "error", `${label}: ${fmt(q)} ${line.unit} per package exceeds the ${where} limit of ${limit.text}${ref}.`);
    }

    if (fedex) {
      const unit = UNITS[line.unit];
      const kg = unit?.dim === "mass" && num(line.quantity) ? num(line.quantity) * unit.toBase : undefined;
      fedexChecks(item, service, { kgPerPackage: kg, limitedQuantity: line.limitedQuantity, waste: line.waste })
        .filter((c) => service || n === 0) // the "no rail or vessel" warning once, not per line
        .forEach((c) => add(c.level, service ? `${label}: ${SERVICE_NAMES[service]}: ${c.text}` : c.text));
    }

    if (erg && item.un && !ergFor(erg, item))
      add("warn", `${label}: ${item.un} is not listed in the ${erg.edition}. Enter emergency response information for it yourself.`);

    const sub = substanceMap.get(properName(item, line.psn).toLowerCase()) || substanceMap.get(item.name.toLowerCase()) || substanceMap.get(line.technicalName.trim().toLowerCase());
    if (sub && !line.rq)
      add("warn", `${label}: ${sub.substance} is a listed hazardous substance (RQ ${sub.lbs} lb / ${sub.kg} kg). Mark "RQ" if a package contains at least that amount.`);
  });

  if (fedex && service === "express" && lines.length) {
    add("warn", "FedEx FX-18: from the U.S., FedEx Express needs the declaration made in FedEx shipping software, recognized shipper software or FedEx-recognized DG vendor software. Use this one to prepare and check the entries.");
    add("warn", "FedEx FX-08: hand over three copies, at least two with red hatchings in the margins (turn on Red borders), plus one black-and-white copy on each additional package.");
  }

  const mode = regKey === "afman" ? "afman2" : regKey === "iata" ? "iataAir" : decl.mode === "highway" ? "cfrHighway" : isAir(decl) ? "cfrAir" : null;
  if (mode && lines.length > 1) {
    const { pairs } = checkLoad(lines.map(({ item }, i) => ({ key: i, item })), mode);
    pairs
      .filter((p) => ["X", "O", "cargo"].includes(p.level))
      .forEach((p) =>
        add(p.level === "X" ? "error" : "warn", `Compatibility: ${p.a.item.un} and ${p.b.item.un} — ${p.reasons[0].text} (${p.reasons[0].cite})`)
      );
  }
  return issues;
}
