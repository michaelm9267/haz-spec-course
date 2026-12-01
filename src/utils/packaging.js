// Packaging, marking and labeling suggestions for one package of one material.
//
// This applies the general rules to a table entry and what the user says is in the
// package. It can't see the packing paragraph / § 173 section text itself, special
// permits or the actual packaging, so every result is a suggestion to check against
// the regulation, and each one carries its citation.
//
// AFMAN 24-604: packing paragraphs (Attachments 5–13, 27), marking (Attachment 14),
// labeling (Attachment 15), limited quantities (A19.3). The AFMAN wording here
// follows DAF Form 7507's Shipper's Checklist.
// 49 CFR: §§ 172.301–172.338 (marking), 172.400–172.450 (labeling), 173.24–173.27
// (general packaging and air), 178.503 (UN specification marks).

import { inhalationZone, newLine, technicalNameRequired, UNITS, parseLimit } from "./declaration";
import { afmanLimitedQuantity, cfrLimitedQuantity, division, physicalState } from "./quantities";
import { fedexChecks, fedexService } from "./fedex";
import { ARTICLE_DETAIL_KEYS, articleKind, articleRules, defaultArticle } from "./articles";
import { lithiumEntry, lithiumPlan } from "./lithium";

export const AFMAN_MODES = {
  airPax: "Passenger and cargo aircraft",
  airCao: "Cargo aircraft only",
};
export const CFR_PACK_MODES = {
  highway: "Highway",
  rail: "Rail",
  airPax: "Air — passenger and cargo aircraft",
  airCao: "Air — cargo aircraft only",
};
// AFMAN and IATA are air only
export const modesFor = (regKey) => (regKey === "cfr" ? CFR_PACK_MODES : AFMAN_MODES);
export const isAirMode = (mode) => mode === "airPax" || mode === "airCao";

const classNum = (code) => division(code)?.[0];

/** Gases other than aerosols and small receptacles go in cylinders. */
export const isCylinderGas = (item) => classNum(item.hazardClass) === "2" && !["UN1950", "UN2037", "UN3478", "UN3479"].includes(item.un);

/** Liquid / solid / gas, from the shipping name where it says so. */
export const defaultState = (item) => {
  if (articleKind(item)) return "article";
  if (isCylinderGas(item)) return "gas";
  const s = physicalState(item);
  if (s !== "unknown") return s;
  return classNum(item.hazardClass) === "3" || /\bACID\b|SOLUTION|MIXTURE/i.test(item.name) ? "liquid" : "solid";
};

// ---------- containers ----------
// kind: "combination" = inner packagings inside this outer packaging; "single" = the
// material goes straight in. UN codes per 49 CFR 178.502: 1 drum, 2 wooden barrel,
// 3 jerrican, 4 box, 5 bag, 6 composite; A steel, B aluminum, C natural wood, D plywood,
// F reconstituted wood, G fiberboard, H plastic, L textile, M paper, N other metal,
// P glass/porcelain/stoneware; 1 = closed (non-removable) head, 2 = open (removable) head.
// spec: the Part 178 section with the packaging standard.
// The original ids (4G, 1A2o, 1A1 …) are kept so saved packages still load.
// declarationType: as it goes in "Quantity and type of packing" (the original wording kept)
const DECL = {
  "1A1": "Steel drum (1A1)",
  "1H1": "Plastic drum (1H1)",
  "3A1": "Steel jerrican (3A1)",
  "3H1": "Plastic jerrican (3H1)",
  "4C1": "Wooden box (4C1)",
};
const C = (code, name, kind, shape, material, states, spec, extra = {}) => ({
  declarationType: DECL[code] || (code.startsWith("6") ? `Composite packaging (${code})` : `${name.replace(/ \(outer\)$/, "").replace(/, (closed head|without liner or coating)$/, "")} (${code})`),
  code,
  name,
  kind,
  shape,
  material,
  states,
  spec,
  ...extra,
});
const LS = ["liquid", "solid"];
const L = ["liquid"];
const S = ["solid"];
const outer = (code, name, shape, material, spec) => C(code, `${name}${shape === "box" ? "" : " (outer)"}`, "combination", shape, material, LS, spec);

export const CONTAINERS = {
  // combination packagings: the outer packaging
  "4G": C("4G", "Fiberboard box", "combination", "box", "fiberboard", LS, "§ 178.516"),
  "4C1": C("4C1", "Wooden box, natural wood", "combination", "box", "wood", LS, "§ 178.513"),
  "4C2": C("4C2", "Wooden box, sift-proof", "combination", "box", "wood", LS, "§ 178.513"),
  "4D": C("4D", "Plywood box", "combination", "box", "plywood", LS, "§ 178.514"),
  "4F": C("4F", "Reconstituted wood box", "combination", "box", "reconstituted", LS, "§ 178.515"),
  "4H1": C("4H1", "Expanded plastic box", "combination", "box", "foam", LS, "§ 178.517"),
  "4H2": C("4H2", "Solid plastic box", "combination", "box", "plastic", LS, "§ 178.517"),
  "4A": C("4A", "Steel box", "combination", "box", "steel", LS, "§ 178.512"),
  "4B": C("4B", "Aluminum box", "combination", "box", "aluminum", LS, "§ 178.512"),
  "4N": C("4N", "Metal box (not steel or aluminum)", "combination", "box", "metal", LS, "§ 178.512"),
  "1A2o": outer("1A2", "Steel drum, removable head", "drum", "steel", "§ 178.504"),
  "1B2o": outer("1B2", "Aluminum drum, removable head", "drum", "aluminum", "§ 178.505"),
  "1N2o": outer("1N2", "Metal drum (not steel or aluminum), removable head", "drum", "metal", "§ 178.506"),
  "1H2o": outer("1H2", "Plastic drum, removable head", "drum", "plastic", "§ 178.509"),
  "1Do": outer("1D", "Plywood drum", "drum", "plywood", "§ 178.507"),
  "1Go": outer("1G", "Fiber drum", "drum", "fiber", "§ 178.508"),
  "3A2o": outer("3A2", "Steel jerrican, removable head", "jerrican", "steel", "§ 178.511"),
  "3B2o": outer("3B2", "Aluminum jerrican, removable head", "jerrican", "aluminum", "§ 178.511"),
  "3H2o": outer("3H2", "Plastic jerrican, removable head", "jerrican", "plastic", "§ 178.509"),

  // single packagings for liquids: closed head
  "1A1": C("1A1", "Steel drum, closed head", "single", "drum", "steel", L, "§ 178.504"),
  "1B1": C("1B1", "Aluminum drum, closed head", "single", "drum", "aluminum", L, "§ 178.505"),
  "1N1": C("1N1", "Metal drum (not steel or aluminum), closed head", "single", "drum", "metal", L, "§ 178.506"),
  "1H1": C("1H1", "Plastic drum, closed head", "single", "drum", "plastic", L, "§ 178.509"),
  "3A1": C("3A1", "Steel jerrican, closed head", "single", "jerrican", "steel", L, "§ 178.511"),
  "3B1": C("3B1", "Aluminum jerrican, closed head", "single", "jerrican", "aluminum", L, "§ 178.511"),
  "3H1": C("3H1", "Plastic jerrican, closed head", "single", "jerrican", "plastic", L, "§ 178.509"),
  "2C1": C("2C1", "Wooden barrel, bung type", "single", "drum", "wood", L, "§ 178.510"),
  // single packagings for solids: open head, bags
  "1A2": C("1A2", "Steel drum, removable head", "single", "drum", "steel", S, "§ 178.504"),
  "1B2": C("1B2", "Aluminum drum, removable head", "single", "drum", "aluminum", S, "§ 178.505"),
  "1N2": C("1N2", "Metal drum (not steel or aluminum), removable head", "single", "drum", "metal", S, "§ 178.506"),
  "1H2": C("1H2", "Plastic drum, removable head", "single", "drum", "plastic", S, "§ 178.509"),
  "1D": C("1D", "Plywood drum", "single", "drum", "plywood", S, "§ 178.507"),
  "1G": C("1G", "Fiber drum", "single", "drum", "fiber", S, "§ 178.508"),
  "3A2": C("3A2", "Steel jerrican, removable head", "single", "jerrican", "steel", S, "§ 178.511"),
  "3B2": C("3B2", "Aluminum jerrican, removable head", "single", "jerrican", "aluminum", S, "§ 178.511"),
  "3H2": C("3H2", "Plastic jerrican, removable head", "single", "jerrican", "plastic", S, "§ 178.509"),
  "2C2": C("2C2", "Wooden barrel, slack (removable head)", "single", "drum", "wood", S, "§ 178.510"),
  "5H1": C("5H1", "Woven plastic bag, without liner or coating", "single", "bag", "wovenPlastic", S, "§ 178.518", { bag: "plain" }),
  "5H2": C("5H2", "Woven plastic bag, sift-proof", "single", "bag", "wovenPlastic", S, "§ 178.518", { bag: "siftproof" }),
  "5H3": C("5H3", "Woven plastic bag, water resistant", "single", "bag", "wovenPlastic", S, "§ 178.518", { bag: "waterResistant" }),
  "5H4": C("5H4", "Plastic film bag", "single", "bag", "plastic", S, "§ 178.519", { bag: "siftproof" }),
  "5L1": C("5L1", "Textile bag, without liner or coating", "single", "bag", "textile", S, "§ 178.520", { bag: "plain" }),
  "5L2": C("5L2", "Textile bag, sift-proof", "single", "bag", "textile", S, "§ 178.520", { bag: "siftproof" }),
  "5L3": C("5L3", "Textile bag, water resistant", "single", "bag", "textile", S, "§ 178.520", { bag: "waterResistant" }),
  "5M1": C("5M1", "Paper bag, multiwall", "single", "bag", "paper", S, "§ 178.521", { bag: "siftproof" }),
  "5M2": C("5M2", "Paper bag, multiwall, water resistant", "single", "bag", "paper", S, "§ 178.521", { bag: "waterResistant" }),
  // composite packagings (single): an inner receptacle permanently in an outer packaging
  "6HA1": C("6HA1", "Composite: plastic receptacle in a steel drum", "single", "drum", "steel", LS, "§ 178.522"),
  "6HA2": C("6HA2", "Composite: plastic receptacle in a steel crate or box", "single", "box", "steel", LS, "§ 178.522"),
  "6HB1": C("6HB1", "Composite: plastic receptacle in an aluminum drum", "single", "drum", "aluminum", LS, "§ 178.522"),
  "6HB2": C("6HB2", "Composite: plastic receptacle in an aluminum crate or box", "single", "box", "aluminum", LS, "§ 178.522"),
  "6HC": C("6HC", "Composite: plastic receptacle in a wooden box", "single", "box", "wood", LS, "§ 178.522"),
  "6HD1": C("6HD1", "Composite: plastic receptacle in a plywood drum", "single", "drum", "plywood", LS, "§ 178.522"),
  "6HD2": C("6HD2", "Composite: plastic receptacle in a plywood box", "single", "box", "plywood", LS, "§ 178.522"),
  "6HG1": C("6HG1", "Composite: plastic receptacle in a fiber drum", "single", "drum", "fiber", LS, "§ 178.522"),
  "6HG2": C("6HG2", "Composite: plastic receptacle in a fiberboard box", "single", "box", "fiberboard", LS, "§ 178.522"),
  "6HH1": C("6HH1", "Composite: plastic receptacle in a plastic drum", "single", "drum", "plastic", LS, "§ 178.522"),
  "6HH2": C("6HH2", "Composite: plastic receptacle in a solid plastic box", "single", "box", "plastic", LS, "§ 178.522"),
  "6PA1": C("6PA1", "Composite: glass receptacle in a steel drum", "single", "drum", "steel", L, "§ 178.523"),
  "6PA2": C("6PA2", "Composite: glass receptacle in a steel crate or box", "single", "box", "steel", L, "§ 178.523"),
  "6PB1": C("6PB1", "Composite: glass receptacle in an aluminum drum", "single", "drum", "aluminum", L, "§ 178.523"),
  "6PB2": C("6PB2", "Composite: glass receptacle in an aluminum crate or box", "single", "box", "aluminum", L, "§ 178.523"),
  "6PC": C("6PC", "Composite: glass receptacle in a wooden box", "single", "box", "wood", L, "§ 178.523"),
  "6PD1": C("6PD1", "Composite: glass receptacle in a plywood drum", "single", "drum", "plywood", L, "§ 178.523"),
  "6PD2": C("6PD2", "Composite: glass receptacle in a wickerwork hamper", "single", "box", "wood", L, "§ 178.523"),
  "6PG1": C("6PG1", "Composite: glass receptacle in a fiber drum", "single", "drum", "fiber", L, "§ 178.523"),
  "6PG2": C("6PG2", "Composite: glass receptacle in a fiberboard box", "single", "box", "fiberboard", L, "§ 178.523"),
  "6PH1": C("6PH1", "Composite: glass receptacle in an expanded plastic packaging", "single", "box", "foam", L, "§ 178.523"),
  "6PH2": C("6PH2", "Composite: glass receptacle in a solid plastic packaging", "single", "box", "plastic", L, "§ 178.523"),

  cyl: { declarationType: "Cylinder", code: "", name: "Cylinder", kind: "single", shape: "cylinder", material: "steel", states: ["gas"], spec: "§§ 178.35–178.68" },

  // articles (vehicles, engines, machinery, equipment): see ARTICLES below
  unpacked: { declarationType: "Unpackaged", code: "", name: "Unpackaged (on its own wheels, skids or frame)", kind: "article", shape: "article", material: "steel", states: ["article"] },
  pallet: { declarationType: "On a pallet", code: "", name: "Secured on a pallet or skid", kind: "article", shape: "article", material: "steel", states: ["article"] },
  crate: { declarationType: "Strong outer packaging (crate)", code: "", name: "In a strong, rigid outer packaging (crate or box)", kind: "article", shape: "box", material: "wood", states: ["article"] },
};

// ---------- inner packagings (combination packagings) ----------
// air: the column of 49 CFR 173.27(f) Tables 1 and 2 ("breakable" = glass, earthenware or
// fiber; "rigid" = metal or plastic).
export const INNERS = {
  plasticBottle: { name: "Plastic bottle or jar", material: "plastic", air: "rigid", states: LS },
  glassBottle: { name: "Glass bottle or jar", material: "glass", air: "breakable", states: LS },
  ampoule: { name: "Glass ampoule or vial", material: "glass", air: "breakable", states: LS },
  earthenware: { name: "Earthenware, porcelain or stoneware", material: "glass", air: "breakable", states: LS },
  metalCan: { name: "Metal can, tin, bottle or tube", material: "metal", air: "rigid", states: LS },
  plasticBag: { name: "Plastic bag", material: "plastic", air: "rigid", states: S },
  paperBag: { name: "Paper bag", material: "fiber", air: "breakable", states: S },
  fiberBox: { name: "Fiber or fiberboard inner box or can", material: "fiber", air: "breakable", states: S },
};
export const innersFor = (state) => Object.keys(INNERS).filter((k) => INNERS[k].states.includes(state));
export const defaultInner = (state) => (state === "solid" ? "plasticBag" : "plasticBottle");
export const innerOf = (pkg) => {
  const i = INNERS[pkg.inner];
  return i && i.states.includes(pkg.state) ? i : INNERS[defaultInner(pkg.state)];
};

/** Container ids that suit a physical state, combination packagings first. */
export const containersFor = (state) => Object.keys(CONTAINERS).filter((k) => CONTAINERS[k].states.includes(state));

export const defaultContainer = (state) => (state === "gas" ? "cyl" : state === "article" ? "unpacked" : "4G");

/** The package's container, falling back to the default for its state. */
export const containerOf = (pkg) => {
  const c = CONTAINERS[pkg.container];
  return c && c.states.includes(pkg.state) ? c : CONTAINERS[defaultContainer(pkg.state)];
};

/** A new package for the guide. */
export const newPackage = (item) => {
  const state = defaultState(item);
  return {
    id: item.id,
    state,
    container: defaultContainer(state),
    innerQty: "",
    unit: state === "liquid" ? "L" : "kg",
    inners: "1",
    count: "1",
    netExplosive: "",
    technicalName: "",
    rq: false,
    limitedQuantity: false,
    inner: defaultInner(state),
    ...(articleKind(item) ? defaultArticle(item) : {}),
    ...(lithiumEntry(item) ? { liUnit: "battery", liRating: "", liCount: "1", liSoc30: false, liDamaged: false, liButton: false, liSmallConsignment: false } : {}),
  };
};

// ---------- 49 CFR 173.27(f): inner packaging capacity by aircraft ----------
// [max net per package from column 9A/9B (upper bound), breakable inner, rigid inner]
const AIR_INNER = {
  airPax: {
    L: [[0.5, 0.5, 0.5], [1, 0.5, 1], [5, 1, 5], [60, 2.5, 10], [220, 5, 25]],
    kg: [[5, 0.5, 1], [25, 1, 2.5], [200, 5, 10]],
  },
  airCao: {
    L: [[2.5, 1, 1], [30, 2.5, 2.5], [60, 5, 10], [220, 5, 25]],
    kg: [[15, 1, 2.5], [50, 2.5, 5], [200, 5, 10]],
  },
};
const AIR_INNER_CLASS9_LIQ = ["UN1941", "UN1990", "UN2315", "UN3082", "UN3151", "UN3334"];
const AIR_INNER_CLASS9_SOL = ["UN1841", "UN1931", "UN2071", "UN2216", "UN2590", "UN2969", "UN3077", "UN3152", "UN3335", "UN3432"];

/**
 * The largest inner packaging 49 CFR 173.27(f) Table 1 (passenger) / Table 2 (cargo)
 * allows for this entry and inner type: { value (L or kg), unit, text } or null.
 */
export function airInnerLimit(item, mode, inner) {
  if (!isAirMode(mode) || !item.raw) return null;
  const limit = parseLimit(mode === "airPax" ? item.raw.qtyPassenger : item.raw.qtyCargo);
  if (!limit) return null;
  const unit = limit.dim === "volume" ? "L" : "kg";
  const breakable = inner.air === "breakable";
  if (unit === "L" && AIR_INNER_CLASS9_LIQ.includes(item.un)) {
    const v = breakable ? 10 : inner.material === "metal" ? 40 : 30;
    return { value: v, unit, text: `${v} L` };
  }
  if (unit === "kg" && AIR_INNER_CLASS9_SOL.includes(item.un)) {
    const v = breakable ? (inner.material === "fiber" ? 50 : 10) : 50;
    return { value: v, unit, text: `${v} kg` };
  }
  if (limit.value > 220 + 1e-9) return null; // over 220 L / 200 kg: no inner limit
  const row = AIR_INNER[mode][unit].find(([max]) => limit.value <= max + 1e-9);
  if (!row) return null;
  const v = breakable ? row[1] : row[2];
  return { value: v, unit, text: `${v} ${unit}` };
}

// UN performance level for the packing group (49 CFR 178.503(a)(3)): X covers PG I–III, Y covers II–III, Z covers III.
export const PERFORMANCE = { I: "X", II: "Y", III: "Z" };

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Total net quantity in base units (kg or L) and as text. */
export function packageQuantity(pkg) {
  const q = num(pkg.innerQty);
  const n = num(pkg.inners) || 1;
  const unit = UNITS[pkg.unit];
  if (!q || !unit) return null;
  const total = q * n;
  return { base: total * unit.toBase, innerBase: q * unit.toBase, dim: unit.dim, text: `${+total.toFixed(3)} ${pkg.unit}` };
}

const exceeds = (limitText, amount, kind) => {
  const limit = parseLimit(limitText);
  if (!limit || !amount) return null;
  const value = kind === "inner" ? amount.innerBase : amount.base;
  if (limit.dim !== amount.dim) return null;
  return value > limit.value + 1e-9 ? limit.text : false;
};

/** Labels for an entry: primary first, then subsidiaries, de-duplicated by division. */
export function hazardLabels(item, regKey) {
  const primary = item.hazardClass;
  if (!division(primary)) return [];
  const subs = (regKey !== "afman" ? item.labels || [] : item.subsidiaryHazards || []).filter(
    (l) => division(l) && division(l) !== division(primary)
  );
  return [primary, ...new Set(subs)];
}

/**
 * Would this package go as a limited quantity? Uses the entry's limited quantity
 * rules (AFMAN A19.3, or 49 CFR ground / air) and the quantities entered.
 * status: "no" (the entry can't), "over" (it can, but not this package),
 * "noqty" (it can; enter a quantity to check), "check" (it may — the rule needs a
 * judgement the app can't make, or the limit can't be compared), "yes" (within limits).
 */
export function limitedQuantityCheck(item, pkg, { regKey, mode }) {
  const afman = regKey === "afman";
  const air = afman || isAirMode(mode);
  const state = pkg.state || defaultState(item);
  const container = containerOf({ ...pkg, state });
  const single = container.kind === "single";
  const card = afman ? afmanLimitedQuantity(item) : air ? cfrLimitedQuantity(item)[1] : cfrLimitedQuantity(item)[0];
  const row = card.rows.find((r) => r.label.toLowerCase() === state) || (card.rows.length === 1 ? card.rows[0] : null);
  const base = { card, row, air, problems: [] };
  if (card.status === "not-permitted") return { ...base, status: "no" };

  const problems = [];
  if (single)
    problems.push("Limited quantities must be in combination packagings (inner receptacles in an outer packaging), not single packagings. Choose a box or an outer drum to ship as a limited quantity.");
  const quantity = packageQuantity(pkg);
  // a drum or jerrican has no inner receptacles to compare, so the packaging is the problem
  if (single || !quantity) return { ...base, problems, quantity, status: problems.length ? "over" : "noqty" };
  let known = false;
  if (row) {
    const gross = /gross/i.test(row.outer);
    const inner = exceeds(row.inner, quantity, "inner");
    const outer = gross ? null : exceeds(row.outer, quantity, "outer");
    if (inner) problems.push(`Each inner receptacle exceeds the limited quantity limit of ${inner}.`);
    if (outer) problems.push(`The package total (${quantity.text}) exceeds the limited quantity limit of ${outer} per package.`);
    known = inner === false && (gross || outer === false);
  }
  const status = problems.length ? "over" : card.status === "check" || !known ? "check" : "yes";
  return { ...base, problems, quantity, status };
}

/**
 * The suggestion for one package.
 * @returns {{
 *   blocked: string|null,
 *   shape: "box"|"drum"|"jerrican"|"cylinder", container: object, single: boolean,
 *   packaging: {text, cite}[], marks: {key, text, cite}[], labels: {key, code?, text, cite}[],
 *   warnings: string[], notes: string[], lq: object|null, quantity: object|null, cao: boolean
 * }}
 */
export function packagingPlan(item, pkg, { regKey, mode, fedex = false }) {
  const afman = regKey === "afman";
  const air = afman || isAirMode(mode);
  const cls = classNum(item.hazardClass);
  const div = division(item.hazardClass);
  const state = pkg.state || defaultState(item);
  const container = containerOf({ ...pkg, state });
  const cylinder = container.shape === "cylinder";
  const single = container.kind === "single";
  const liquid = state === "liquid";
  const quantity = packageQuantity(single ? { ...pkg, inners: "1" } : pkg);
  const packaging = [];
  const marks = [];
  const labels = [];
  const warnings = [];
  const notes = [];
  const MARK = afman ? "AFMAN 24-604, Attachment 14" : null;
  const LABEL = afman ? "AFMAN 24-604, Attachment 15" : null;

  // FedEx's own rules (49 CFR or IATA shipments), kept apart from the regulation's warnings.
  // isLq undefined = not known yet (blocked entries), so the limited quantity rules aren't checked.
  const fedexFor = (isLq) =>
    fedex && regKey !== "afman"
      ? fedexChecks(item, fedexService(regKey, mode), {
          kgPerPackage: quantity?.dim === "mass" ? quantity.base : undefined,
          limitedQuantity: isLq,
        })
      : [];
  const plan = (extra = {}) => ({
    blocked: null, shape: container.shape, container, single, packaging, marks, labels, warnings, notes, lq: null, lqSuggestion: null, quantity, cao: false, fedex: fedexFor(undefined), ...extra,
  });

  // "Comb liq" (49 CFR) / "COMBUSTIB LE LIQUID" (AFMAN, as extracted): no hazard label
  const combustible = !div && /^comb/i.test((item.hazardClass || "").replace(/\s/g, ""));
  if (combustible) {
    warnings.push(
      afman
        ? "Combustible liquid: there is no hazard label for it. Follow the packing paragraph for its packaging and marking."
        : "Combustible liquid: in non-bulk packaging it isn't subject to the HMR unless it is a hazardous substance, hazardous waste or marine pollutant (§ 173.150(f)(2)). Reclassing a Class 3 liquid as combustible doesn't apply by air or vessel (§ 173.150(f)(1))."
    );
  }
  if (!div && !combustible) return plan({ blocked: "This entry has no hazard class (it is a “see” reference or not regulated). Look up the entry it points to." });
  if (item.forbidden) return plan({ blocked: afman ? "Forbidden for air transport (Table A4.1)." : "Forbidden for transportation (§ 172.101 column 3)." });
  if (!afman && air && item.airForbidden) return plan({ blocked: "Forbidden on both passenger and cargo aircraft (§ 172.101 columns 9A and 9B). Ship by ground." });

  // ---------- lithium cells and batteries (§ 173.185 / AFMAN A3.3.9.2, A13.7–A13.9) ----------
  const li = lithiumEntry(item)
    ? lithiumPlan(item, pkg, { regKey, mode, kg: quantity?.dim === "mass" ? quantity.base : undefined, container })
    : null;
  if (li?.blocked) return plan({ blocked: li.blocked, lithium: li });

  // ---------- vehicles, engines, machinery, battery-powered equipment ----------
  if (state === "article") {
    const a = articleRules(item, pkg, { regKey, mode });
    return plan({
      article: a,
      packaging: a.steps,
      warnings: [...warnings, ...a.warnings],
      notes: [...notes, ...a.notes],
    });
  }

  // ---------- limited quantity ----------
  const lqCheck = limitedQuantityCheck(item, pkg, { regKey, mode });
  let lq = null;
  if (pkg.limitedQuantity) {
    const { card } = lqCheck;
    if (lqCheck.status === "no") {
      warnings.push(`Not eligible as a limited quantity: ${card.summary} The suggestions below are for a fully regulated package.`);
      lq = { ...card, applies: false };
    } else if (lqCheck.status === "over") {
      warnings.push(...lqCheck.problems);
      lq = { ...card, applies: false };
    } else {
      lq = { ...card, applies: true };
      if (card.status === "check") notes.push(`Limited quantity: ${card.summary}`);
    }
  }
  const isLq = Boolean(lq?.applies);

  // ---------- aircraft limits (49 CFR column 9) ----------
  let cao = Boolean(item.cargoOnly) && air;
  if (!afman && air && !isLq) {
    if (mode === "airPax" && item.raw.qtyPassenger === "Forbidden") {
      warnings.push("Forbidden on passenger aircraft (column 9A). Ship on cargo aircraft only, with the Cargo Aircraft Only label.");
      cao = true;
    }
    const paxOver = item.raw.qtyPassenger !== "Forbidden" && exceeds(item.raw.qtyPassenger, quantity, "outer");
    const caoOver = exceeds(item.raw.qtyCargo, quantity, "outer");
    if (caoOver) warnings.push(`${quantity.text} exceeds the cargo aircraft limit of ${caoOver} per package (column 9B). Split it into more packages.`);
    else if (paxOver) {
      cao = true;
      if (mode === "airPax") warnings.push(`${quantity.text} exceeds the passenger aircraft limit of ${paxOver} per package (column 9A): ship on cargo aircraft only, or split it into smaller packages.`);
      else notes.push(`Over the passenger aircraft limit of ${paxOver}, so the package needs the Cargo Aircraft Only label.`);
    }
  }
  if (afman && item.cargoOnly && mode === "airPax")
    warnings.push("This entry is Cargo Aircraft Only (special provision P1–P4). It can't go on a passenger aircraft.");

  // ---------- packaging ----------
  const pg = item.pg;
  const requiresPgII = afman && pg === "III" &&
    [item.hazardClass, ...(item.subsidiaryHazards || [])].some(
      (hazard) => ["4.1", "4.2", "4.3", "5.1", "8"].includes(division(hazard))
    );
  const packagingPg = requiresPgII ? "II" : pg;
  const perf = PERFORMANCE[packagingPg];
  if (afman) {
    packaging.push({
      text: `Pack according to packing paragraph ${(item.raw.PackingPara || "").replace(/\.$/, "") || "— (none listed)"}: it sets the authorized inner and outer packagings and the quantity limits.`,
      cite: "AFMAN 24-604, Attachments 5–13 or 27",
    });
  } else {
    const nb = item.raw.pkgNonBulk;
    if (/^\d+[a-z]?$/.test(nb)) packaging.push({ text: `Authorized non-bulk packagings are in § 173.${nb}.`, cite: "§ 172.101 column 8B" });
    if (/^\d+[a-z]?$/.test(item.raw.pkgExceptions) && !isLq)
      notes.push(`Packaging exceptions (including limited quantity) are in § 173.${item.raw.pkgExceptions}.`);
  }

  if (requiresPgII && !isLq) {
    packaging.push({
      text: "For this PG III material, use packaging meeting PG II performance because of its primary or subsidiary hazard.",
      cite: "AFMAN 24-604, A3.1.9",
    });
  }

  if (cylinder) {
    packaging.push({
      text: "Use a DOT- or UN-specification cylinder authorized for this gas, filled no higher than its marked service pressure, with the valve protected by a cap, collar or a strong outer packaging.",
      cite: afman ? "AFMAN 24-604 packing paragraph" : "§ 173.301",
    });
  } else if (isLq) {
    packaging.push({
      text: `Combination packaging: inner receptacles in a strong outer packaging (it doesn't need to be UN-specification), no more than 30 kg (66 lb) gross${air ? ", and able to pass a 1.2 m drop and 3 m stacking test" : ""}.`,
      cite: afman ? "AFMAN 24-604, A19.3" : air ? "§ 173.27(f)(2)" : "§§ 173.150–173.155",
    });
  } else if (single) {
    packaging.push({
      text: `Single packaging: ${container.name.toLowerCase()} (${container.code}), UN-specification${perf ? ` and tested to performance level ${perf} or better (PG ${packagingPg})` : ""}${liquid ? ", rated for liquids at a specific gravity and test pressure that cover this material" : ""}. Check that ${afman ? "the packing paragraph" : "the § 173 section"} authorizes this single packaging for this material${air ? " — by air many liquids are limited to combination packagings or to smaller single packagings" : ""}.`,
      cite: afman ? "AFMAN 24-604 packing paragraph" : "§§ 173.24, 178.503",
    });
    if (container.material === "plastic" && container.shape !== "bag")
      notes.push("Plastic drums and jerricans have a limited service life for hazardous materials (generally 5 years from the month of manufacture) unless approved otherwise.");
    if (container.shape === "bag") {
      packaging.push({
        text: `Bags are for solids only. Check that ${afman ? "the packing paragraph" : "the § 173 section"} authorizes this bag type for the material: many allow bags only for PG II and III, and some only sift-proof (5H2, 5H4, 5L2, 5M1) or water-resistant (5H3, 5L3, 5M2) bags.`,
        cite: afman ? "AFMAN 24-604 packing paragraph" : `${container.spec}; e.g. §§ 173.212, 173.213`,
      });
      if (pg === "I") warnings.push("Bags are rarely authorized for Packing Group I. Check the packing requirements before using a bag.");
      if (container.bag === "plain" && /^4\.3|^5\.1/.test(div || ""))
        warnings.push("A bag without a liner or coating isn't sift-proof or water resistant: dangerous-when-wet and oxidizing solids usually need a sift-proof or water-resistant bag.");
    }
    if (container.code.startsWith("6"))
      notes.push(`Composite packaging (${container.code}): the inner receptacle and outer packaging form one unit and are tested and marked as one (${container.spec}).`);
    if (classNum(item.hazardClass) === "1") notes.push("Explosives need an approved classification (EX number or DoD hazard classification) and the packaging named in it.");
  } else {
    packaging.push({
      text: `Combination packaging: inner receptacles${liquid ? " (closures up)" : ""} cushioned inside a UN-specification ${container.name.toLowerCase().replace(" (outer)", "")} (${container.code})${perf ? ` tested to performance level ${perf} or better (PG ${packagingPg})` : ""}.`,
      cite: afman ? "AFMAN 24-604 packing paragraph; DAF Form 7507 checklist §4" : "§§ 173.24, 178.503",
    });
    if (classNum(item.hazardClass) === "1") notes.push("Explosives need an approved classification (EX number or DoD hazard classification) and the packaging named in it.");
    innerRules({ item, pkg, inner: innerOf({ ...pkg, state }), quantity, liquid, air, afman, mode, regKey, packaging, warnings, notes });
  }
  if (liquid && single) {
    packaging.push({
      text: air
        ? `Fill leaving enough ullage for temperature changes, close the bungs tight${afman ? "" : " and make sure the packaging and closures withstand the pressure differential in § 173.27(c)"}.`
        : "Fill leaving enough ullage that the drum isn't liquid-full at 55 °C, and close the bungs tight.",
      cite: afman ? "AFMAN 24-604 packing paragraph" : air ? "§§ 173.24a(b), 173.27(c)" : "§ 173.24a(b)",
    });
  } else if (liquid && !cylinder) {
    if (air)
      packaging.push({
        text: afman
          ? "Inner receptacles containing liquids must meet the “air eligible” test pressure requirements, with secondary closures (tape or wire) and receptacles upright. Use absorbent material per Attachment 20 or the packaging directive."
          : "Inner receptacles and closures must withstand the pressure differential set in § 173.27(c), closures secured with a secondary means (tape, wire, heat seal), and enough absorbent where required.",
        cite: afman ? "AFMAN 24-604, A3.1.7 and Attachment 20" : "§ 173.27(c)–(e)",
      });
    else packaging.push({ text: "Pack receptacles upright with closures tight and enough cushioning to stop movement; leave ullage so they don't leak from expansion.", cite: "§ 173.24(b), 173.24a" });
  }
  if (quantity)
    packaging.push({
      text: `Net quantity in this package: ${quantity.text}${!single && num(pkg.inners) > 1 ? ` (${num(pkg.inners)} × ${pkg.innerQty} ${pkg.unit})` : ""}.`,
      cite: "",
    });

  // ---------- markings ----------
  const tech = technicalNameRequired(item, regKey);
  const techName = pkg.technicalName.trim();
  const psn = `${item.name}${techName ? ` (${techName})` : tech ? " (technical name)" : ""}`;
  marks.push({
    key: "psn",
    text: `${pkg.rq ? "RQ " : ""}${item.un} ${psn}`,
    detail: `Proper shipping name and ID number${tech ? ", with the technical name in parentheses" : ""}${pkg.rq ? ", with “RQ” for a reportable quantity of a hazardous substance" : ""}.`,
    cite: MARK || (pkg.rq ? "§§ 172.301(a), 172.324" : "§ 172.301(a)"),
  });
  if (tech && !techName) warnings.push("This entry needs a technical name in parentheses after the shipping name: fill in the Technical name field.");
  marks.push({ key: "address", text: "Shipper and consignee name and address", detail: "Name and address of the consignor (shipper) and consignee.", cite: MARK || "§ 172.301(d)" });
  if (cylinder) {
    marks.push({ key: "spec", text: "Cylinder specification marking (stamped)", detail: "The DOT/UN specification, service pressure and retest date stamped on the cylinder shoulder.", cite: afman ? MARK : "§§ 178.35, 180.213" });
  } else if (!isLq) {
    // liquids in single packagings: specific gravity / test pressure (kPa); otherwise gross mass (kg) / S
    const specText = single && liquid ? `${container.code}/${perf || "X"}1.2/150/yy/USA/…` : `${container.code}/${perf || "X"}30/S/yy/USA/…`;
    marks.push({
      key: "spec",
      text: specText,
      detail: `UN specification marking, printed or embossed by the manufacturer${perf ? `: “${perf}” or a higher performance level for PG ${packagingPg}` : ""}${
        single && liquid ? ", then the specific gravity and test pressure it is rated for" : ", then the maximum gross mass and “S”"
      } (the numbers here are examples). Don't add or alter it.`,
      cite: afman ? MARK : "§ 178.503",
    });
  }
  if (liquid && !single) {
    marks.push({ key: "arrows", text: "Orientation arrows (↑↑) on two opposite sides", detail: "Package orientation marking on two opposite vertical sides, arrows pointing up.", cite: MARK || "§ 172.312" });
    if (afman && !isLq) marks.push({ key: "airEligible", text: "AIR ELIGIBLE", detail: "“AIR ELIGIBLE” marking (or symbol) for combination packages containing liquids.", cite: MARK });
  }
  if (isLq) {
    marks.push({
      key: "lq",
      text: air ? "Limited quantity mark with “Y”" : "Limited quantity mark",
      detail: air ? "Limited quantity “Y” mark (black top and bottom, white centre with a black Y): shows the package meets the air limited quantity rules." : "Limited quantity mark: black top and bottom triangles with a white centre.",
      cite: afman ? "AFMAN 24-604, A14.3.12 and Figure A14.5" : air ? "§ 172.315(b)" : "§ 172.315(a)",
    });
  }
  const zone = inhalationZone(item);
  if (zone && (div === "2.3" || div === "6.1"))
    marks.push({ key: "inhalation", text: "INHALATION HAZARD", detail: `“INHALATION HAZARD” marking (zone ${zone}), unless the words are already on the label.`, cite: MARK || "§ 172.313(a)" });
  if (air && (div === "5.2" || (div === "4.1" && /SELF-REACTIVE/i.test(item.name))))
    marks.push({ key: "heat", text: "KEEP AWAY FROM HEAT", detail: "Keep Away From Heat handling mark for organic peroxides and self-reactive substances by air.", cite: MARK || "§ 172.317" });
  if (["UN3090", "UN3091", "UN3480", "UN3481"].includes(item.un))
    notes.push(afman
      ? "Check the packing paragraph for the Class 9 lithium battery label and A14.4.8.5 for the excepted lithium battery mark and its equipment exceptions."
      : "Lithium batteries have their own marking and labeling rules (Class 9 lithium battery label, lithium battery mark in some cases). Check the packing instruction.");

  // ---------- labels ----------
  const labelsNeeded = !(isLq && !air);
  if (!labelsNeeded) {
    notes.push("Limited quantities by highway or rail don't need hazard labels (§ 173.150(b)).");
  } else {
    hazardLabels(item, regKey).forEach((code, i) =>
      labels.push({
        key: `hazard-${code}`,
        code,
        primary: i === 0,
        text: `${i === 0 ? "Primary" : "Subsidiary"} hazard label: ${code}`,
        cite: LABEL || "§§ 172.400, 172.402",
      })
    );
    if (cls === "7") notes.push("Class 7: the label is Radioactive White-I, Yellow-II or Yellow-III depending on surface radiation level and transport index, and needs the contents, activity and TI entered.");
    if (cls === "1") notes.push(`Class 1: the label shows the division and compatibility group (${item.hazardClass}).`);
  }
  if (cao) labels.push({ key: "cao", code: "CAO", text: "Cargo Aircraft Only label", cite: LABEL || "§ 172.402(c)" });
  if (labels.length)
    notes.push(
      `Put the labels on the same side as, and near, the shipping name marking; subsidiary labels next to the primary label${
        cylinder ? ". On a cylinder they can go on the shoulder" : ""
      }.${afman ? "" : " (§ 172.406)"}`
    );

  notes.push(
    "Different hazardous materials can share one outer packaging only when the rules allow it (they must not react with each other); check the packing paragraph and the Compatibility page."
  );

  // not ticked: say whether this UN number and quantity would qualify
  const lqSuggestion = !pkg.limitedQuantity && lqCheck.status !== "no" ? lqCheck : null;
  if (li) return lithiumOverrides(plan({ lq: null, cao, lqSuggestion: null, fedex: fedexFor(false) }), li, { afman, container, LABEL });
  return plan({ lq, cao, lqSuggestion, fedex: fedexFor(isLq) });
}

/**
 * Lithium cells and batteries replace the general packaging, marking and labeling with
 * § 173.185 / AFMAN A3.3.9.2, A13.7–A13.9 (see utils/lithium.js).
 */
function lithiumOverrides(p, li, { afman, container, LABEL }) {
  const keepQty = p.packaging.filter((x) => /^Net quantity/.test(x.text));
  const excepted = li.status === "excepted";
  // marks: excepted packages carry only the lithium marks; otherwise name, address, spec mark
  const general = excepted ? [] : p.marks.filter((m) => ["psn", "address"].includes(m.key));
  if (!excepted && li.spec && container.kind !== "article") {
    const perf = li.spec === "PG I" ? "X" : "Y";
    general.push({
      key: "spec",
      text: `${container.code}/${perf}30/S/yy/USA/…`,
      detail: `UN specification marking showing ${li.spec === "PG I" ? "Packing Group I (X)" : "Packing Group II (Y) or better"}; the numbers here are examples.`,
      cite: afman ? "AFMAN 24-604, Attachment 14" : "§ 178.503",
    });
  }
  // labels: none, or the Class 9 lithium battery label (+ CAO)
  let labels = [];
  if (li.labels === "lithium") {
    labels.push({ key: "hazard-9L", code: "9L", primary: true, text: "Class 9 lithium battery label", cite: afman ? "AFMAN 24-604, Attachment 15; special provision 422" : "§ 172.447; special provision 422" });
    if (p.cao || li.cao) labels.push({ key: "cao", code: "CAO", text: "Cargo Aircraft Only label", cite: LABEL || "§ 172.402(c)" });
  }
  return {
    ...p,
    lithium: li,
    cao: labels.some((l) => l.code === "CAO"),
    packaging: [...li.packaging, ...keepQty],
    marks: [...general, ...li.marks],
    labels,
    warnings: [...p.warnings.filter((w) => !/limited quantity/i.test(w)), ...li.warnings],
    notes: li.notes,
  };
}

/** What the inner packagings of a combination packaging need, by type. */
function innerRules({ item, pkg, inner, quantity, liquid, air, afman, mode, regKey, packaging, warnings, notes }) {
  const div = division(item.hazardClass);
  const cls = classNum(item.hazardClass);
  const breakable = inner.air === "breakable";
  packaging.push({
    text: `Inner packagings: ${inner.name.toLowerCase()}${num(pkg.inners) > 1 ? `, ${num(pkg.inners)} of them` : ""}. Pack, secure and cushion them so they can't break, leak or shift; the cushioning must not react with the contents or lose its protection if they leak.${liquid ? " Closures upright." : ""}`,
    cite: afman ? "AFMAN 24-604 packing paragraph" : liquid ? "§ 173.24a(a)(1), (a)(3)" : "§ 173.24a(a)(3)",
  });
  if (inner.material === "glass")
    notes.push(
      `${inner.name}: breakable. Use enough cushioning to stop it touching the outer packaging or other inners${cls === "8" ? "; a corrosive in a bottle packed with other hazardous materials must be further packed in a securely closed inner receptacle (§ 173.24a(c)(1)(iii))" : ""}.`
    );
  if (inner.material === "plastic")
    notes.push(`Plastic inner packagings must be compatible with the material and not permeable enough to create a hazard${afman ? "" : " (§ 173.24(e)(3))"}.`);
  if (inner.material === "metal" && (cls === "8" || div === "5.1"))
    notes.push("Metal inner packagings: make sure the metal isn't attacked by the material (no significant chemical or galvanic reaction, § 173.24(e)(2)).");
  if (!liquid && (pkg.inner === "paperBag" || pkg.inner === "plasticBag") && (div === "4.3" || div === "4.2"))
    notes.push("Bag inner packagings for dangerous-when-wet or spontaneously combustible solids must be sift-proof and kept dry; check the packing requirements.");

  if (!air || afman) {
    if (afman && breakable && liquid)
      notes.push("Glass or earthenware inner receptacles for liquids by air: the packing paragraph sets their maximum size, usually smaller than for metal or plastic.");
    return;
  }
  // 49 CFR / IATA by air
  if (liquid && item.pg === "I" && (["3", "4", "8"].includes(cls) || div === "5.1" || div === "6.1"))
    packaging.push({
      text: "PG I liquid by air: put each inner packaging in a rigid, leakproof receptacle or intermediate packaging with enough absorbent material to take its entire contents, then in the outer packaging.",
      cite: `§ 173.27(e)${regKey === "iata" ? " (49 CFR reference)" : ""}`,
    });
  const limit = airInnerLimit(item, mode, inner);
  if (limit) {
    const table = mode === "airPax" ? "Table 1" : "Table 2";
    notes.push(
      `Largest ${breakable ? "glass, earthenware or fiber" : "metal or plastic"} inner packaging by ${mode === "airPax" ? "passenger" : "cargo"} aircraft for this entry: ${limit.text} (§ 173.27(f) ${table}${regKey === "iata" ? "; 49 CFR reference" : ""}).`
    );
    const per = quantity && num(pkg.innerQty) && UNITS[pkg.unit];
    if (per && ((limit.unit === "L" && per.dim === "volume") || (limit.unit === "kg" && per.dim === "mass"))) {
      const each = num(pkg.innerQty) * per.toBase;
      if (each > limit.value + 1e-9)
        warnings.push(
          `Each ${inner.name.toLowerCase()} holds ${+each.toFixed(3)} ${limit.unit}: over the ${limit.text} allowed for this inner packaging type by ${mode === "airPax" ? "passenger" : "cargo"} aircraft (§ 173.27(f) ${table}). Use smaller inners${breakable ? " or metal/plastic ones" : ""}.`
        );
    }
  }
}

// ---------- to the shipper's declaration ----------

/** Net quantity per package as entered (inner quantity × inners, or the single packaging's contents). */
const perPackage = (pkg, single) => {
  const q = num(pkg.innerQty);
  if (!q) return "";
  return String(+(q * (single ? 1 : num(pkg.inners) || 1)).toFixed(3));
};

/**
 * Declaration lines for the packages in the guide. Packages that can't be shipped
 * (forbidden, no hazard class) are left out and returned in `skipped`.
 */
export function declarationLines(packages, items, { regKey, mode }) {
  const lines = [];
  const skipped = [];
  packages.forEach((pkg) => {
    const item = items[pkg.id];
    if (!item) return;
    const plan = packagingPlan(item, pkg, { regKey, mode });
    if (plan.blocked) {
      skipped.push({ item, reason: plan.blocked });
      return;
    }
    if (plan.lithium?.noShippingPaper) {
      skipped.push({ item, reason: "Excepted lithium batteries: no shipping papers or Shipper's Declaration needed (§ 173.185(c) / AFMAN A3.3.9.2.3)" });
      return;
    }
    lines.push({
      ...newLine(item, regKey),
      technicalName: pkg.technicalName || "",
      packages: String(num(pkg.count) || 1),
      // an article goes on the declaration as what it is ("808 Generator"), not as a packaging
      packageType: plan.article ? (pkg.description || "").trim() || plan.container.declarationType : plan.container.declarationType,
      article: Boolean(plan.article),
      // fuel, batteries … for Additional Handling Information
      ...(plan.article ? { details: Object.fromEntries(ARTICLE_DETAIL_KEYS.map((k) => [k, pkg[k] ?? ""])) } : {}),
      quantity: perPackage(pkg, plan.single),
      unit: pkg.unit,
      netExplosive: pkg.netExplosive || "",
      rq: Boolean(pkg.rq),
      limitedQuantity: Boolean(plan.lq?.applies),
    });
  });
  return { lines, skipped };
}

/**
 * The declaration with the guide's packages on it: lines replaced (or added), the
 * mode carried over, and "Radioactive" ticked for Class 7. Everything else the user
 * already entered (shipper, consignee, signatory …) is kept.
 */
export function withPackages(decl, packages, items, { regKey, mode, replace = true, fedex = false }) {
  const { lines, skipped } = declarationLines(packages, items, { regKey, mode });
  const all = replace ? lines : [...decl.lines, ...lines];
  const radioactive = all.some((l) => classNum(items[l.id]?.hazardClass) === "7");
  return {
    // an empty Additional Handling Information is filled from the items again
    decl: { ...decl, mode, lines: all, radioactive: decl.radioactive || radioactive, fedex: Boolean(decl.fedex || fedex), additionalInfo: decl.additionalInfo || undefined },
    added: lines.length,
    skipped,
  };
}
