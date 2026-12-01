// FedEx carrier rules, on top of the regulations. FedEx may be more restrictive than
// 49 CFR or the IATA DGR, so a shipment that meets the regulation can still be refused.
//
//  - FedEx Ground (49 CFR, highway): column 9 of the FedEx Ground Service Hazardous
//    Materials Table (data-file/fedex/ground-restrictions.json, made by
//    scripts/parse_fedex_ground.py).
//  - FedEx Express (air: 49 CFR by aircraft, or IATA): the FedEx operator variations
//    (FX) to the IATA DGR (data-file/fedex/express-variations.json).
import { division } from "./quantities";
import variations from "../data-file/fedex/express-variations.json";
import ground from "../data-file/fedex/ground-restrictions.json";

export const FEDEX = variations;
export const FEDEX_GROUND = ground;
export const VARIATION_TEXT = new Map(variations.variations.map((v) => [v.code, v.details]));

const GROUND_TABLE = `FedEx Ground Hazardous Materials Table (as of ${ground.asOf})`;
export const FEDEX_LINKS = {
  express: variations.source,
  ground: "https://www.fedex.com/content/dam/fedex/us-united-states/services/HazmatShippingTable.pdf",
  guide: "https://www.fedex.com/en-us/shipping/hazardous-materials/resources.html",
};

// ---------- FedEx Express (air) ----------

/** The FedEx variations (FX codes) that apply to an entry, with why. */
export function fedexVariations(item) {
  const out = [];
  // refuse: FedEx Express won't take the entry at all
  const add = (code, why, refuse = false) => out.push({ code, why, refuse });
  const div = division(item.hazardClass);
  const cls = div?.[0];
  const subs = [...(item.labels || []), ...(item.subsidiaryHazards || [])].map(division);
  const toxic = div === "6.1" || subs.includes("6.1") || div === "2.3" || subs.includes("2.3");
  // 49 CFR special provision 1 = Poison Inhalation Hazard, Zone A
  const zoneA = item.provisionCodes.includes("1");

  const na = variations.notAccepted[item.un];
  // concentration-dependent entries are a warning, the rest are refused outright
  if (na && (item.un !== "UN1308" || item.pg === "I")) add("FX-04", na, !/concentration/.test(na));
  if (cls === "1")
    add("FX-01", div === "1.4" ? "Class 1: pre-alert or pre-approval may be needed." : "Only Division 1.4 explosives are accepted.", div !== "1.4");
  if (cls === "2" && toxic) add("FX-02", "Class 2 with a toxic primary or subsidiary hazard is not accepted.", true);
  else if (zoneA) add("FX-02", "Poison Inhalation Hazard Zone A is not accepted.", true);
  else if (toxic && ["I", "II"].includes(item.pg) && item.un !== "UN1230")
    add("FX-02", "Division 6.1 in PG I or II: UN specification packaging meeting PG I performance.");
  if (div === "4.3") add("FX-02", "Division 4.3: limited quantity (Y) or via a staffed FedEx DG facility.");
  if (variations.dot31fp.includes(item.un)) add("FX-02", "DOT31FP-marked packaging required (FX-02(e)).");
  if (variations.pcb.includes(item.un)) add("FX-02", "If it contains PCBs: FX-02(c) packaging.");
  if (cls === "7") add("FX-03", "Class 7: pre-alert or pre-approval may be needed.");
  if (variations.hoverboards.includes(item.un)) add("FX-04", "Only new, in original packaging, from companies.");
  if (variations.lithium.includes(item.un)) add("FX-05", "Lithium batteries: segregation from other DG; A88/A99 need pre-approval.");
  return out;
}

/** True when FedEx Express won't take the entry at all (FX-01(b), FX-02(b), FX-04). */
export const fedexRefuses = (item) => fedexVariations(item).some((v) => v.refuse);

// ---------- FedEx Ground (49 CFR, highway) ----------

// level: "error" = FedEx Ground won't take it; "warn" = only under the condition stated.
// maxKg: per-package limit stated in the table; lq: "required" / "forbidden" as a limited quantity.
export const GROUND_RULES = {
  notAccepted: { level: "error", text: "Not accepted by FedEx Ground." },
  sp13: { level: "warn", text: "FedEx Ground accepts this only in a DOT special permit packaging or packaged under the 49 CFR 173.13 exception." },
  sp13NoLq: { level: "warn", lq: "forbidden", text: "FedEx Ground accepts this only under a DOT special permit or 49 CFR 173.13, and not as a limited quantity." },
  sp13Max10lb: { level: "warn", maxKg: 4.54, text: "FedEx Ground accepts this only under a DOT special permit or 49 CFR 173.13, no more than 10 lb (4.54 kg) per package (see the RQ table)." },
  sp13Max1lb: { level: "warn", maxKg: 0.454, text: "FedEx Ground accepts this only under a DOT special permit or 49 CFR 173.13, no more than 1 lb (0.454 kg) per package (see the RQ table)." },
  sp13or152: { level: "warn", text: "FedEx Ground accepts this only under a DOT special permit, 49 CFR 173.13 or 173.152." },
  spOnly: { level: "warn", text: "FedEx Ground accepts this only under an applicable DOT special permit." },
  only320: { level: "warn", text: "FedEx Ground accepts this only when packaged under the 49 CFR 173.320 exception." },
  only151: { level: "warn", text: "FedEx Ground accepts this only when packaged under 49 CFR 173.151." },
  only150cdApproval: { level: "warn", text: "FedEx Ground accepts this only under 49 CFR 173.150(c) or (d), with specific approval from FedEx (PGH Legal Department)." },
  lqOnly: { level: "warn", lq: "required", text: "FedEx Ground accepts this only as a limited quantity (or ORM-D)." },
  approvalPerSp147: { level: "warn", text: "FedEx Ground accepts this only with approval under special provision 147." },
  mercuryDevice: { level: "warn", maxKg: 0.454, text: "FedEx Ground accepts mercury only contained in a device, no more than 1 lb (0.454 kg) of mercury per package." },
  guidePaint: { level: "warn", text: "Paint and paint-related material: follow the FedEx Hazardous Materials Shipping Guide (page 8)." },
  guideRadioactive: { level: "warn", text: "Radioactive material: follow the FedEx Hazardous Materials Shipping Guide (page 9)." },
  max100lbVehicle: { level: "warn", text: "FedEx Ground can't carry more than 100 lb (45.4 kg) of this per transport vehicle." },
  domesticOption: { level: "warn", text: "Select the domestic option in the FedEx shipping system." },
  exNumber: { level: "warn", text: "FedEx Ground may require the EX number on the shipping paper (49 CFR 173.56, 172.320)." },
  alaskaHawaii: { level: "warn", text: "FedEx Ground: restricted to Alaska and Hawaii." },
  laaNumber: { level: "warn", text: "FedEx Ground requires the alpha-numeric LAA (lighter approval) number." },
  see173166: { level: "warn", text: "FedEx Ground: see 49 CFR 173.166 for safety devices." },
  sp40: { level: "warn", text: "FedEx Ground: see 49 CFR special provision 40 for the packing group." },
  combustibleHighway: { level: "warn", text: "May not be regulated by highway (combustible liquid in non-bulk packaging)." },
};

/** The FedEx Ground table restriction for an entry ({ code, level, text, ... }), or null. */
export function fedexGround(item) {
  const key = `${item.un}|${item.pg || ""}|${item.hazardClass}`;
  let code = ((item.symbols || "").includes("D") && ground.entries[`D:${key}`]) || ground.entries[key];
  if (!code && item.un) {
    // the packing group changed since FedEx's table (e.g. UN3269 has none in 49 CFR now)
    const same = Object.entries(ground.entries)
      .filter(([k]) => k.startsWith(`${item.un}|`) && k.endsWith(`|${item.hazardClass}`))
      .map(([, c]) => c);
    if (same.length && same.every((c) => c === same[0])) code = same[0];
  }
  return code ? { code, ...GROUND_RULES[code] } : null;
}

// ---------- which service, and the checks ----------

const isAir = (mode) => mode === "airPax" || mode === "airCao";

/** "express" (air), "ground" (49 CFR highway), or null (FedEx doesn't move rail or vessel shipments). */
export const fedexService = (regKey, mode) => (regKey === "iata" || isAir(mode) ? "express" : mode === "highway" ? "ground" : null);
export const SERVICE_NAMES = { express: "FedEx Express", ground: "FedEx Ground" };

/**
 * FedEx warnings for one entry and package: [{ level: "error" | "warn", text, cite }].
 * pkg (all optional): { kgPerPackage, limitedQuantity, waste }.
 */
export function fedexChecks(item, service, pkg = {}) {
  const out = [];
  if (!service) {
    out.push({ level: "warn", text: "FedEx doesn't move rail or vessel shipments. Choose Highway (FedEx Ground) or Air (FedEx Express).", cite: "FedEx" });
    return out;
  }
  if (service === "express") {
    const cite = `FedEx DG IATA Variations ${variations.edition}`;
    fedexVariations(item).forEach((v) => out.push({ level: v.refuse ? "error" : "warn", text: `${v.code}: ${v.why}`, cite }));
    if (pkg.waste) out.push({ level: "error", text: "FX-04(b): waste is not accepted.", cite });
    return out;
  }
  const rule = fedexGround(item);
  if (!rule) return out;
  out.push({ level: rule.level, text: rule.text, cite: GROUND_TABLE });
  if (rule.maxKg && pkg.kgPerPackage > rule.maxKg + 1e-9)
    out.push({ level: "error", text: `This package has ${+pkg.kgPerPackage.toFixed(3)} kg: over FedEx Ground's limit of ${rule.maxKg} kg per package.`, cite: GROUND_TABLE });
  if (rule.lq === "required" && pkg.limitedQuantity === false)
    out.push({ level: "error", text: "Ship it as a limited quantity: FedEx Ground won't take it fully regulated.", cite: GROUND_TABLE });
  if (rule.lq === "forbidden" && pkg.limitedQuantity)
    out.push({ level: "error", text: "FedEx Ground doesn't accept this as a limited quantity.", cite: GROUND_TABLE });
  return out;
}

/** FedEx rules for every package on that service (packaging, documents). */
export const FEDEX_GENERAL = {
  express: [
    "FX-06: all marks, labels and FedEx documents on the top or sides of the outer package, never the bottom (UN specification marks excepted). No FedEx-branded packaging for dangerous goods or dry ice, except as FX-06 allows.",
    "FX-07: no handwritten declarations; the descriptions, packing instruction, authorization and emergency number must be typed or computer generated.",
    "FX-08: three copies of the Shipper's Declaration, at least two with red hatchings in the margins, plus one black-and-white copy on each additional package.",
    "FX-18: from the U.S., the declaration must be made in FedEx shipping software, recognized shipper software or FedEx-recognized DG vendor software.",
  ],
  ground: [
    `Check the entry in the ${GROUND_TABLE}: FedEx Ground can be more restrictive than 49 CFR, and refuses many materials the regulations allow.`,
  ],
};
