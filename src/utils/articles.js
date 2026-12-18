// Articles that can go unpackaged: vehicles, engines, machinery (generators, pumps,
// compressors …), battery-powered equipment, and dangerous goods in machinery or apparatus.
//
// 49 CFR: § 173.220 (vehicles, engines, machinery, battery- and fuel cell-powered equipment)
//         and § 173.222 (dangerous goods in articles, machinery or apparatus), eCFR text.
// AFMAN 24-604: A13.4 vehicles, A13.6 battery-powered equipment and vehicles, A7.11
//         flammable liquid powered engines, machinery and SE, A6.27 flammable gas powered
//         engines and machinery, A13.20 UN3530, A13.13 dangerous goods in apparatus or
//         machinery. Paragraph numbers as in the 9 October 2020 edition; check the current one.
// Item names: data-file/assets.js (common military assets, with their usual power source).
// IATA: the IATA packing instructions for these entries (PI 950–952, 962) are licensed data,
//         so the 49 CFR aircraft rules are shown as the reference.

import { MSL_MARK, identMark } from "./milstd129";
import { POWER_NAMES, findAsset, usualEntry } from "../data-file/assets";

const KINDS = {
  UN3166: "vehicle",
  UN3171: "battery",
  UN3556: "battery",
  UN3557: "battery",
  UN3558: "battery",
  UN3528: "engineLiquid",
  UN3529: "engineGas",
  UN3530: "engineOther",
  UN3363: "machinery",
};

/**
 * The kind of article an entry is, or null:
 * vehicleLiquid, vehicleGas, battery, engineLiquid, engineGas, engineOther, machinery.
 */
export function articleKind(item) {
  const k = KINDS[item?.un];
  if (k !== "vehicle") return k || null;
  return /flammable gas/i.test(item.name) && !/flammable liquid/i.test(item.name) ? "vehicleGas" : "vehicleLiquid";
}

/** Example of what goes in "type of packing" for each kind: the item itself. */
export const ITEM_EXAMPLES = {
  vehicleLiquid: "e.g. 6-PAX Truck",
  vehicleGas: "e.g. Propane Forklift",
  battery: "e.g. MJ-1B Bomb Lift Truck",
  engineLiquid: "e.g. 808 Generator",
  engineGas: "e.g. Propane Generator",
  engineOther: "e.g. Diesel Engine",
  machinery: "e.g. Hydraulic Test Stand",
};

export const ARTICLE_LABELS = {
  vehicleLiquid: "Vehicle, flammable liquid powered",
  vehicleGas: "Vehicle, flammable gas powered",
  battery: "Battery-powered vehicle or equipment",
  engineLiquid: "Engine or machinery, flammable liquid powered (e.g. gasoline or diesel generator, pump, compressor)",
  engineGas: "Engine or machinery, flammable gas powered (e.g. propane generator)",
  engineOther: "Engine or machinery, internal combustion (fuel that is only a marine pollutant)",
  machinery: "Dangerous goods in machinery or apparatus",
};

const fuelKind = (kind) =>
  ["vehicleLiquid", "engineLiquid", "engineOther"].includes(kind) ? "liquid" : ["vehicleGas", "engineGas"].includes(kind) ? "gas" : null;

/** "liquid", "gas" or null: what fuel an article of this kind runs on. */
export const articleFuelKind = (kind) => fuelKind(kind);

/** The details of an article that build Additional Handling Information. */
export const ARTICLE_DETAIL_KEYS = ["description", "fuel", "fuelType", "fuelName", "fuelClass", "fuelAmount", "fuelUnit", "battery", "batteryCount", "extinguishers", "jerricans", "jerricanL"];

// what's in the fuel tank (pkg.fuel)
export const FUEL_OPTIONS = {
  liquid: {
    purged: "Drained and purged (no fuel or vapor left)",
    residual: "Drained: no more than 500 mL (17 oz) left in tank, engine and lines",
    quarter: "Up to ¼ tank",
    half: "Up to ½ tank",
    threeQuarter: "Up to ¾ tank",
    full: "More than ¾ tank",
  },
  gas: {
    purged: "Emptied: tank, lines and regulator free of gas",
    cylinder: "Fuel tank is a DOT specification cylinder, valve closed",
    fuel: "Gas in the fuel tank",
  },
};
// ---------- batteries ----------
// psn / cls: how it's described as an accessorial hazard (AFMAN Key 19.8.1.2);
// nonHazardous: "Non-hazardous battery installed" instead (Key 19.8.1.7; A67, § 173.159a).
export const BATTERY_TYPES = {
  none: { label: "No battery" },
  wet: {
    label: "Lead-acid with removable caps (wet, spillable)",
    psn: "Batteries, Wet, Filled with Acid",
    cls: "8",
    where: "Most trucks, tractors, forklifts, older generators and AGE.",
    lookFor: ["Removable vent caps or fill holes on top (you can see or add liquid)", "“Flooded”, “Lead acid”, “Danger: sulfuric acid”, “Poison — causes severe burns” on the label", "No “non-spillable”, “AGM”, “gel” or “sealed” marking"],
  },
  nonSpillable: {
    label: "Sealed lead-acid: AGM, gel, “Non-spillable”",
    psn: "Batteries, Wet, Non-spillable",
    cls: "8",
    nonHazardous: true,
    where: "Newer vehicles, UTVs, golf carts, motorcycles, UPS units, many military vehicles (e.g. 6TL / Hawker AGM).",
    lookFor: ["Marked “NON-SPILLABLE” or “Non-spillable battery”", "“AGM”, “Gel”, “VRLA”, “SLA” or “Sealed lead acid”", "Smooth sealed top, no caps you can remove"],
  },
  wetAlkali: {
    label: "Nickel-cadmium (NiCd), wet — alkaline",
    psn: "Batteries, Wet, Filled with Alkali",
    cls: "8",
    where: "Aircraft and some ground equipment starting batteries.",
    lookFor: ["“Ni-Cd”, “Nickel-cadmium” or “Alkaline” on the label", "Electrolyte “potassium hydroxide (KOH)”", "Steel case of individual cells with filler caps"],
  },
  lithiumIon: {
    label: "Lithium-ion (rechargeable: Li-ion, LiFePO4)",
    psn: "Lithium Ion Batteries",
    cls: "9",
    where: "Drones, EOD robots, electric carts and vehicles, e-bikes, power tools, newer forklifts.",
    lookFor: ["“Li-ion”, “Lithium ion”, “LiFePO4” or “Li-polymer” on the label", "A watt-hour (Wh) rating printed, e.g. “98 Wh”", "Rechargeable, often with a built-in charge indicator"],
  },
  lithiumMetal: {
    label: "Lithium metal (non-rechargeable, e.g. BA-5590)",
    psn: "Lithium Metal Batteries",
    cls: "9",
    where: "Military radios and electronics (BA-5590, BA-5390), some sensors, memory backup batteries.",
    lookFor: ["“Lithium” with “Do not recharge”", "Chemistry like Li-SO₂, Li-MnO₂ or Li-SOCl₂", "Lithium content in grams printed instead of watt-hours"],
  },
  dry: {
    label: "Dry cell / NiMH (AA, C, D, etc.)",
    nonHazardous: true,
    where: "Flashlights, remotes, small electronics.",
    lookFor: ["Standard cell sizes (AA, AAA, C, D, 9 V)", "“Alkaline”, “NiMH” or “Nickel-metal hydride”, no liquid to add"],
  },
  unknown: { label: "Not sure" },
};

// ---------- fuel ----------
// psn / cls as in the 49 CFR § 172.101 table (AFMAN uses the same names), e.g.
// "Fuel, Aviation, Turbine Engine, Class 3, 38 L" (AFMAN Key 19.8.1.1).
export const FUEL_GROUPS = ["Ground fuels", "Aviation fuels", "Alcohol fuels", "Gaseous fuels", "Other"];
export const FUEL_TYPES = {
  // ground fuels
  diesel: { group: "Ground fuels", label: "Diesel (DF-2, ULSD)", psn: "Diesel Fuel", cls: "3" },
  dieselArctic: { group: "Ground fuels", label: "Diesel, arctic / winter (DF-1, DFA)", psn: "Diesel Fuel", cls: "3" },
  biodiesel: { group: "Ground fuels", label: "Biodiesel blend (B5–B20)", psn: "Diesel Fuel", cls: "3" },
  marineDiesel: { group: "Ground fuels", label: "Marine diesel (F-76)", psn: "Diesel Fuel", cls: "3" },
  gasoline: { group: "Ground fuels", label: "Gasoline (MOGAS, E10)", psn: "Gasoline", cls: "3" },
  mixGas: { group: "Ground fuels", label: "Two-stroke gas/oil mix", psn: "Gasoline", cls: "3" },
  e85: { group: "Ground fuels", label: "E85 / ethanol-gasoline over 10% ethanol", psn: "Ethanol and Gasoline Mixture", cls: "3" },
  kerosene: { group: "Ground fuels", label: "Kerosene (K-1)", psn: "Kerosene", cls: "3" },
  fuelOil: { group: "Ground fuels", label: "Fuel oil / heating oil, light", psn: "Heating Oil, Light", cls: "3" },
  gasOil: { group: "Ground fuels", label: "Gas oil", psn: "Gas Oil", cls: "3" },
  // aviation
  jp8: { group: "Aviation fuels", label: "JP-8 (F-34)", psn: "Fuel, Aviation, Turbine Engine", cls: "3" },
  jp5: { group: "Aviation fuels", label: "JP-5 (F-44)", psn: "Fuel, Aviation, Turbine Engine", cls: "3" },
  jetA: { group: "Aviation fuels", label: "Jet A / Jet A-1 (F-24, F-35)", psn: "Fuel, Aviation, Turbine Engine", cls: "3" },
  jp4: { group: "Aviation fuels", label: "JP-4 / Jet B (F-40)", psn: "Fuel, Aviation, Turbine Engine", cls: "3" },
  avgas: { group: "Aviation fuels", label: "AVGAS 100LL (aviation gasoline)", psn: "Gasoline", cls: "3" },
  // alcohols
  methanol: { group: "Alcohol fuels", label: "Methanol (fuel cells, racing)", psn: "Methanol", cls: "3 (6.1)" },
  ethanol: { group: "Alcohol fuels", label: "Ethanol (E100)", psn: "Ethanol", cls: "3" },
  // gases
  propane: { group: "Gaseous fuels", label: "Propane", psn: "Propane", cls: "2.1", gas: true },
  lpg: { group: "Gaseous fuels", label: "LPG (propane/butane mix)", psn: "Liquefied Petroleum Gas", cls: "2.1", gas: true },
  butane: { group: "Gaseous fuels", label: "Butane", psn: "Butane", cls: "2.1", gas: true },
  cng: { group: "Gaseous fuels", label: "CNG (compressed natural gas)", psn: "Natural Gas, Compressed", cls: "2.1", gas: true },
  lng: { group: "Gaseous fuels", label: "LNG (liquefied natural gas)", psn: "Natural Gas, Refrigerated Liquid", cls: "2.1", gas: true },
  hydrogen: { group: "Gaseous fuels", label: "Hydrogen (fuel cell)", psn: "Hydrogen, Compressed", cls: "2.1", gas: true },
  // anything else
  other: { group: "Other", label: "Other — enter the name and class", other: true },
};

const POWER_FUEL = { D: "diesel", G: "gasoline", J: "jp8", P: "propane" };
/** Fuel to assume for a picked asset or an entry. */
export const fuelFor = (asset, kind, current) =>
  (asset && POWER_FUEL[asset.power.replace(/[BL]/g, "")[0]]) || current || (fuelKind(kind) === "gas" ? "propane" : "diesel");
export const fuelOptions = (item) => FUEL_OPTIONS[fuelKind(articleKind(item))] || null;

export const defaultArticle = (item) => {
  const kind = articleKind(item);
  return {
    description: "",
    fuel: fuelKind(kind) ? "residual" : "",
    fuelType: fuelKind(kind) ? fuelFor(null, kind) : "",
    fuelAmount: "",
    fuelUnit: fuelKind(kind) === "gas" ? "kg" : "L",
    batteryCount: "1",
    extinguishers: "",
    jerricans: "",
    jerricanL: "",
    battery: kind === "battery" ? (["UN3556", "UN3557"].includes(item.un) ? (item.un === "UN3557" ? "lithiumMetal" : "lithiumIon") : "wet") : "none",
    diesel: false,
    notUpright: false,
  };
};

/** Which assets to suggest first for an entry: vehicles or machinery. */
export const assetType = (kind) => (kind?.startsWith("vehicle") || kind === "battery" ? "vehicle" : "machinery");

/** Battery to assume when a listed asset is picked (keeps what's set unless the asset says otherwise). */
export const batteryFor = (asset, current = "none") =>
  asset.power === "L" ? "lithiumIon" : asset.power === "B" ? "wet" : current;

// ---------- Additional Handling Information ----------
const fmt1 = (n) => (Math.round(n * 10) / 10).toLocaleString("en-US");
const TO_METRIC = { gal: 3.785411784, lb: 0.45359237, floz: 29.5735295625 };
/** "38 L (10 gal)", "300 mL (10.1 fl oz)": metric first, U.S. units in parentheses (AFMAN Key 19.1.1). */
export const metricWithUs = (amount, unit) => {
  const n = parseFloat(amount);
  if (!(n >= 0)) return "";
  if (unit === "mL") return `${fmt1(n)} mL (${fmt1(n / TO_METRIC.floz)} fl oz)`;
  if (unit === "gal") return `${fmt1(n * TO_METRIC.gal)} L (${fmt1(n)} gal)`;
  if (unit === "lb") return `${fmt1(n * TO_METRIC.lb)} kg (${fmt1(n)} lb)`;
  if (unit === "kg") return `${fmt1(n)} kg (${fmt1(n / TO_METRIC.lb)} lb)`;
  return `${fmt1(n)} L (${fmt1(n / TO_METRIC.gal)} gal)`;
};
const count = (v) => {
  const n = parseInt(v, 10);
  return n > 0 ? n : 0;
};

/**
 * The accessorial hazards of a vehicle, engine or piece of equipment, for Additional
 * Handling Information, in the form AFMAN 24-604 Key 19.8.1 asks for:
 *   "Diesel Fuel, Class 3, 38 L (10 gal); 2 ea. Batteries, Wet, Filled with Acid, Class 8"
 * d: { description, fuel, fuelType, fuelAmount, fuelUnit, battery, batteryCount, extinguishers, jerricans, jerricanL }
 */
export function handlingEntries(kind, d = {}) {
  const out = [];
  const fk = fuelKind(kind);
  const fuel = FUEL_TYPES[d.fuelType];
  const battery = BATTERY_TYPES[d.battery || "none"];
  // the fuel: drained and purged, drained to 500 mL or less, or how much is in it (Key 19.8.1.1, 19.8.1.6)
  if (fk && d.fuel === "purged") out.push("Drained and Purged");
  else if (fk && fuel) {
    const q = fk !== "gas" && d.fuel === "residual" ? "Drained to less than 500 mL" : metricWithUs(d.fuelAmount, d.fuelUnit || (fk === "gas" ? "kg" : "L"));
    // "other": the user's name and class; no class = a non-hazardous fuel (Key 19.8.1.5)
    const name = fuel.other ? (d.fuelName || "").trim() || "Fuel" : fuel.psn;
    const cls = fuel.other ? (d.fuelClass || "").trim() : fuel.cls;
    out.push(`${name}${cls ? `, Class ${cls}` : ""}${q ? `, ${q}` : ""}`);
  }
  if (battery?.psn && !battery.nonHazardous) out.push(`${count(d.batteryCount) || 1} ea. ${battery.psn}, Class ${battery.cls}`);
  else if (battery?.nonHazardous) out.push("Non-hazardous battery installed");
  if (count(d.extinguishers)) out.push(`${count(d.extinguishers)} ea. Fire Extinguishers, Class 2.2`);
  if (count(d.jerricans)) {
    const jf = fuel && !fuel.gas && !fuel.other ? fuel : FUEL_TYPES.diesel;
    out.push(`${jf.psn}, Class ${jf.cls}, ${count(d.jerricans)} Jerrican${count(d.jerricans) > 1 ? "s" : ""} X ${parseFloat(d.jerricanL) || "__"} L`);
  }
  return out;
}

/** One line per article: "808 Generator: Diesel Fuel, Class 3, 1.9 L (0.5 gal); Non-hazardous battery installed" */
export const handlingLine = (kind, d) => {
  const entries = handlingEntries(kind, d);
  return entries.length ? `${d.description ? `${d.description}: ` : ""}${entries.join("; ")}` : "";
};

const LEVEL = { purged: 0, residual: 1, quarter: 2, half: 3, threeQuarter: 4, full: 5 };

/**
 * The rules for an article as prepared: { steps, warnings, notes, nonRegulated }.
 * steps: [{ text, cite }] what to do; warnings: problems with what was entered.
 */
export function articleRules(item, pkg, { regKey, mode, chapter3 = false }) {
  const kind = articleKind(item);
  const air = regKey !== "cfr" || mode === "airPax" || mode === "airCao";
  const fk = fuelKind(kind);
  const fuel = pkg.fuel || (fk ? "residual" : "");
  const battery = pkg.battery || "none";
  const lithium = battery === "lithiumIon" || battery === "lithiumMetal";
  const onPallet = pkg.container === "pallet";
  const inCrate = pkg.container === "crate";
  const steps = [];
  const warnings = [];
  const notes = [];
  const step = (text, cite) => steps.push({ text, cite });

  if (battery === "unknown")
    warnings.push("Identify the battery before you certify: open “How do I tell which battery it has?” below, check the battery label, or the item's technical manual.");
  // drained to 500 mL or less needs no amount: Key 19 says "Drained to less than 500 mL"
  if (fk && fuel !== "purged" && !(fk !== "gas" && fuel === "residual") && !(parseFloat(pkg.fuelAmount) >= 0))
    warnings.push(
      regKey === "afman"
        ? "Enter the amount of fuel in the tanks and system: it goes in Additional Handling Information (Key 19.8.1.1). For a drained item, enter your estimate of what's left."
        : "Enter the amount of fuel in the tanks and system: it goes in Additional Handling Information on the declaration."
    );

  // drained and purged, no battery, nothing else: not regulated
  const nonRegulated = fk && fuel === "purged" && (battery === "none" || battery === "dry") && kind !== "machinery";

  if (regKey === "afman")
    afmanRules({ kind, fk, fuel, battery, lithium, onPallet, step, warnings, notes, chapter3, wheeled: Boolean(pkg.wheeled), onRamp: Boolean(pkg.onRamp), description: pkg.description || "" });
  else cfrRules({ kind, fk, fuel, battery, lithium, air, mode, step, warnings, notes, item, regKey, diesel: pkg.diesel });

  if (!(pkg.description || "").trim())
    warnings.push(`Enter what the item is (${ITEM_EXAMPLES[kind]}): it goes in the type of packing on the declaration, e.g. “1 × 808 Generator × 1,200 kg”.`);

  // a listed asset whose usual power doesn't fit this entry
  const asset = findAsset(pkg.description);
  if (asset && kind !== "machinery") {
    const usual = usualEntry(asset);
    const fits = usual.kind === kind || (kind === "engineOther" && usual.kind === "engineLiquid");
    if (!fits)
      notes.unshift(
        `${asset.name} is usually ${asset.power.split("").map((c) => POWER_NAMES[c]).join(" / ")} powered, which normally ships as ${usual.text}. Check you picked the right entry.`
      );
  }

  if (pkg.notUpright && !inCrate)
    warnings.push(
      regKey === "afman"
        ? "It may be handled other than upright: secure it in a strong, rigid outer packaging, oriented to prevent leakage and restrained so it can't shift (A6.27.3 / A7.11.2.6). Choose the crate option."
        : "It may be handled other than upright: secure it in a strong, rigid outer packaging, restrained so it can't shift or change orientation (§ 173.220(c)–(e)). Choose the crate option."
    );

  if (nonRegulated)
    notes.unshift(
      regKey === "afman"
        ? "Drained and purged per the technical manual, with no battery or other hazardous material: nonhazardous for transportation (A7.11.2.5, A13.20.2.5, A6.27.2). Comply with A3.1.16.4."
        : "Drained, cleaned of residue and purged of vapors, with no battery or other hazardous material: not subject to the HMR (§ 173.220(a)(1)–(4))."
    );
  return { kind, steps, warnings, notes, nonRegulated };
}

function cfrRules({ kind, fk, fuel, battery, lithium, air, mode, step, warnings, notes, item, regKey, diesel }) {
  const ref = regKey === "iata" ? " (49 CFR reference; verify against the IATA packing instruction, PI 950–952 or 962)" : "";
  const c = (s) => `§ 173.220${s}${ref}`;

  if (kind === "machinery") {
    machineryRules({ air, step, regKey, ref });
    return;
  }

  // ---------- fuel ----------
  if (fk === "liquid") {
    step(
      "Drain the fuel tank and close it securely. Up to 500 mL (17 oz) of residual fuel may stay in the tank, engine components or fuel lines if they're securely closed against leakage.",
      c("(b)(1)(i)")
    );
    if (kind === "vehicleLiquid")
      step("Self-propelled vehicles with diesel fuel don't have to be drained, if the tank has enough ullage for expansion without leakage and the caps are securely closed.", c("(b)(1)(i)"));
    if (LEVEL[fuel] > LEVEL.residual) {
      const dieselOk = kind === "vehicleLiquid" && diesel;
      if (dieselOk) notes.push("Diesel vehicle: excepted from draining — leave ullage and close the caps securely.");
      else if (mode === "vessel") notes.push("By vessel, more fuel may stay only under § 176.905 (vehicles) or § 176.906 (engines and machinery) (§ 173.220(b)(4)(ii)).");
      else if (!air) notes.push("By highway or rail, more than 500 mL may stay in the tank if the fuel tanks are securely closed (§ 173.220(b)(4)(i)).");
      else
        warnings.push(
          `By aircraft, more than 500 mL of fuel may stay only on aircraft designed or modified for vehicle ferry operations, with the registering country's authorization, the vehicle upright, tanks filled so they can't spill, and the compartment ventilated (§ 173.220(b)(4)(iii)). Otherwise drain it${ref}.`
        );
    }
    if (kind === "engineOther")
      notes.push("UN3530 is for engines and machinery whose fuel is only a marine pollutant (no other hazard class). By vessel, § 176.906 applies.");
  }
  if (fk === "gas") {
    step("By highway, rail or vessel: close the fuel tanks and fuel system securely.", c("(b)(2)(i)"));
    step(
      "By aircraft: empty the flammable gas completely from the tanks or cylinders, lines and regulators; leave the shut-off valves open and the lines disconnected at the regulators when you deliver it, then close the valves and reconnect before loading. Alternatively, with electrically operated cylinder valves: valves closed and their power disconnected, run until it stops for lack of fuel, no part of the system above 5% of its maximum working pressure or 290 psig, and no residual liquefied gas.",
      c("(b)(2)(ii)")
    );
    if (air && fuel !== "purged") warnings.push(`By aircraft the flammable gas must be completely emptied (or the electrically operated valve alternative met)${ref}.`);
    if (air && mode === "airPax" && item.raw?.qtyPassenger === "Forbidden")
      warnings.push(`Forbidden on passenger aircraft (§ 172.101 column 9A): ship on cargo aircraft only${ref}.`);
  }
  if (kind === "engineLiquid" || kind === "engineGas" || kind === "engineOther")
    step(
      "An engine not installed in a vehicle or equipment, by aircraft or vessel: drain the fuel, coolant and hydraulic systems as far as practicable, and seal disconnected fluid pipes with leak-proof, positively retained caps.",
      c("(g)")
    );
  if (air && kind?.startsWith("vehicle"))
    step("By aircraft, disable theft-protection devices, installed radio communication equipment and navigation systems.", c("(g)"));

  // ---------- batteries ----------
  if (!["none", "dry"].includes(battery) || kind === "battery") {
    step(
      "Batteries securely installed, wet batteries fastened upright, protected against short circuits, damage to the terminals, dangerous heat and leakage — or removed and packaged separately under § 173.159.",
      c("(c)")
    );
    if (battery === "nonSpillable")
      notes.push(
        "Non-spillable battery: excepted from the other requirements when it's marked “NON-SPILLABLE”, has no free-flowing liquid at 55 °C, is securely fastened in its holder and protected against short circuits — and by aircraft, the equipment is prepared so it can't be activated unintentionally (§ 173.159a(c)–(d))."
      );
    if (kind === "battery" && !air)
      notes.push("Battery-powered vehicles and equipment (including wheelchairs and mobility aids) by rail, highway or vessel are subject only to § 173.21 (§ 173.220(c)).");
  }
  if (lithium) {
    step(
      "Lithium batteries fastened in the battery holder and protected from damage and short circuits (e.g. non-conductive caps covering the terminals), and of a type that passed the UN Manual of Tests and Criteria (UN 38.3) — except prototype or low-production batteries by highway, rail or vessel. A battery removed and packed in the same outer packaging makes it “UN3481/UN3091 … packed with equipment” under § 173.185.",
      c("(d)")
    );
    if (battery === "lithiumMetal" && air && mode !== "airCao")
      warnings.push(`Vehicles, engines and machinery powered by installed lithium metal batteries are forbidden on passenger aircraft (except special provision A101)${ref}. Ship on cargo aircraft only.`);
  }
  step("Fuel cells secured and protected against damage.", c("(e)"));
  step(
    "Hazardous materials that are integral parts needed to operate it or for safety (fire extinguishers, compressed gas accumulators, air bags and other safety devices) stay securely installed and aren't otherwise regulated. Any other hazardous materials (spare fuel, loose batteries) are packaged and shipped under their own entries.",
    c("(f)")
  );

  // ---------- what else applies ----------
  if (!air)
    notes.push(
      mode === "vessel"
        ? "By vessel: see § 176.905 (vehicles) or § 176.906 (engines and machinery) for the exceptions."
        : "By highway or rail, shipments under § 173.220 aren't subject to any other HMR requirements: no shipping paper, marking, labels or placards (§ 173.220(h)(1))."
    );
  else
    notes.push(
      `By aircraft, no marking, labels, placards or emergency response telephone number are required (§ 173.220(h)(2)), but shipping papers, emergency response information, notification of the pilot in command, the general packaging requirements and § 173.27 apply${ref}.`
    );
}

function machineryRules({ air, step, regKey, ref }) {
  const c = (s) => `§ 173.222${s}${ref}`;
  step(
    "Strong outer packaging, unless the construction of the machinery or apparatus protects the receptacles holding the hazardous materials. Specification (UN) packaging isn't required.",
    c("")
  );
  step("If it contains more than one hazardous material, they must not be able to react dangerously together.", c("(a)"));
  step(
    "Receptacles unlikely to be damaged, and no leakage from the machinery possible if they are (a leakproof liner may be used); receptacles secured and cushioned with material that won't react with the contents.",
    c("(b)")
  );
  step(
    air
      ? "By aircraft, per item: no more than 1 kg of solids, 0.5 L of liquids, 0.5 kg of Division 2.2 gas (no subsidiary hazard; no refrigerated liquefied gas)."
      : "Other than by aircraft, per item: no more than the limited quantity amount from the § 172.101 column (8A) section for each solid or liquid, and 0.5 kg of Division 2.2 gas.",
    c("(c)")
  );
  if (regKey === "cfr" && !air) step("On the shipping paper, the quantity is the aggregate or estimated net mass of all the hazardous materials.", c("(d)"));
}

function afmanRules({ kind, fk, fuel, battery, lithium, onPallet, step, warnings, notes, chapter3, wheeled, onRamp, description }) {
  if (kind === "machinery") {
    step(
      "Only for apparatus or machinery with hazardous material as an integral component (or parts normally part of an end item, e.g. fuel tanks or bladders shipped separately). Not for items that have their own entry in Table A4.1.",
      "AFMAN 24-604, A13.13"
    );
    step(
      "Other than fuel system components, it may contain only hazardous materials permitted as limited quantities (A19.3), authorized magnetized material, or Division 2.2 gas without subsidiary hazard (no refrigerated liquefied gas), and nothing that can react dangerously together.",
      "A13.13.1–A13.13.2"
    );
    step("Per package: no more than 1 kg (2.2 lb) of solids, 500 mL (17 oz) of liquids, 0.5 kg (1.1 lb) of Division 2.2 gas (in cylinders authorized by Attachment 6).", "A13.13.3, A13.13.6");
    step(
      "Secure or cushion the receptacles to prevent breakage, leakage and movement. No leakage from the apparatus must be possible if a receptacle is damaged; a leak-proof liner is required for articles drained of liquid but not purged. Seal or cap all openings and lines per the technical directives.",
      "A13.13.4–A13.13.5"
    );
    step("Strong outer packaging, unless the construction protects the receptacles. UN specification packaging isn't required.", "A13.13.7");
    return;
  }

  step("Prepare it according to the vehicle or equipment service / technical manual.", kind === "vehicleLiquid" || kind === "vehicleGas" ? "AFMAN 24-604, A13.4.1" : kind === "battery" ? "A13.6.1" : kind === "engineGas" ? "A6.27.1" : kind === "engineOther" ? "A13.20.1" : "A7.11.1");

  if (kind === "vehicleLiquid") {
    if (chapter3) {
      step(
        `Chapter 3: each liquid fuel tank no more than ${onRamp ? "one-half full (on the cargo ramp or an aircraft with a steep angle of ascent such as KC-10, KC-135, KC-46)" : "three-fourths full (one-half when on the cargo ramp or on an aircraft with a steep angle of ascent, e.g. KC-10, KC-135, KC-46)"}. Ship only the fuel the mission needs (A3.3.3.4). M998-series HMMWVs may face aft on the ramp with the tank opening low: JP-8 or diesel, no more than one-half tank.`,
        "AFMAN 24-604, A13.4.2.5"
      );
      step(
        "Still drain (and purge if required) when the technical manual requires it or the unit may leak or spill (A3.3.3.6); palletized or on a trailer: drain. Boats and watercraft on trailers or pallets: integral tanks up to three-fourths full. Helicopters and aircraft: no more than 150 gallons or three-fourths full per tank, whichever is less (one-half on the ramp).",
        "A13.4.2.1–A13.4.2.2, A13.4.2.4, A13.4.2.6–A13.4.2.7"
      );
    } else {
      step(
        "Each liquid fuel tank no more than one-half full (determine operational needs per A3.3.3.4). Drain (and purge if required) instead when the technical manual requires it, when the unit may leak or spill (A3.3.3.6), when it's on the cargo ramp and the tank opening can't be on the high side, when palletized or on a trailer, and in a freight container.",
        "A13.4.2–A13.4.2.4, A13.4.2.10"
      );
    }
    const limit = chapter3 ? (onRamp ? LEVEL.half : LEVEL.threeQuarter) : LEVEL.half;
    if (LEVEL[fuel] > limit)
      warnings.push(
        chapter3
          ? onRamp
            ? "Chapter 3, on the cargo ramp or a steep-ascent aircraft: no more than one-half full per tank (A13.4.2.5.2)."
            : "Chapter 3: no more than three-fourths full per tank (A13.4.2.5.1)."
          : "More than one-half tank isn't allowed (A13.4.2). Only an approved Chapter 3 mission allows up to three-fourths: tick “Chapter 3 mission” if yours is."
      );
    if (onPallet && LEVEL[fuel] > LEVEL.residual) warnings.push("Palletized or on a trailer: drain the fuel tanks (A13.4.2.4), unless palletized only for the aircraft's subfloor requirements.");
  }
  if (kind === "vehicleGas") {
    step(
      "Empty the gaseous fuel completely from any non-DOT specification fuel tank, the lines and the regulator, and close the tanks securely (purging not required). A DOT specification cylinder used as the fuel tank needn't be drained: close and secure its shut-off valve, empty the lines and regulator, and meet Attachment 6 for the gas and cylinder.",
      "A13.4.2.12–A13.4.2.13"
    );
    if (fuel === "fuel") warnings.push("Gas in a non-DOT fuel tank: empty it completely, unless the tank is a DOT specification cylinder with the valve closed (A13.4.2.12–A13.4.2.13).");
  }
  if (kind === "engineLiquid" || kind === "engineOther") {
    const p = kind === "engineOther" ? "A13.20.2" : "A7.11.2";
    step(
      `Drain the fuel completely: up to 500 mL (17 oz) may stay in the engine components and fuel lines if all lines and fuel tanks are securely closed. Drain and purge when the technical manual requires it.${kind === "engineLiquid" ? " Check the vent caps on diesel generators with vertical, mast-type fuel vents are serviceable, installed and secure." : ""}`,
      p
    );
    const hobart = kind === "engineLiquid" && /hobart/i.test(description);
    step(
      "Large fuel systems that can't be drained to 500 mL: no free-standing liquid left in the tank, lines or system. Single-axle equipment loaded with the tongue on the floor: drain completely. Damaged or inoperable engines: drain as far as possible and plug, cap and cover every opening.",
      `${p}.1, ${p}.3–${p}.4`
    );
    if (chapter3)
      step(
        wheeled
          ? `Chapter 3: wheeled engine-powered SE may have up to one-half tank${hobart ? " — the Hobart-86 (all models) no more than one-quarter tank, loaded with the filler neck facing forward" : " (Hobart-86: one-quarter, filler neck forward)"}. Ship only the minimum fuel the mission needs, tanks securely closed.`
          : "Chapter 3 relief is for wheeled SE only: non-wheeled engine-powered SE still drains to no more than 500 mL (17 oz).",
        `${p}.2`
      );
    if (kind === "engineLiquid")
      step("Engines and generators integrally mounted on a vehicle, trailer, container or transporter and needed to operate during onload/offload may be no more than one-half full.", "A7.11.2.11");
    const engineLimit = chapter3 && wheeled ? (hobart ? LEVEL.quarter : LEVEL.half) : LEVEL.residual;
    if (LEVEL[fuel] > engineLimit)
      warnings.push(
        chapter3 && wheeled
          ? hobart
            ? `Hobart-86 under Chapter 3: no more than one-quarter tank (${p}.2).`
            : `Chapter 3 wheeled SE: no more than one-half tank (${p}.2).`
          : chapter3
            ? `Non-wheeled SE: drain to 500 mL even under Chapter 3 (${p}.2), unless it's a generator integrally mounted and needed for onload/offload (one-half tank, A7.11.2.11). Tick “Wheeled” if it's on wheels.`
            : `More than 500 mL of fuel: drain it, unless it's a generator integrally mounted and needed for onload/offload (no more than one-half tank). Wheeled SE may keep one-half tank only on an approved Chapter 3 mission (${p}).`
      );
    if (LEVEL[fuel] > LEVEL.half) warnings.push("More than one-half tank isn't allowed for engines and machinery.");
  }
  if (kind === "engineGas") {
    step(
      "Liquefied petroleum gas or compressed gas: empty the gas completely from any non-DOT specification tank, the lines and the regulator, and close the tanks securely (purging not required).",
      "A6.27.4"
    );
    if (fuel === "fuel") warnings.push("Empty the gaseous fuel from the tank, lines and regulator (A6.27.4).");
  }
  if (fk === "liquid" || fk === "gas")
    step(
      "In a freight container: drain the fuel tanks, and purge if the technical directive requires or the fuel's flash point is below 38 °C (100 °F). Without specific procedures: drain all fuel, run the engine until it stalls, leave the tanks and lines open for 24 hours, and use only non-spillable or non-regulated batteries.",
      kind === "vehicleLiquid" ? "A13.4.2.10" : kind === "engineOther" ? "A13.20.2.7" : "A7.11.2.8"
    );

  if (kind?.startsWith("vehicle"))
    step(
      `Installed accessorial hazards (fire extinguishers, jerricans …) in approved holders designed for the vehicle; don't store other hazardous materials in the vehicle's racks or containers. Engines and generators that are part of an M-Series vehicle: drain to no more than 17 oz${chapter3 ? " (Chapter 3: up to one-half tank)" : ""}; mounted only for convenience: always drain as far as possible. Use UN specification packaging (e.g. jerricans) for spare fuel.`,
      "A13.4.3–A13.4.3.4"
    );

  if (!["none", "dry"].includes(battery) || kind === "battery") {
    step(
      "Batteries upright in their designed holders (non-spillable batteries meeting special provision A67 may sit as the holder allows), terminals protected against short circuit (battery boxes, covers, tape); disconnected cables secured away from the terminals. Remove the battery and ship it per A12.4 if the item may be handled other than upright.",
      kind === "battery" ? "A13.6.2" : "A13.4.3.2"
    );
    if (battery === "nonSpillable")
      notes.push(
        "Non-spillable battery: considered a dry battery and not subject to the other requirements (special provision A67) when no electrolyte will flow from a cracked case at 55 °C and it's securely fastened in its holder, protected against short circuits. Enter “Non-hazardous battery installed” in Additional Handling Information (Key 19.8.1.7)."
      );
    if (battery === "wet" || battery === "nonSpillable")
      notes.push("In a freight container, remove acid or alkali batteries and package them per A12.4; non-spillable gel batteries may stay in the holder, upright, cables disconnected and taped (A13.4.3.3).");
  }
  if (lithium)
    step(
      "Lithium batteries securely fastened in the battery holder and protected from damage and short circuits (non-conductive caps over the terminals); prototype or low-production batteries must be a type that passed the UN Manual of Tests and Criteria, or DOT-approved.",
      kind === "battery" ? "A13.6.6" : "A13.4.3.7"
    );
  notes.push("Check the marking and labeling of the unpackaged item and the declaration entries against AFMAN 24-604 Attachments 14 and 15.");
}

// ---------- marking and labeling of vehicles, engines, equipment and machinery ----------

/**
 * The marks and labels a vehicle, engine, piece of equipment or machinery needs as prepared:
 * { marks: [{ key, text, detail, cite }], labels: [{ key, code, text, cite }], notes: [], enclosed }.
 *
 * AFMAN 24-604: none unless packaged, crated or otherwise enclosed so it can't be readily
 * identified (engines A14.3.15 / A15.1.7; vehicles A15.4.8.1; equipment and articles
 * A3.1.16.4.3). Dangerous goods in machinery or apparatus are always marked (A14.4.8.3).
 * 49 CFR: vehicles, engines and battery-powered equipment are excepted from marking,
 * labeling and placarding (§ 173.220(h)); dangerous goods in machinery (§ 173.222) are not.
 */
// Why an article needs no marks or labels, quoted from the rule that says so.
const EXEMPT = {
  engineMarks: { text: "Engines and machinery UN3528, UN3529, and UN3530 do not require markings unless packaged, crated, or otherwise enclosed to prevent ready identification.", cite: "AFMAN 24-604, A14.3.15" },
  engineLabels: { text: "Engines and machinery UN3528, UN3529, and UN3530 do not require labeling unless packaged, crated, or otherwise enclosed to prevent ready identification.", cite: "AFMAN 24-604, A15.1.7" },
  vehicleLabels: { text: "Vehicles do not require a label unless packaged, crated, or otherwise enclosed to prevent ready identification.", cite: "AFMAN 24-604, A15.4.8.1" },
  equipmentLabels: { text: "A label is not required for equipment or articles unless packaged, crated, or otherwise enclosed to prevent ready identification.", cite: "AFMAN 24-604, A3.1.16.4.3" },
  cfrGround: { text: "Shipments made under § 173.220 are not subject to any other requirements of this subchapter for transportation by motor vehicle or rail car.", cite: "49 CFR 173.220(h)(1)" },
  cfrAir: { text: "Shipments made under § 173.220 are not subject to subparts D, E, and F (marking, labeling and placarding) of part 172 for transportation by aircraft.", cite: "49 CFR 173.220(h)(2)" },
};

/**
 * The DoD identification and address marking (MIL-STD-129R) for a vehicle, piece of equipment
 * or machinery: on the crate when it's enclosed (5.3.2.1), otherwise on a marking board or labels
 * on the item (5.3.2.6 equipment, 5.3.2.9 vehicles).
 */
function dodArticleMarks(kind, enclosed) {
  if (enclosed) return [MSL_MARK, identMark("crate", "MIL-STD-129R, 5.1.2, 5.3.2.1")];
  if (kind?.startsWith("vehicle") || kind === "battery")
    return [
      {
        ...MSL_MARK,
        detail:
          "Address marking (MSL) and the identification label on a marking board secured on the front of the vehicle, or labels taped to its surface (ASTM D5486 type I class 2 tape) at the rear or on the right side near the rear, 4 to 6 ft high where possible. Within CONUS, driveaway, truckaway, railaway and towaway shipments need no address marking; unit moves follow DTR 4500.9-R.",
        cite: "MIL-STD-129R, 5.2.2, 5.3.2.9",
      },
      {
        ...identMark("marking board or label", "MIL-STD-129R, 5.1.2, 5.3.2.9"),
        detail: "Identification label (NSN, nomenclature, quantity, WT …) with the MSL; not required on unpacked vehicles shipped within CONUS.",
      },
    ];
  return [
    {
      ...MSL_MARK,
      detail: "Address marking (MSL) on the marking board, or a label taped to the equipment's surface with ASTM D5486 type I class 2 tape extending past its edges.",
      cite: "MIL-STD-129R, 5.2.2, 5.3.2.6",
    },
    identMark("marking board/panel at the most suitable location, or a label on the equipment's surface", "MIL-STD-129R, 5.1.2, 5.3.2.6"),
  ];
}

export function articleMarking(item, pkg = {}, { regKey = "afman", container, name, mode } = {}) {
  const kind = articleKind(item);
  const afman = regKey === "afman";
  const enclosed = (container?.shape || "") === "box" || pkg.container === "crate";
  const marks = [];
  const labels = [];
  const notes = [];
  const cls = item.hazardClass;
  const psn = { key: "psn", text: `${item.un} ${name || item.name}`, detail: "Proper shipping name and UN number." };
  const label = (cite) => ({ key: `hazard-${cls}`, code: cls, primary: true, text: `Primary hazard label: ${cls}`, cite });
  const engine = ["engineLiquid", "engineGas", "engineOther"].includes(kind);

  if (kind === "machinery") {
    marks.push({ ...psn, detail: "Proper shipping name and UN number, on the machinery, apparatus or its packaging.", cite: afman ? "AFMAN 24-604, A14.4.8.3" : "§ 172.301(a)" });
    if (afman) marks.push(...dodArticleMarks(kind, enclosed));
    if (afman ? enclosed : true) labels.push(label(afman ? "AFMAN 24-604, A3.1.16.4.3" : "§§ 172.400, 172.402"));
    const exempt = { marks: null, labels: afman && !enclosed ? EXEMPT.equipmentLabels : null };
    notes.push(
      afman
        ? "Liquids that must stay in their intended orientation: Package Orientation (This Way Up) labels on two opposite vertical sides. Magnetized material in it: a Class 9 and a “Magnetized Material” label (A15.2.10)."
        : "Liquids that must stay upright: orientation arrows on two opposite vertical sides (§ 172.312)."
    );
    return { marks, labels, notes, enclosed, exempt };
  }

  if (!afman) {
    const rule = mode === "highway" || mode === "rail" ? EXEMPT.cfrGround : EXEMPT.cfrAir;
    notes.push(
      "Vehicles, engines and battery-powered equipment prepared under § 173.220 aren't subject to marking, labeling or placarding — by highway or rail nothing else applies, and by air shipping papers, emergency response information and the general packaging rules still do (§ 173.220(h))."
    );
    return { marks, labels, notes, enclosed, exempt: { marks: rule, labels: rule } };
  }

  if (!enclosed) {
    if (!engine)
      notes.push(
        "Attachment 14 doesn't exempt vehicles from marking by name the way it does engines (A14.3.15): check your unit's practice before shipping it unmarked."
      );
    const exempt = engine
      ? { marks: EXEMPT.engineMarks, labels: EXEMPT.engineLabels }
      : { marks: null, labels: kind === "battery" ? EXEMPT.equipmentLabels : EXEMPT.vehicleLabels };
    // the hazmat exemption doesn't reach the DoD identification and address marking
    marks.push(...dodArticleMarks(kind, false));
    return { marks, labels, notes, enclosed, exempt };
  }
  marks.push({ ...psn, detail: "Proper shipping name and UN number on the crate, because the item can't be readily identified.", cite: engine ? "AFMAN 24-604, A14.3.15" : "AFMAN 24-604, Attachment 14" });
  marks.push(...dodArticleMarks(kind, true));
  labels.push(label(engine ? "AFMAN 24-604, A15.1.7" : "AFMAN 24-604, A15.4.8.1"));
  return { marks, labels, notes, enclosed, exempt: { marks: null, labels: null } };
}
