// Additional Handling Information (DAF Form 7507 Key 19): the statements AFMAN 24-604
// Table A17.1 Key 19 calls for, worked out from each line's UN number (its class, division
// and shipping name) and the few facts only the shipper knows (line.handling).
//
// One statement per line of the box, each prefixed with the UN number (or, for a vehicle or
// piece of equipment, what the item is) so it's clear which entry it belongs to.
//
// The 24-hour emergency number (Key 19.1.4) has its own place on the form, under the box.

import { articleKind, defaultArticle, handlingEntries, metricWithUs } from "./articles";
import { division } from "./quantities";

const has = (re, item) => re.test(item.name || "");
const cls = (item) => division(item.hazardClass) || "";

/** Which Key 19 facts apply to this entry: what the line editor asks for. */
export function handlingNeeds(item, line = {}, regKey = "afman") {
  if (regKey !== "afman") return {};
  const d = cls(item);
  const article = Boolean(line.article || articleKind(item));
  const reactive = (d === "4.1" && has(/SELF-REACTIVE|POLYMERIZING/i, item)) || d === "5.2";
  // "…, not refrigerated liquid" (UN3167–UN3169 gas samples) is the opposite of cryogenic
  const cryogenic = d[0] === "2" && has(/(?<!NOT )REFRIGERATED LIQUID/i, item);
  return {
    // non-pressurized gas samples aren't valved cylinders: no orientation statement
    orientation: d[0] === "2" && !cryogenic && !has(/AEROSOL|LIGHTER|RECEPTACLES, SMALL|CARTRIDGE|EXTINGUISHER|GAS SAMPLE, NON-PRESSURIZED/i, item) && !article,
    cryogenic,
    reactive,
    sunlight: (d === "4.1" && has(/SELF-REACTIVE/i, item)) || d === "5.2",
    temperature: reactive && has(/TEMPERATURE CONTROLLED/i, item),
    explosive: d[0] === "1",
    grandfathered: d[0] === "1" && /^A27/i.test((line.packing || "").trim()),
    radioactive: d[0] === "7",
    extinguisher: item.un === "UN1044",
    components: article || ["UN2990", "UN3072"].includes(item.un) || has(/DANGEROUS GOODS IN (MACHINERY|APPARATUS)|^ARTICLES CONTAINING/i, item),
    article,
    // a Table A4.1 "KIT" entry is already described as one (Key 19.2.1)
    kit: !has(/\bKITS?\b/i, item),
  };
}

const trim = (v) => String(v ?? "").trim();

/** The Key 19 statements for one declaration line, without the UN prefix. */
export function handlingStatements(line, item, regKey = "afman") {
  if (regKey !== "afman") return [];
  const n = handlingNeeds(item, line, regKey);
  const h = line.handling || {};
  const out = [];
  const add = (s) => s && out.push(s);

  // 19.1 general
  if (h.caa) add(`PACKAGING AUTHORIZED BY COMPETENT AUTHORITY OF ${trim(h.caaCountry).toUpperCase() || "THE UNITED STATES OF AMERICA (USA)"}.`);
  if (trim(h.dotSp)) add(`Hazard Class Label exempted by ${/^DOT-SP/i.test(trim(h.dotSp)) ? trim(h.dotSp) : `DOT-SP ${trim(h.dotSp)}`}`);
  if (trim(h.subsidiarySource)) add(`Subsidiary hazard Assigned Per ${trim(h.subsidiarySource)}`); // Key 14
  if (trim(h.instruction)) add(trim(h.instruction)); // 19.1.2, from the packing paragraph

  // 19.2 kits
  if (n.kit && h.kit) {
    add("Item is a kit");
    if (trim(h.kitPiece)) add(`contained in kit piece number ${trim(h.kitPiece)}`);
  }

  // 19.3 Class 1
  if (n.explosive) {
    if (trim(h.newqd)) add(`NEWQD: ${trim(h.newqd)} kg`);
    if (h.ottoFuel)
      add("Contains Otto Fuel II as a liquid propellant. In the event of a leak, avoid direct skin contact, ingestion, or inhalation of vapors. Vapors are toxic and may cause severe headache and nausea.");
    if (h.hypergolic) {
      add("Exercise extreme caution in handling this item. Keep well ventilated, away from sparks, fire hazards, and oxidizing materials. Vapors are toxic when inhaled. Liquid is corrosive.");
      add({ none: "Leak detection indicator not required", monitor: "Monitor leak indicator according to shipper provided instructions.", escort: "Technical escort required." }[h.hypergolic]);
    }
    if (n.grandfathered) add("Government-owned goods packaged before January 1, 1990.");
  }

  // 19.4 Class 2
  if (n.orientation) add(h.orientation === "horizontal" ? "Ship in horizontal position" : "Ship valve up in vertical position");
  if (n.extinguisher && trim(h.mountedOn)) add(`Fire extinguisher secured in holder of ${trim(h.mountedOn)}`);
  if (n.cryogenic) {
    if (trim(h.ventLocation)) add(`Vent valve: ${trim(h.ventLocation)}`);
    add(h.venting === "excepted" ? "Container is excepted from venting." : "Vent container to outside of aircraft. Aircrew members monitor vent valves during flight.");
  }

  // 19.6 Divisions 4.1 and 5.2
  if (n.sunlight) add("Protect from direct sunlight and all sources of heat and place in adequately ventilated area");
  if (n.temperature) add(`Control temperature: ${trim(h.controlTemp) || "__"} °C; Emergency temperature: ${trim(h.emergencyTemp) || "__"} °C`);
  if (n.reactive && trim(h.approval)) add(trim(h.approval));
  if (n.reactive && h.sample) add("SAMPLE");

  // 19.7 Class 7
  if (n.radioactive && h.research) add("Radioactive material is intended for use in, or incident to, research, medical diagnosis, or treatment");

  // 19.8 Class 9 and articles
  if (n.components && trim(h.components)) add(trim(h.components));
  if (n.article) {
    if (h.magnetized) add("Contains Magnetized Material");
    if (trim(h.drainedIaw)) add(`Drained IAW ${trim(h.drainedIaw)}`);
  }
  if (parseFloat(h.dryIceKg) > 0) add(`Dry Ice, Class 9, ${metricWithUs(h.dryIceKg, "kg")}`); // 19.8.4, as a refrigerant

  return out;
}

/**
 * The whole Additional Handling Information box: every line's statements, one per line,
 * prefixed with the UN number (or the item: "808 Generator: Diesel Fuel, Class 3, …").
 * Vehicles and equipment add their fuel, batteries and other accessorial hazards (19.8.1).
 */
export function autoHandlingText(lines, items, regKey) {
  const out = [];
  lines.forEach((line) => {
    const item = items[line.id];
    if (!item) return;
    const kind = articleKind(item);
    const label = line.article && trim(line.packageType) ? trim(line.packageType) : item.un || item.name;
    if (line.article && kind) handlingEntries(kind, { ...defaultArticle(item), ...line.details, description: line.packageType }).forEach((e) => out.push(`${label}: ${e}`));
    handlingStatements(line, item, regKey).forEach((s) => out.push(`${label}: ${s}`));
  });
  return [...new Set(out)].join("\n");
}
