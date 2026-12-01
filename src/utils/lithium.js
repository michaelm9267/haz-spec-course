// Lithium cells and batteries: UN3090 / UN3091 (lithium metal) and UN3480 / UN3481 (lithium ion).
//
// 49 CFR § 173.185 (eCFR text): (a) UN 38.3 testing, Wh on the case; (b) fully regulated
//   packaging; (c) smaller cells and batteries — size limits, lithium battery mark, (c)(4) and
//   (c)(5) by air; (f) damaged / defective; special provisions 388, 422 (Class 9 lithium battery
//   label, § 172.447), A100 (Li-ion state of charge ≤ 30%), A101.
// AFMAN 24-604: A3.3.9.2 (incl. A3.3.9.2.3 excepted batteries and Table A3.5), A13.7 cells and
//   batteries, A13.8 contained in equipment, A13.9 packed with equipment, A14.4.8.5 lithium
//   battery mark (paragraph numbers as in the 9 October 2020 edition).
// IATA: Packing Instructions 965–970 are licensed; the 49 CFR aircraft rules are shown instead.

const UNITS_TO_G = 1;

/** { chem: "ion" | "metal", config: "battery" | "packed" | "contained", un } for a lithium entry, or null. */
export function lithiumEntry(item) {
  const un = item?.un;
  if (!["UN3090", "UN3091", "UN3480", "UN3481"].includes(un)) return null;
  const chem = un === "UN3480" || un === "UN3481" ? "ion" : "metal";
  const config = un === "UN3090" || un === "UN3480" ? "battery" : /contained in/i.test(item.name) ? "contained" : "packed";
  return { chem, config, un };
}

// § 173.185(c)(1)(i)–(ii) (AFMAN A3.3.9.2.3.1–.2) and (c)(1)(iv) highway / rail only
export const LIMITS = {
  ion: { cell: 20, battery: 100, groundCell: 60, groundBattery: 300, unit: "Wh" },
  metal: { cell: 1, battery: 2, groundCell: 5, groundBattery: 25, unit: "g" },
};

const isAir = (regKey, mode) => regKey !== "cfr" || mode === "airPax" || mode === "airCao";

/**
 * "small" (within § 173.185(c) / A3.3.9.2.3 limits), "highwayOnly" (49 CFR highway or rail
 * up to the higher limits), "full" (fully regulated), or null when the rating isn't known.
 */
export function lithiumSize({ chem, unit = "battery", rating, regKey, mode }) {
  const r = parseFloat(rating);
  if (!(r > 0)) return null;
  const L = LIMITS[chem];
  if (r <= L[unit] + 1e-9) return "small";
  if (regKey === "cfr" && (mode === "highway" || mode === "rail") && r <= L[unit === "cell" ? "groundCell" : "groundBattery"] + 1e-9) return "highwayOnly";
  return "full";
}

/** AFMAN Table A3.5: package limits for excepted UN3090 / UN3480 cells and batteries. */
export function afmanTableA35(chem, unit, rating) {
  const r = parseFloat(rating);
  const low = chem === "metal" ? 0.3 : 2.7;
  if (r <= low + 1e-9) return { maxCount: null, maxKg: 2.5, band: `${chem === "metal" ? "lithium content not more than 0.3 g" : "not more than 2.7 Wh"}` };
  return unit === "cell"
    ? { maxCount: 8, maxKg: null, band: chem === "metal" ? "cells over 0.3 g up to 1 g" : "cells over 2.7 Wh up to 20 Wh" }
    : { maxCount: 2, maxKg: null, band: chem === "metal" ? "batteries over 0.3 g up to 2 g" : "batteries over 2.7 Wh up to 100 Wh" };
}

// outer packagings for fully regulated cells and batteries, PG II (§ 173.185(b)(3)(ii), A13.7.2.1)
export const LITHIUM_OUTERS = ["4A", "4B", "4N", "4C1", "4C2", "4D", "4F", "4G", "4H1", "4H2", "1A2", "1B2", "1N2", "1D", "1G", "1H2", "3A2", "3B2", "3H2"];
// damaged / defective, PG I (§ 173.185(f)(3))
export const DAMAGED_OUTERS = ["4A", "4B", "4N", "4C1", "4C2", "4D", "4F", "4H2", "1A2", "1B2", "1N2", "1D", "1H2"];

const PSN_WORD = { ion: "LITHIUM ION BATTERIES", metal: "LITHIUM METAL BATTERIES" };

/**
 * The lithium battery rules for a package.
 * pkg: { liUnit "cell"|"battery", liRating (Wh or g per cell/battery), liCount, liSoc30, liDamaged,
 *        liButton (only button cells in equipment), liSmallConsignment (≤ 2 packages) }
 * kg: net mass of the cells/batteries in the package; container: the outer packaging.
 * Returns { size, status, noShippingPaper, blocked, packaging, marks, labels, warnings, notes, spec }
 *  labels: "none" (no hazard labels), "lithium" (Class 9 lithium battery label), and cao (true/false)
 *  spec: true when UN specification packaging is required, "PG I" for damaged batteries.
 */
export function lithiumPlan(item, pkg, { regKey, mode, kg, container }) {
  const e = lithiumEntry(item);
  if (!e) return null;
  const afman = regKey === "afman";
  const iata = regKey === "iata";
  const air = isAir(regKey, mode);
  const ref = iata ? " (49 CFR reference; verify against IATA PI 965–970)" : "";
  const C = (s) => (afman ? `AFMAN 24-604, ${s}` : `§ 173.185${s}${ref}`);
  const unit = pkg.liUnit === "cell" ? "cell" : "battery";
  const rating = parseFloat(pkg.liRating);
  const count = parseInt(pkg.liCount, 10) || 0;
  const L = LIMITS[e.chem];
  const out = { entry: e, size: null, status: "unknown", noShippingPaper: false, blocked: null, packaging: [], marks: [], labels: "lithium", cao: false, warnings: [], notes: [], spec: true };
  const step = (text, cite) => out.packaging.push({ text, cite });
  const mark = (key, text, detail, cite, extra = {}) => out.marks.push({ key, text, detail, cite, ...extra });
  const unMark = e.config === "battery" ? e.un : e.chem === "ion" ? "UN3481" : "UN3091";

  // ---------- always ----------
  step(
    `Each cell and battery must be a type that passed the UN Manual of Tests and Criteria, sub-section 38.3 (UN 38.3), with a test summary available from the manufacturer or distributor${e.chem === "ion" ? "; lithium ion batteries must show the Wh rating on the case" : ""}.`,
    afman ? "AFMAN 24-604, A3.3.9.2" : `§ 173.185(a)${e.chem === "ion" ? ", (a)(5)" : ""}`
  );

  // ---------- damaged, defective or recalled ----------
  if (pkg.liDamaged) {
    if (air) {
      out.blocked = afman
        ? "Damaged, defective or recalled lithium batteries are prohibited from air movement (A3.3.9.2.2)."
        : `Damaged, defective or recalled lithium cells and batteries may go by highway, rail or vessel only (§ 173.185(f))${ref}.`;
      out.status = "damaged";
      return out;
    }
    out.status = "damaged";
    out.spec = "PG I";
    step("Each cell or battery in its own non-metallic inner packaging that completely encloses it.", "§ 173.185(f)(1)");
    step("Surround each inner packaging with cushioning that is non-combustible, electrically non-conductive and absorbent.", "§ 173.185(f)(2)");
    step(`Each inner packaging individually in a PG I outer packaging: box ${DAMAGED_OUTERS.filter((c) => c.startsWith("4")).join(", ")}; drum ${DAMAGED_OUTERS.filter((c) => c.startsWith("1")).join(", ")}; or a rigid large packaging (50A, 50B, 50N, 50H, 50D) for a single battery or item of equipment.`, "§ 173.185(f)(3)");
    mark("liDamaged", `DAMAGED/DEFECTIVE ${e.chem === "ion" ? "LITHIUM ION" : "LITHIUM METAL"} BATTERY`, "Mark the outer package, characters at least 12 mm (0.47 in) high.", "§ 173.185(f)(4)");
    if (container && !DAMAGED_OUTERS.includes(container.code)) out.warnings.push(`${container.name} (${container.code}) isn't on the § 173.185(f)(3) list for damaged or defective batteries. Use a PG I ${DAMAGED_OUTERS.join(", ")}.`);
    return out;
  }

  out.size = lithiumSize({ chem: e.chem, unit, rating, regKey, mode });
  if (!out.size) {
    out.warnings.push(`Enter the ${e.chem === "ion" ? "watt-hour (Wh) rating" : "lithium content (g)"} of each ${unit}: it decides how the package is prepared. Use the lithium content calculator on the Calculators page if it's not printed on the ${unit}.`);
    out.status = "unknown";
  }
  const small = out.size === "small";
  const highwayOnly = out.size === "highwayOnly";
  if (!small && !highwayOnly && out.size) out.notes.push(`${rating} ${L.unit} per ${unit}: over the ${L[unit]} ${L.unit} ${unit} limit for smaller batteries, so it's fully regulated.`);

  // ---------- AFMAN: excepted lithium batteries (A3.3.9.2.3) ----------
  if (afman && small) {
    out.status = "excepted";
    out.noShippingPaper = true;
    out.labels = "none";
    out.spec = false;
    step("Strong rigid outer packaging that completely encloses the cells or batteries and prevents accidental activation.", "AFMAN 24-604, A3.3.9.2.3.3, A3.3.9.2.3.3.1");
    if (e.config === "battery") {
      step("The package must withstand a 1.2 m drop in any orientation without damage to the cells or batteries, contact between them, or release of the contents; no more than 30 kg gross.", "A3.3.9.2.3.3.2–.3");
      const t = afmanTableA35(e.chem, unit, rating);
      step(`Table A3.5 (${t.band}): ${t.maxCount ? `no more than ${t.maxCount} ${unit}s` : "no limit on the number"}${t.maxKg ? `, no more than ${t.maxKg} kg net` : ""} per package.`, "A3.3.9.2.3.3.5, Table A3.5");
      if (t.maxCount && count > t.maxCount) out.warnings.push(`${count} ${unit}s: Table A3.5 allows no more than ${t.maxCount} per package for ${t.band}.`);
      if (t.maxKg && kg > t.maxKg + 1e-9) out.warnings.push(`${kg} kg: Table A3.5 allows no more than ${t.maxKg} kg net per package for ${t.band}.`);
    } else {
      step("Equipment in a strong rigid outer packaging of suitable material and strength, unless the equipment itself protects the batteries. No more batteries than needed to power the equipment, plus two spare sets.", "A3.3.9.2.3.3.4, A3.3.9.2.3.4");
    }
    const markExcepted = e.config === "contained" && (pkg.liButton || count <= (unit === "cell" ? 4 : 2));
    if (!markExcepted)
      mark("liMark", unMark, `Lithium battery mark: red hatched border, battery symbol, “${unMark}” and a telephone number for more information. At least 120 × 110 mm (105 × 74 mm on a small package).`, "AFMAN 24-604, A14.4.8.5", { un: unMark, phone: true });
    else out.notes.push("No lithium battery mark: only button cells, or no more than four cells or two batteries installed in the equipment (A3.3.9.2.3.5).");
    if (e.un === "UN3090") {
      mark("liPax", "LITHIUM METAL BATTERIES — FORBIDDEN FOR TRANSPORT ABOARD PASSENGER AIRCRAFT", "Or apply a CARGO AIRCRAFT ONLY label instead, to be eligible for both commercial and military aircraft.", "A14.4.8.5.4");
    }
    out.notes.push("Prepared this way the batteries aren't subject to any other requirements of the manual: no Shipper's Declaration or hazard label (A3.3.9.2.3).");
    return out;
  }

  // ---------- 49 CFR / IATA: smaller cells and batteries (§ 173.185(c)) ----------
  if (!afman && (small || highwayOnly)) {
    const withEquip = e.config !== "battery";
    // (c)(5): small standalone cells/batteries by air are subject to everything else
    if (air && !withEquip) {
      out.status = "smallAir";
      out.labels = "lithium";
      out.cao = true;
      const relief = e.chem === "metal" ? 2.5 : 10;
      out.spec = !(kg > 0 && kg <= relief);
      step(
        `By aircraft, smaller ${e.chem === "ion" ? "lithium ion" : "lithium metal"} cells and batteries on their own are subject to all the other requirements (shipping papers, marking, labeling). UN specification packaging isn't required for no more than ${relief} kg per package when it shows both the lithium battery mark and the Class 9 lithium battery label.`,
        C("(c)(5)(i)")
      );
      step("Each package must withstand a 3 m stacking test for 24 hours without damage to the cells or batteries.", C("(c)(5)(ii)"));
      if (out.spec) out.notes.push(kg > relief ? `Over ${relief} kg: use PG II UN specification packaging (§ 173.185(b)(3)).` : `Enter the net mass of the cells or batteries: up to ${relief} kg can go in non-specification packaging.`);
      mark("liMark", unMark, "Lithium battery mark: red hatched border, battery symbol and the UN number; at least 100 × 100 mm (100 × 70 mm on a small package).", C("(c)(3)"), { un: unMark });
    } else {
      out.status = "excepted";
      out.labels = "none";
      out.spec = false;
      out.noShippingPaper = true;
      step(
        `Inner packagings that completely enclose each cell or battery, in a strong rigid outer packaging${withEquip ? " (unless the cells or batteries are contained in equipment that protects them)" : ""}.`,
        C("(c)(2)")
      );
      if (e.config !== "contained") step("The package must withstand a 1.2 m drop in any orientation without damage, cell-to-cell or battery-to-battery contact, or release of the contents.", C("(c)(2)"));
      if (!withEquip) step("No more than 30 kg (66 lb) gross per package.", C("(c)(1)(vii)"));
      if (air && withEquip) {
        step(
          "By aircraft: no more cells or batteries than needed to power the equipment, plus two spare sets, and no more than 5 kg of cells or batteries per package. Indicate compliance with § 173.185(c)(4) on the air waybill.",
          C("(c)(4)")
        );
        if (kg > 5 + 1e-9) out.warnings.push(`${kg} kg of batteries: over the 5 kg per package allowed by aircraft under § 173.185(c)(4)${ref}.`);
      }
      // lithium battery mark (c)(3), with its exceptions
      const markExcepted = e.config === "contained" && (pkg.liButton || (pkg.liSmallConsignment && count > 0 && count <= (unit === "cell" ? 4 : 2)));
      if (!markExcepted)
        mark("liMark", unMark, "Lithium battery mark: red hatched border, battery symbol and the UN number; at least 100 × 100 mm (100 × 70 mm on a small package), black on white, hatching red.", C("(c)(3)(i)"), { un: unMark });
      else out.notes.push("No lithium battery mark needed: only button cells installed in equipment, or a consignment of no more than two packages each with no more than four cells or two batteries installed in equipment (§ 173.185(c)(3)).");
      if (highwayOnly)
        mark("liAirVessel", "LITHIUM BATTERIES — FORBIDDEN FOR TRANSPORT ABOARD AIRCRAFT AND VESSEL", "Required for the higher highway/rail limits; letters at least 6 mm high (12 mm over 30 kg gross).", C("(c)(1)(iv)"));
      else if (!withEquip || kg > 5 + 1e-9)
        mark(
          "liPax",
          `${PSN_WORD[e.chem]} — FORBIDDEN FOR TRANSPORT ABOARD PASSENGER AIRCRAFT`,
          "Or a CARGO AIRCRAFT ONLY label instead. Letters at least 6 mm high (12 mm over 30 kg gross), contrasting background.",
          C("(c)(1)(iii), (c)(1)(v)")
        );
      out.notes.push(`Prepared this way the package is excepted from shipping papers, marking and labeling beyond the above (§ 173.185(c))${highwayOnly ? ", by highway or rail only" : ""}.`);
      return out;
    }
  }

  // ---------- fully regulated (or small standalone by air) ----------
  if (out.status === "unknown" && out.size === null) out.status = "unknown";
  else if (out.status !== "smallAir") out.status = "full";
  if (e.config === "contained") {
    out.spec = false;
    step(
      "Equipment in a strong outer packaging of suitable material and design (or no outer packaging if the equipment protects the batteries), secured against shifting, and packed to prevent accidental operation.",
      afman ? "AFMAN 24-604, A13.8.2" : C("(b)(4)(i)–(ii)")
    );
    if (air) step("Several pieces of equipment in the same outer packaging must be packed so they can't touch each other.", afman ? "A13.8.2" : C("(b)(4)(iv)"));
    step("Spare cells or batteries packed with it follow the packed-with-equipment rules (PG II packaging).", afman ? "A13.8.2.1" : C("(b)(4)(iii)"));
  } else {
    step(
      "Non-metallic inner packagings that completely enclose each cell or battery and keep it from touching equipment, other devices or conductive material.",
      afman ? "AFMAN 24-604, A13.7.2.1" : C("(b)(3)(i)")
    );
    if (e.config === "packed")
      step(
        "Pack the inner packagings in PG II packaging and then with the equipment in a strong rigid outer packaging, or with the equipment directly in PG II packaging. By aircraft: no more than the minimum needed to power the equipment plus two spare sets.",
        afman ? "A13.9.2" : C("(b)(3)(iii)")
      );
    if (out.spec)
      step(
        `Outer packaging meeting PG II: box ${LITHIUM_OUTERS.filter((c) => c.startsWith("4")).join(", ")}; drum ${LITHIUM_OUTERS.filter((c) => c.startsWith("1")).join(", ")}; or jerrican ${LITHIUM_OUTERS.filter((c) => c.startsWith("3")).join(", ")}.`,
        afman ? "A13.7.2.1" : C("(b)(3)(ii)")
      );
    if (out.spec && container && container.kind !== "article" && !LITHIUM_OUTERS.includes(container.code))
      out.warnings.push(`${container.name} (${container.code}) isn't one of the authorized outer packagings for lithium batteries. Use one of: ${LITHIUM_OUTERS.join(", ")}.`);
    step(
      "Batteries of 12 kg or more with a strong, impact-resistant case may instead go in strong outer packagings, protective enclosures (e.g. slatted crates) or on pallets, secured, with the terminals not carrying other loads.",
      afman ? "A13.7.2.2 (identify as “P4” for movement with passengers)" : `${C("(b)(5)")}; by cargo aircraft only with approval`
    );
    if (air && e.config === "battery")
      step(
        "Don't pack them in the same outer packaging or overpack with Class 1 (other than 1.4S), Division 2.1, Class 3, Division 4.1 or Division 5.1.",
        afman ? "A13.7.3" : C("(b)(7)")
      );
  }
  step("Protect against short circuits (terminals covered or insulated), damage from shifting, and accidental activation of equipment.", afman ? "A3.3.9.2.1.4" : C("(b)(2)"));
  if (count && unit === "cell" && e.config !== "contained") out.notes.push(`${count} cells: each in its own enclosing inner packaging (or separated so cells can't touch).`);

  // Li-ion state of charge, by air (A100, UN3480)
  if (air && e.un === "UN3480" && !afman) {
    step("Lithium ion cells and batteries on their own by aircraft: at a state of charge not exceeding 30% of rated capacity.", `Special provision A100${ref}`);
    if (!pkg.liSoc30) out.warnings.push(`Confirm the lithium ion cells or batteries are charged to 30% or less of rated capacity (special provision A100)${ref}; above that needs DOT approval.`);
  }
  // A101: lithium metal contained in equipment
  if (e.un === "UN3091" && e.config === "contained" && !afman && rating > 0) {
    const max = unit === "cell" ? 12 : 500;
    if (rating > max) out.warnings.push(`${rating} g per ${unit}: over the ${max} g per ${unit} allowed for lithium metal batteries contained in equipment (special provision A101)${ref}.`);
  }
  if (out.labels === "lithium")
    out.notes.push("Use the Class 9 lithium battery label (lower half shows batteries), not the plain Class 9 label (special provision 422, § 172.447).");
  return out;
}

// ---------- lithium content calculator ----------

/** Wh = V × Ah. capacity in mAh or Ah. */
export const wattHours = (volts, capacity, capUnit = "mAh") => {
  const v = parseFloat(volts);
  const c = parseFloat(capacity);
  if (!(v > 0) || !(c > 0)) return null;
  return v * (capUnit === "mAh" ? c / 1000 : c);
};

// Rough estimate when the manufacturer's figure isn't available: about 0.3 g of lithium per Ah
// per cell (the same factor as the former "equivalent lithium content"). Always prefer the
// manufacturer's value (safety data sheet or UN 38.3 test summary).
export const LITHIUM_G_PER_AH = 0.3;
export const estimateLithiumGrams = (capacity, capUnit = "mAh") => {
  const c = parseFloat(capacity);
  if (!(c > 0)) return null;
  return (capUnit === "mAh" ? c / 1000 : c) * LITHIUM_G_PER_AH * UNITS_TO_G;
};

/**
 * Classify a cell / battery for the calculator: { perCell, perBattery, unit, air, ground, afmanBand }.
 * air / ground: "small" (§ 173.185(c)), "highwayOnly" (ground only), "full".
 */
export function classifyRating(chem, perCell, cells = 1) {
  const L = LIMITS[chem];
  const isBattery = cells > 1;
  const perBattery = perCell * cells;
  // § 173.185(c)(1): the cell limit applies to cells shipped as cells, the battery limit to batteries
  const ok = isBattery ? perBattery <= L.battery + 1e-9 : perCell <= L.cell + 1e-9;
  const groundOk = isBattery ? perBattery <= L.groundBattery + 1e-9 : perCell <= L.groundCell + 1e-9;
  const air = ok ? "small" : "full";
  const ground = ok ? "small" : groundOk ? "highwayOnly" : "full";
  return { perCell, perBattery, isBattery, unit: L.unit, air, ground, afman: afmanTableA35(chem, isBattery ? "battery" : "cell", isBattery ? perBattery : perCell) };
}
