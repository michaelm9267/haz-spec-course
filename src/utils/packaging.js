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

import { MSL_MARK, identMark } from "./milstd129";
import { CRYO_CARTS, cryoCartRules, isLoxLin } from "./cryoCart";
import { cartGasOk, gasCartRules } from "./gasCart";
import { inhalationZone, newLine, technicalNameRequired, UNITS, parseLimit, properName, psnUnchosen, PSN_CITE } from "./declaration";
import { afmanExceptedQuantity, afmanLimitedQuantity, cfrExceptedQuantity, cfrLimitedQuantity, division, physicalState } from "./quantities";
import { fedexChecks, fedexService } from "./fedex";
import { ARTICLE_DETAIL_KEYS, articleKind, articleMarking, articleRules, defaultArticle } from "./articles";
import { lithiumEntry, lithiumPlan } from "./lithium";
import PACKAGING_CODES from "../data-file/cfr/packaging-codes.json";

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

  cyl: { declarationType: "Cylinder", code: "", name: "Cylinder on its own (valve cap, collar or guard)", kind: "single", shape: "cylinder", material: "steel", states: ["gas"], spec: "§§ 178.35–178.68" },
  // one or more cylinders in a box or crate built for them: the box is either the outer
  // packaging (valve protection / cylinders that need one) or an overpack (see CYLINDER_BOX_ROLES)
  cylWood: { declarationType: "Wooden box", code: "", name: "Cylinders in a wooden box or crate", kind: "single", shape: "box", material: "wood", states: ["gas"], cylinders: true },
  cylFiber: { declarationType: "Fiberboard box", code: "", name: "Cylinders in a fiberboard box", kind: "single", shape: "box", material: "fiberboard", states: ["gas"], cylinders: true },
  // liquid oxygen or nitrogen in an A6.11.2 cart, trailer or tank (AFMAN only): see utils/cryoCart.js
  // compressed gas cylinders mounted on a servicing cart or trailer (AFMAN A3.3.2.13): see utils/gasCart.js
  gasCart: { declarationType: "Cylinders mounted on a cart", code: "", name: "Cylinders mounted on a servicing cart or trailer (A3.3.2.13)", kind: "single", shape: "gasCart", material: "steel", states: ["gas"], gasCart: true },
  cryoCart: { declarationType: "Cryogenic container", code: "", name: "LOX/LIN cart, trailer or tank (A6.11.2)", kind: "single", shape: "cart", material: "steel", states: ["gas"], cryo: true },

  // articles (vehicles, engines, machinery, equipment): see ARTICLES below
  unpacked: { declarationType: "Unpackaged", code: "", name: "Unpackaged (on its own wheels, skids or frame)", kind: "article", shape: "article", material: "steel", states: ["article"] },
  pallet: { declarationType: "On a pallet", code: "", name: "Secured on a pallet or skid", kind: "article", shape: "article", material: "steel", states: ["article"] },
  crate: { declarationType: "Strong outer packaging (crate)", code: "", name: "In a strong, rigid outer packaging (crate or box)", kind: "article", shape: "box", material: "wood", states: ["article"] },
};

// ---------- cylinders in a box ----------
// The specification is stamped on the cylinder shoulder. AFMAN A3.3.2.7 / 49 CFR § 173.301(a)
// require these to travel in a strong outer packaging.
export const CYLINDER_SPECS = [
  { value: "DOT 3AA", label: "DOT 3AA (steel, most common)" },
  { value: "DOT 3A", label: "DOT 3A (steel)" },
  { value: "DOT 3AL", label: "DOT 3AL (aluminum)" },
  { value: "DOT 3AX/3AAX", label: "DOT 3AX / 3AAX (tube trailers, large)" },
  { value: "DOT 3E", label: "DOT 3E (small seamless)", outer: true },
  { value: "DOT 3HT", label: "DOT 3HT (aircraft, thin wall)", outer: true },
  { value: "DOT 39", label: "DOT 39 (non-refillable)", outer: true },
  { value: "DOT 2P/2Q", label: "DOT 2P / 2Q (inner metal receptacle)", outer: true },
  { value: "DOT 4BA", label: "DOT 4BA (welded; spherical type needs outer packaging)" },
  { value: "DOT 4B/4BW/4E", label: "DOT 4B / 4BW / 4E (welded or brazed)" },
  { value: "DOT 4D/4DA/4DS", label: "DOT 4D / 4DA / 4DS (spherical)", outer: true },
  { value: "UN", label: "UN pressure receptacle (ISO 9809, 7866 …)" },
  { value: "SP", label: "DOT special permit (DOT-SP) cylinder" },
];
export const cylinderNeedsOuter = (spec) => Boolean(CYLINDER_SPECS.find((c) => c.value === spec)?.outer);

export const CYLINDER_BOX_ROLES = {
  outer: "The box is the package: it protects the valves (no caps or guards) or the cylinder spec needs an outer packaging",
  overpack: "Overpack: each cylinder is ready to ship on its own (valve cap or guard on); the box holds them together for handling",
};

/** Is this a gas package of cylinders in a box, and what the box does ("outer", "overpack" or "" = not said). */
export function cylinderBox(pkg) {
  const c = CONTAINERS[pkg.container];
  if (pkg.state !== "gas" || !c?.cylinders) return null;
  const forcedOuter = cylinderNeedsOuter(pkg.cylSpec);
  return {
    perBox: Math.max(1, Math.floor(num(pkg.cylPerBox)) || 1),
    spec: pkg.cylSpec || "",
    forcedOuter,
    role: forcedOuter ? "outer" : CYLINDER_BOX_ROLES[pkg.cylRole] ? pkg.cylRole : "",
  };
}

/** "Overpack Used" for the declaration's quantity and type of packing (AFMAN Table A17.1 Key 16.1.6). */
export const overpackText = (boxes) => (boxes > 1 ? `${boxes} Overpacks Used` : "Overpack Used");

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

/**
 * Container ids that suit a physical state, combination packagings first. The LOX/LIN cart is
 * offered only for liquid oxygen or nitrogen under AFMAN (pass the item and regKey).
 */
export const containersFor = (state, { item, regKey } = {}) =>
  Object.keys(CONTAINERS).filter(
    (k) =>
      CONTAINERS[k].states.includes(state) &&
      (!CONTAINERS[k].cryo || (regKey === "afman" && isLoxLin(item))) &&
      (!CONTAINERS[k].gasCart || (regKey === "afman" && cartGasOk(item)))
  );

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
    psn: "",
    technicalName: "",
    rq: false,
    limitedQuantity: false,
    exceptedQuantity: false,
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
// ---------- MIL-STD-129R (DoD shipments: AFMAN) ----------

const FP_LIMIT_C = 60;

/**
 * "FP: …°F" (or °C) for a flammable liquid (flash point 60 °C / 140 °F or below), drawn under the
 * UN number and shipping name: on every unit
 * pack and intermediate and exterior container, on the identification-marked side.
 */
export function flashPointMark(item, pkg, regKey) {
  const flammable = hazardLabels(item, regKey).includes("3");
  if (!flammable) return null;
  const raw = String(pkg.flashPoint ?? "").trim();
  const unit = pkg.flashUnit === "C" ? "C" : "F";
  const value = parseFloat(raw);
  const c = unit === "F" ? ((value - 32) * 5) / 9 : value;
  if (raw && Number.isFinite(value) && c > FP_LIMIT_C) return null;
  const mark = {
    key: "flashPoint",
    text: raw && Number.isFinite(value) ? `FP: ${raw}°${unit}` : `FP: __°${unit}`,
    detail:
      "The flash point (FP), followed by C or F, with the UN number and shipping name on the identification-marked side of every unit pack and intermediate and exterior container of a flammable liquid (flash point 60 °C / 140 °F or below).",
    cite: "MIL-STD-129R, 5.13.7",
  };
  return { mark, warning: raw && Number.isFinite(value) ? null : "Enter the flash point (SDS Section 9) for the FP marking (MIL-STD-129R 5.13.7)." };
}

/**
 * Materials whose packaging isn't UN specification packaging, so the package carries no
 * UN specification mark: AFMAN A3.1.1.1 (and A14.2); 49 CFR the § 173 section for each.
 */
export function specExempt(item) {
  const why = (what, afmanCite, cfrCite) => ({
    afman: `No UN specification mark: ${what} is exempt from UN specification packaging (AFMAN 24-604, ${afmanCite}, A14.2). Pack it as the packing paragraph says.`,
    cfr: `No UN specification mark: ${what} doesn't go in UN specification packaging (${cfrCite}).`,
  });
  if (classNum(item.hazardClass) === "7") return why("radioactive material", "A3.1.1.1.2", "§§ 173.410–173.476: Type A, Type B or industrial packages, marked per § 172.310");
  if (item.un === "UN1845") return why("dry ice", "A3.1.1.1.3", "§ 173.217");
  if (item.un === "UN2807") return why("magnetized material", "A3.1.1.1.4", "§ 173.21(d)");
  if (item.un === "UN3373") return why("Biological substance, Category B", "A3.1.1.1.9", "§ 173.199");
  return null;
}

/** Radioactive material in an excepted package (limited quantity, instruments, articles, empty packaging). */
const RAD_EXCEPTED = ["UN2908", "UN2909", "UN2910", "UN2911"];

/**
 * The hazard labels a package gets once the container- and class-specific exceptions are
 * applied (AFMAN Attachment 15 / 49 CFR 172.400–172.402). Returns { codes, notes }.
 */
export function packageLabels(item, regKey) {
  const afman = regKey === "afman";
  const notes = [];
  let codes = hazardLabels(item, regKey);
  if (item.un === "UN3373") {
    notes.push(
      afman
        ? "Biological substance, Category B: no hazard label. The package carries the UN3373 diamond mark and “BIOLOGICAL SUBSTANCE, CATEGORY B” instead (A3.3.6.2.4, A14.4.5.3; only Category A gets the INFECTIOUS SUBSTANCE label, A15.4.5.4)."
        : "Biological substance, Category B: no hazard label. The package carries the UN3373 diamond mark and “Biological substance, Category B” instead (§ 173.199)."
    );
    return { codes: [], notes };
  }
  if (RAD_EXCEPTED.includes(item.un)) {
    notes.push(
      afman
        ? "Radioactive material in an excepted package: no RADIOACTIVE label (A15.4.8.2). The shipping name marking gives the “Radioactive Material, Excepted Package” marking (A14.4.6.2.1)."
        : "Radioactive material in an excepted package: excepted from labeling; the UN number is still marked (§§ 173.421–173.428)."
    );
    return { codes: [], notes };
  }
  if (afman && item.un === "UN2807") {
    // A15.3.3: the Magnetized Material label, and no Class 9 label with it
    notes.push("Magnetized material: the “Magnetized Material” label replaces the Class 9 label (A15.3.3). Put it on any marking board too when the package isn't visible.");
    return { codes: ["MAG"], notes };
  }
  if (afman && ["UN1072", "UN1073"].includes(item.un))
    notes.push("Oxygen: an “OXYGEN” label may replace the OXIDIZER label, or replace both the NONFLAMMABLE GAS and OXIDIZER labels (A15.4.2.1).");
  if (afman && division(item.hazardClass) === "4.2" && codes.includes("4.1")) {
    codes = codes.filter((c) => c !== "4.1");
    notes.push("No Division 4.1 subsidiary label: it isn't required on a package bearing a Division 4.2 label (A15.4.4).");
  }
  if (afman && classNum(item.hazardClass) === "8" && codes.includes("6.1"))
    notes.push("The Division 6.1 subsidiary label may be left off if the material's toxicity comes only from corrosive destruction of tissue, not systemic poisoning (A15.4.7.3).");
  return { codes, notes };
}

/**
 * Marks that depend on the hazard class or the entry, beyond the general marks:
 * AFMAN A14.4 (Class 1, 2, 5, 6, 7, 8, 9) / 49 CFR §§ 172.310, 172.320, 173.199, 173.217.
 */
function classMarks({ item, pkg, afman, cls, div, container, single, cylinder, marks, notes }) {
  const A = (p) => `AFMAN 24-604, ${p}`;
  const name = (item.name || "").toUpperCase();
  if (cls === "1")
    marks.push({
      key: "ex",
      text: "EX-__________",
      detail: afman
        ? "The EX number or National Stock Number (as listed in the Joint Hazard Classification System) for each explosive. Not needed with an interim hazard classification, or where § 173.56 doesn't require it (A14.4.1.2)."
        : "The EX number (or the product code or NSN its approval allows) for each explosive, unless a § 172.320 exception applies.",
      cite: afman ? A("A14.4.1.2") : "§ 172.320",
    });
  if (cls === "7") {
    if (RAD_EXCEPTED.includes(item.un)) {
      // the shipping name marking already reads "RADIOACTIVE MATERIAL, EXCEPTED PACKAGE…" (A14.4.6.2.1)
      if (afman) notes.push("For a limited quantity under A11.5.4 the shipping name can be left off if the UN number is marked within a diamond (A14.4.6.2.2).");
    } else {
      const type = /TYPE B\(U\)/.test(name) ? "TYPE B(U)" : /TYPE B\(M\)/.test(name) ? "TYPE B(M)" : /TYPE C/.test(name) ? "TYPE C" : /TYPE A/.test(name) ? "TYPE A" : /LSA|LOW SPECIFIC|SCO|SURFACE CONTAMINATED/.test(name) ? "TYPE IP-_" : "TYPE __";
      marks.push({
        key: "radType",
        text: type,
        draw: `${type} · USA`,
        detail: `“${type}” (only on a package that meets that type), the country code “USA”, and the manufacturer's name or the approval certificate's identification${
          /TYPE B/.test(type) ? "; on Type B packages also the design identification mark, the serial number and the trefoil radiation symbol" : ""
        }. A package over 50 kg (110 lb) also shows its gross weight. Characters at least 12 mm high (6 mm on packages of 30 L or 30 kg or less).`,
        cite: afman ? A("A14.4.6") : "§ 172.310",
      });
    }
  }
  if (item.un === "UN3373") {
    marks.push({
      key: "bioB",
      text: "UN3373 in a diamond",
      detail: "“UN3373” inside a square-on-point border at least 50 mm (2 in) a side, border line at least 2 mm, characters at least 6 mm high, on a contrasting background; next to it the words “BIOLOGICAL SUBSTANCE, CATEGORY B” (at least 6 mm high).",
      cite: afman ? A("A3.3.6.2.4, A14.4.5.3") : "§ 173.199",
    });
  }
  if (afman && (item.un === "UN3373" || /^INFECTIOUS SUBSTANCE/.test(name) || item.un === "UN3549"))
    marks.push({
      key: "responsible",
      text: "Responsible person: name and phone",
      draw: "RESPONSIBLE: NAME / PHONE",
      detail: "The name and telephone number of a person responsible for the shipment, durable and legible on the outside of the package.",
      cite: A(item.un === "UN3373" ? "A14.4.5.4" : "A14.4.5.2.2"),
    });
  if (item.un === "UN1845")
    marks.push({
      key: "dryIce",
      text: "Net mass of dry ice: __ kg",
      draw: "DRY ICE NET __ kg",
      detail: "The net mass of the dry ice in kilograms, with the shipping name (“DRY ICE” or “CARBON DIOXIDE, SOLID”) and UN1845. The packaging must let the carbon dioxide gas escape.",
      cite: afman ? A("A14.4.8.4, A15.4.8.3") : "§ 173.217",
    });
  if (!afman) return;
  if (item.un === "UN3316") {
    const kit = /FIRST AID/.test(name) ? "FIRST AID KITS" : "CHEMICAL KITS";
    marks.push({ key: "kit", text: kit, detail: `“${kit}” on the outer container of kits prepared per A12.6.`, cite: A("A14.4.7.1") });
    notes.push("Label the kit with the primary and subsidiary hazard label of each hazard inside it (A15.4.7.2).");
  }
  if (div === "6.1" && single && (container.material === "plastic" || /^6HH/.test(container.code || "")))
    marks.push({
      key: "poison",
      text: "POISON",
      detail: "“POISON” or “TOXIC”, at least 6.3 mm (¼ in) high, permanently marked (embossed or other durable means) on the outside of the plastic packaging, within 15 cm (6 in) of the closure.",
      cite: A("A14.4.5.1"),
    });
  if (item.un === "UN1950" && !cylinder)
    marks.push({
      key: "innerSpec",
      text: "INSIDE CONTAINERS COMPLY WITH PRESCRIBED SPECIFICATIONS",
      detail: "On the outer packaging of aerosols prepared per A6.2.",
      cite: A("A14.4.2.4.1"),
    });
  if (item.un === "UN1075" && cylinder)
    notes.push("Unodorized LPG: mark the cylinder “NON-ODORIZED” or “NOT ODORIZED” near the shipping name, letters at least 6.3 mm (¼ in) high; not needed on Specification 2P, 2Q or 39 containers (A14.4.2.6).");
  if (item.un === "UN3356")
    notes.push("Mark the outside of the generator to show it's an oxygen generator (e.g. “OXYGEN GENERATOR, CHEMICAL”); on equipment where it isn't readily apparent (a sealed passenger service unit), “OXYGEN GENERATOR INSIDE” (A14.4.4.2).");
  if (cls === "1" && /LIQUID/.test(name))
    notes.push("Explosives containing liquids that could be wrongly oriented: “THIS SIDE UP” on the top of the package (A14.4.1.3).");
  if (pkg.state === "gas" && /ETHYLENE OXIDE/.test(name))
    notes.push("Ethylene oxide prepared per A6.13.3: “THIS END UP” on the top head of the drum (A14.4.2.1).");
}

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

/** A limit like "30 g or 30 mL": the part in the same dimension (mass / volume) as the amount. */
const limitFor = (limitText, amount) => {
  const parts = (limitText || "").split(/\s+or\s+/).map(parseLimit).filter(Boolean);
  return parts.find((l) => l.dim === amount.dim) || null;
};

/**
 * Would this package go as an excepted quantity? Uses the entry's excepted quantity
 * rules (AFMAN A19.2 and Table A19.1, or 49 CFR 173.4a) and the quantities entered.
 * Same statuses as limitedQuantityCheck. One material per package: for mixed
 * materials the A19.2.11 / § 173.4a(d) aggregate rule has to be checked by hand.
 */
export function exceptedQuantityCheck(item, pkg, { regKey }) {
  const state = pkg.state || defaultState(item);
  const container = containerOf({ ...pkg, state });
  const card = regKey === "afman" ? afmanExceptedQuantity(item) : cfrExceptedQuantity(item);
  const row = card.rows[0] || null;
  const base = { card, row, problems: [] };
  if (card.status === "not-permitted" || state === "article") return { ...base, status: "no" };

  const problems = [];
  if (container.kind === "single")
    problems.push("Excepted quantities need an inner receptacle, cushioned intermediate packaging and a strong rigid outer packaging, not a single packaging.");
  // gas limits are water capacity, which the quantity entered doesn't give
  if (state === "gas" || container.shape === "cylinder") return { ...base, problems, status: problems.length ? "over" : "check" };
  const quantity = packageQuantity(pkg);
  if (problems.length || !quantity) return { ...base, problems, quantity, status: problems.length ? "over" : "noqty" };
  let known = false;
  if (row) {
    const inner = limitFor(row.inner, quantity);
    const outer = limitFor(row.outer, quantity);
    if (inner && quantity.innerBase > inner.value + 1e-9) problems.push(`Each inner receptacle exceeds the excepted quantity limit of ${inner.text}.`);
    if (outer && quantity.base > outer.value + 1e-9) problems.push(`The package total (${quantity.text}) exceeds the excepted quantity limit of ${outer.text} per package.`);
    known = Boolean(inner && outer);
  }
  const status = problems.length ? "over" : card.status === "check" || !known ? "check" : "yes";
  return { ...base, problems, quantity, status };
}

/**
 * The plan for a package shipped as an excepted quantity: AFMAN A19.2 or 49 CFR 173.4a.
 * Inner receptacle → cushioned (and, for liquids, absorbent) intermediate packaging →
 * strong rigid outer; the excepted quantity mark; no hazard labels, UN specification
 * marks or Shipper's Declaration.
 */
function exceptedQuantityPlan({ item, pkg, eqCheck, afman, air, mode, liquid, container, quantity, plan, fedex, packaging, marks, warnings, notes }) {
  const { card } = eqCheck;
  const A = (p) => `AFMAN 24-604, ${p}`;
  const C = (p) => `§ 173.4a${p}`;
  const outerName = container.name.toLowerCase().replace(" (outer)", "");

  packaging.push({
    text: afman
      ? "Inner packaging: plastic at least 0.2 mm thick, glass, earthenware or metal, that won't react with or be broken down by the material."
      : `Inner receptacle: plastic, glass, porcelain, stoneware, earthenware or metal${liquid ? "; plastic used for liquids must be at least 0.2 mm (0.008 in) thick" : ""}. It must not react with the material.`,
    cite: afman ? A("A19.2.3") : C("(e)(1)"),
  });
  packaging.push({
    text: afman
      ? "Closures held securely, tightly and effectively in place with tape, self-shrink plastic, wire or other positive means."
      : "Removable closures held securely in place with wire, tape or other positive means; a receptacle with a molded screw-thread neck needs a leak-proof threaded cap.",
    cite: afman ? A("A19.2.4") : C("(e)(2)"),
  });
  if (liquid && afman) packaging.push({ text: "Don't fill liquid inner packagings completely: leave room for expansion at 55 °C (130 °F).", cite: A("A19.2.5") });
  packaging.push({
    text: `Intermediate packaging: pack each inner packaging securely in it with cushioning, so the contents stay contained if something breaks or leaks, whatever way up the package is${
      liquid ? `. For liquids, put in enough absorbent to soak up the entire contents of the inner packaging${afman ? "" : " (the cushioning can be the absorbent if it doesn't react with the material)"}` : ""
    }.`,
    cite: afman ? A("A19.2.6") : C("(e)(3)"),
  });
  packaging.push({
    text: `Outer packaging: pack the intermediate packaging securely in a strong, rigid outer packaging — this ${outerName} (it doesn't need to be UN-specification).`,
    cite: afman ? A("A19.2.7") : C("(e)(4)"),
  });
  packaging.push({
    text: afman
      ? "Size: at least two of the three outside dimensions must be 100 mm (4 in) or more (a cylindrical package: height and diameter both at least 100 mm)."
      : "Size: big enough for all the markings — the excepted quantity mark alone is at least 100 × 100 mm (3.9 in).",
    cite: afman ? A("A19.2.9") : C("(e)(6), (g)(2)"),
  });
  packaging.push({
    text: `Package tests: the complete package, inner receptacles filled to 95% (solids) or 98% (liquids), must survive 1.8 m (6 ft) drops — ${
      container.shape === "drum" ? "top chime, base chime and side" : "bottom, top, long side, short side and a corner"
    } — and a 24-hour stacking load equal to 3 m (10 ft) of identical packages, with no breakage or leakage${afman ? "" : ". Keep the test records"}.`,
    cite: afman ? A("A19.2.12") : C("(f)"),
  });
  if (quantity)
    packaging.push({ text: `Net quantity in this package: ${quantity.text}${num(pkg.inners) > 1 ? ` (${num(pkg.inners)} × ${pkg.innerQty} ${pkg.unit})` : ""}.`, cite: "" });
  else warnings.push("Enter the quantity per inner receptacle to check this package against the excepted quantity limits.");
  if (eqCheck.status === "check") notes.push(`Excepted quantity: ${card.summary}`);

  const cls = division(item.hazardClass);
  marks.push(
    {
      key: "eq",
      cls,
      text: `Excepted quantity mark (class ${cls})`,
      detail: `Red or black hatched square at least 100 × 100 mm (3.9 in) on a white or contrasting background. Where the mark shows “*”, put the primary hazard class or division of each material in the package (${cls}); where it shows “**”, the shipper's or consignee's name if it isn't elsewhere on the package.${
        air && !afman ? " By air, the whole mark goes on one side of the package." : ""
      }`,
      cite: afman ? A("A19.2.13 and Figure A19.1") : C("(g)"),
    }
  );

  notes.push(
    afman
      ? "No Shipper's Declaration, hazard labels or other Attachment 14, 15 or 17 markings (A19.2.13.3). The outer container still gets its MIL-STD-129 identification marking and military shipping label (MIL-STD-129R 5.1.2, 5.2)."
      : air
        ? "No hazard labels or shipping paper. If an air waybill goes with it, it must say “Dangerous Goods in Excepted Quantities” and give the number of packages (§ 173.4a(h)(2))."
        : `No hazard labels and no shipping paper by ${mode === "rail" ? "rail" : "highway"} (§ 173.4a(h)(1)).`,
    afman
      ? "Don't put other hazardous material that needs a Shipper's Declaration in the same package (A19.2.10)."
      : "Packing different materials together must not break the § 173.21 rules on forbidden combinations (§ 173.4a(e)(5)).",
    afman
      ? "Different materials in one outer packaging: n1/M1 + n2/M2 + … (actual net quantity over the Table A19.1 package limit for each) must be 1.0 or less (A19.2.11)."
      : "Different materials in one outer packaging: the lowest package limit of those materials applies (§ 173.4a(d)).",
    afman
      ? "Overpacks may be used, and may also hold packages of nonhazardous material (A19.2.8)."
      : "Overpacks may be used (§ 173.25); if the excepted quantity mark isn't visible through it, mark the overpack too — it doesn't need “OVERPACK” (§ 173.4a(e)(8), (g)(4)).",
    ...(afman ? [] : ["Not allowed in checked or carry-on baggage (§ 173.4a(j)). Everyone who offers or carries it must know § 173.4a (§ 173.4a(i))."])
  );

  return plan({ eq: { ...card, applies: true }, fedex });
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
// AFMAN A15.3.2: on a Chapter 3 (A17.3 mobility) shipment the Cargo Aircraft Only label comes off
export const CH3_CAO = {
  text: "The \u201cCargo Aircraft Only\u201d label is not required on cargo shipped according to A17.3 (exceptions for Operations Conducted According to DTR 4500.9R, Part III, Mobility) unless diverted as identified in A17.3.5.",
  cite: "AFMAN 24-604, A15.3.2",
};

export function packagingPlan(item, pkg, opts) {
  const p = buildPlan(item, pkg, opts);
  if (!(opts.regKey === "afman" && opts.chapter3) || !p.labels.some((l) => l.code === "CAO")) return p;
  // the material stays Cargo Aircraft Only (Key 7, A17.3.4.3): only the label is dropped
  return {
    ...p,
    labels: p.labels.filter((l) => l.code !== "CAO"),
    labelsRemoved: [{ key: "cao", text: "Cargo Aircraft Only label", rule: CH3_CAO }],
    notes: [
      "Chapter 3: no Cargo Aircraft Only label (A15.3.2). If the shipment is diverted to nontactical airlift (A17.3.5), apply it before it moves.",
      ...p.notes,
    ],
  };
}

function buildPlan(item, pkg, { regKey, mode, fedex = false, chapter3 = false }) {
  // AFMAN Chapter 3 (tactical, contingency, emergency airlift): see utils/chapter3.js
  const ch3 = regKey === "afman" && Boolean(chapter3);
  const afman = regKey === "afman";
  const air = afman || isAirMode(mode);
  const cls = classNum(item.hazardClass);
  const div = division(item.hazardClass);
  const state = pkg.state || defaultState(item);
  // the LOX/LIN cart only for liquid oxygen or nitrogen under AFMAN; otherwise a cylinder
  const picked = containerOf({ ...pkg, state });
  const container = (picked.cryo && !(afman && isLoxLin(item))) || (picked.gasCart && !(afman && cartGasOk(item))) ? CONTAINERS.cyl : picked;
  const box = cylinderBox({ ...pkg, state });
  const overpack = box?.role === "overpack";
  // gas in cylinders, alone or boxed: the cylinder rules apply either way
  const cylinder = container.shape === "cylinder" || Boolean(box);
  // liquid oxygen or nitrogen in an A6.11.2 cart (AFMAN)
  const cryo = container.cryo ? cryoCartRules(item, pkg) : container.gasCart ? gasCartRules(item, pkg, cylinderNeedsOuter) : null;
  const single = container.kind === "single";
  const liquid = state === "liquid";
  // a box that is the outer packaging holds every cylinder's gas; an overpack's packages are the cylinders
  const quantity = packageQuantity(box && !overpack ? { ...pkg, inners: String(box.perBox) } : single ? { ...pkg, inners: "1" } : pkg);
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
    blocked: null, shape: container.shape, container, single, packaging, marks, labels, warnings, notes, lq: null, eq: null, lqSuggestion: null, eqSuggestion: null, quantity, cao: false, fedex: fedexFor(undefined), cryoCart: cryo?.cart || null, gasCartCount: container.gasCart ? cryo.count : null, ...extra,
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
    const a = articleRules(item, pkg, { regKey, mode, chapter3: ch3 });
    // marks and labels: none while it can be readily identified, except as articleMarking says
    const m = a.nonRegulated ? { marks: [], labels: [], notes: [] } : articleMarking(item, pkg, { regKey, container, mode, name: properName(item, pkg.psn) });
    return plan({
      article: { ...a, description: pkg.description || "" },
      packaging: a.steps,
      marks: m.marks,
      labels: m.labels,
      warnings: [...warnings, ...a.warnings],
      notes: [...notes, ...a.notes, ...m.notes],
      exempt: m.exempt || { marks: null, labels: null },
    });
  }

  // ---------- excepted quantity ----------
  const eqCheck = exceptedQuantityCheck(item, pkg, { regKey });
  if (pkg.exceptedQuantity) {
    const { card } = eqCheck;
    const fully = "The suggestions below are for a fully regulated package.";
    if (eqCheck.status === "no") warnings.push(`Not eligible as an excepted quantity: ${card.summary} ${fully}`);
    else if (eqCheck.status === "over") warnings.push(...eqCheck.problems, fully);
    else return exceptedQuantityPlan({ item, pkg, eqCheck, afman, air, mode, liquid, container, quantity, plan, fedex: fedexFor(undefined), packaging, marks, warnings, notes });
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
    if (ch3)
      notes.push(
        "Cargo Aircraft Only entry: on a Chapter 3 mission, unit participants aren't passengers, so it may move with them (3.6, A22.1.4) — but the declaration's Key 7 still shows Cargo Aircraft Only (A17.3.4.3). If seats are released to non-participants, Chapter 3 can't be used and it can't go (A22.1.5)."
      );
    else warnings.push("This entry is Cargo Aircraft Only (special provision P1–P4). It can't go on a passenger aircraft.");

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
    const listed = sectionListsCode(nb, container.code);
    if (listed && !isLq && !cylinder)
      notes.push(
        listed.paragraphs.length
          ? `${container.code} appears in § 173.${nb}${listed.paragraphs.join(", ")}. That's a check of the extracted regulatory text, not an authorization: the paragraph's conditions (packing group, mode, inner packagings) still apply.`
          : `${container.code} doesn't appear in the text of § 173.${nb}. Unless another provision authorizes it, choose a packaging that section lists (extracted-text check: confirm in the section).`
      );
    if (/^\d+[a-z]?$/.test(item.raw.pkgExceptions) && !isLq)
      notes.push(`Packaging exceptions (including limited quantity) are in § 173.${item.raw.pkgExceptions}.`);
  }

  if (requiresPgII && !isLq) {
    packaging.push({
      text: "For this PG III material, use packaging meeting PG II performance because of its primary or subsidiary hazard.",
      cite: "AFMAN 24-604, A3.1.9",
    });
  }

  if (cryo) {
    packaging.push(...cryo.packaging);
    warnings.push(...cryo.warnings);
    notes.push(...cryo.notes);
  } else if (cylinder && box) {
    cylinderBoxSteps({ item, box, container, afman, div, packaging, warnings, notes });
  } else if (cylinder) {
    packaging.push({
      text: "Use a DOT- or UN-specification cylinder authorized for this gas, filled no higher than its marked service pressure, with the valve protected by a cap, collar or a strong outer packaging.",
      cite: afman ? "AFMAN 24-604 packing paragraph" : "§ 173.301",
    });
    if (div === "2.3")
      notes.push("Poison gas: a cylinder with a wall under 2.03 mm (0.080 in) and no fitted valve protection goes in a strong outer box that protects it from a 2.0 m (7 ft) drop (AFMAN A3.3.2.12). Choose “Cylinders in a wooden box” if you box it.");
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
    if (afman)
      packaging.push({
        text: "Air eligible: the single packaging must pass the 49 CFR 178.605 hydraulic pressure test at 250 kPa (36 psi) for PG I, 80 kPa (12 psi) for PG III in Class 3 or 6.1, and 100 kPa (15 psi) for other liquids. If it doesn't, pack it in a supplementary UN specification packaging that does.",
        cite: "AFMAN 24-604, A3.1.7.2, A3.1.7.3",
      });
  } else if (liquid && !cylinder) {
    if (air)
      packaging.push({
        text: afman
          ? "Inner receptacles containing liquids must be air eligible: they (and their closures) hold an internal gauge pressure of at least 95 kPa (14 psi) without leaking, or 75 kPa (11 psi) for PG III liquids in Class 3 or 6.1, or the vapor-pressure figure if greater. If they don't, pack them in a supplementary packaging that does (A3.1.7.3). Use secondary closures (tape or wire), keep receptacles upright, and add absorbent per Attachment 20 or the packaging directive."
          : "Inner receptacles and closures must withstand the pressure differential set in § 173.27(c), closures secured with a secondary means (tape, wire, heat seal), and enough absorbent where required.",
        cite: afman ? "AFMAN 24-604, A3.1.7.1, A3.1.7.3 and Attachment 20" : "§ 173.27(c)–(e)",
      });
    else packaging.push({ text: "Pack receptacles upright with closures tight and enough cushioning to stop movement; leave ullage so they don't leak from expansion.", cite: "§ 173.24(b), 173.24a" });
  }
  if (ch3 && cls === "1")
    notes.push(
      "Chapter 3: explosives may be taken out of their packaging only on airdrop platforms (TO 13C7/FM 10-500), in approved racks or containers or secured on tactical equipment or vehicles as operational components, or secured in freight containers per approved drawings (A5.2). Then Key 17 reads “A5.2” (Key 17.1.7), and the PSN/UN marking isn't needed for airdrop or tactical-vehicle items (A14.4.1.5). Exercises: only with intent to use them (3.5.1.8)."
    );
  if (quantity)
    packaging.push({
      text: overpack
        ? `Net quantity in each cylinder (each cylinder is a package): ${quantity.text}; ${box.perBox} cylinder${box.perBox === 1 ? "" : "s"} in the overpack.`
        : container.gasCart
          ? `Net quantity in each cylinder: ${quantity.text}; ${cryo.count} cylinder${cryo.count === 1 ? "" : "s"} on the cart.`
          : `Net quantity in this package: ${quantity.text}${
            box && box.perBox > 1 ? ` (${box.perBox} cylinders × ${pkg.innerQty} ${pkg.unit})` : !single && num(pkg.inners) > 1 ? ` (${num(pkg.inners)} × ${pkg.innerQty} ${pkg.unit})` : ""
          }.`,
      cite: "",
    });

  // ---------- markings ----------
  const tech = technicalNameRequired(item, regKey);
  const techName = pkg.technicalName.trim();
  const psn = `${properName(item, pkg.psn)}${techName ? ` (${techName})` : tech ? " (technical name)" : ""}`;
  marks.push({
    key: "psn",
    text: `${pkg.rq ? "RQ " : ""}${item.un} ${psn}`,
    detail: `Proper shipping name and ID number${tech ? ", with the technical name in parentheses" : ""}${pkg.rq ? ", with “RQ” for a reportable quantity of a hazardous substance" : ""}.`,
    cite: MARK || (pkg.rq ? "§§ 172.301(a), 172.324" : "§ 172.301(a)"),
  });
  if (psnUnchosen(item, pkg.psn))
    warnings.push(`“${item.name}” offers a choice of names: choose the one proper shipping name for the package (${PSN_CITE[regKey] || PSN_CITE.cfr}).`);
  if (tech && !techName) warnings.push("This entry needs a technical name in parentheses after the shipping name: fill in the Technical name field.");
  if (afman) {
    marks.push(MSL_MARK);
    marks.push(identMark());
  } else marks.push({ key: "address", text: "Shipper and consignee name and address", detail: "Name and address of the consignor (shipper) and consignee.", cite: "§ 172.301(d)" });
  if (box) {
    // the box carries the package marks; the cylinders keep their stamped specification marks
    // AFMAN A14.4.2.4.3 (cylinders that need a strong outer packaging, A3.3.2.7) and
    // A14.4.2.4.4 (cylinders boxed to protect the valves, A3.3.2.3.2): either way the box is the package
    if (afman ? box.role === "outer" : box.forcedOuter)
      marks.push({
        key: "innerSpec",
        text: "INSIDE CONTAINERS COMPLY WITH PRESCRIBED SPECIFICATIONS",
        detail: afman
          ? `The outside of the box shows that the ${box.spec || ""} cylinders inside conform to their specification (${box.forcedOuter ? "A14.4.2.4.3" : "A14.4.2.4.4"}).`.replace("the  cyl", "the cyl")
          : `The outside of the box must show that the ${box.spec} cylinders inside conform to their specification (§ 173.301(a)(9)).`,
        cite: afman ? `AFMAN 24-604, ${box.forcedOuter ? "A14.4.2.4.3" : "A14.4.2.4.4"}` : "§ 173.301(a)(9)",
      });
    if (overpack)
      marks.push({
        key: "overpack",
        text: "OVERPACK",
        detail: afman
          ? "“OVERPACK”, at least 12 mm (½ in) high, plus every marking each cylinder needs except the specification marks (A14.3.7)."
          : "“OVERPACK”, at least 12 mm (½ in) high, unless the cylinders' markings can be seen from outside (§ 173.25(a)(4)).",
        cite: afman ? "AFMAN 24-604, A14.3.7" : "§ 173.25(a)(2), (4)",
      });
    notes.push(
      overpack
        ? `Each cylinder keeps its own stamped specification marks, shipping name, ID number and labels. The overpack repeats the shipping name, ID number${afman ? ", addresses" : ""} and labels${afman ? "" : " unless the cylinders' own are visible"}.`
        : "The DOT/UN specification, service pressure and retest date stay stamped on each cylinder. The box needs no UN specification mark of its own unless the packing paragraph or § 173 section calls for a UN-specification box."
    );
  } else if (cryo) {
    marks.push(...cryo.marks);
  } else if (cylinder) {
    marks.push({ key: "spec", text: "Cylinder specification marking (stamped)", detail: "The DOT/UN specification, service pressure and retest date stamped on the cylinder shoulder.", cite: afman ? MARK : "§§ 178.35, 180.213" });
  } else if (specExempt(item)) {
    notes.push(specExempt(item)[afman ? "afman" : "cfr"]);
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
    marks.push({
      key: "arrows",
      text: "Orientation arrows (↑↑) on two opposite sides",
      detail: afman
        ? "Package orientation marking on two opposite vertical sides, arrows pointing up (A14.3.6.1). Not needed when the inner packagings are non-refillable metal cans with spun-in heads and bases, hermetically sealed, or liquids in manufactured articles leak-tight in any orientation (A14.3.6.2); also not needed when stretch or shrink wrap prevents wrong loading (A15.2.13)."
        : "Package orientation marking on two opposite vertical sides, arrows pointing up. § 172.312(c) lists the exceptions (e.g. inner packagings of 120 mL or less with enough absorbent, hermetically sealed inners, liquids in leak-tight manufactured articles).",
      cite: afman ? "AFMAN 24-604, A14.3.6" : "§ 172.312",
    });
    // MIL-STD-129R 5.13.4: every military air shipment of a combination package whose inner
    // receptacles hold a liquid is marked "AIR ELIGIBLE" (not single packagings: their kPa is in
    // the UN mark). AFMAN 1.10.3 calls for marking per MIL-STD-129 as well.
    if (afman)
      marks.push({
        key: "airEligible",
        text: "AIR ELIGIBLE",
        detail:
          "“AIR ELIGIBLE” on the outer container, showing the inner receptacles (or the outer container) meet the internal pressure requirement for air (A3.1.7.1). The tested kPa may be marked below it when known.",
        cite: "MIL-STD-129R, 5.13.4; AFMAN 24-604, 1.10.3, A3.1.7.1",
      });
  }
  // MIL-STD-129R 5.13.7: flammable liquids (flash point 60 °C / 140 °F or below) carry their flash point
  const fp = afman && liquid ? flashPointMark(item, pkg, regKey) : null;
  if (fp?.mark) marks.push(fp.mark);
  if (fp?.warning) warnings.push(fp.warning);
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
    marks.push({
      key: "heat",
      text: "KEEP AWAY FROM HEAT",
      detail: afman
        ? "“Keep Away From Heat” handling label on each outside package of organic peroxides (5.2) and self-reactive substances (4.1)."
        : "Keep Away From Heat handling mark for organic peroxides and self-reactive substances by air.",
      cite: afman ? "AFMAN 24-604, A15.3.5" : "§ 172.317",
    });
  classMarks({ item, pkg, afman, air, cls, div, container, single, cylinder, overpack, marks, notes });
  if (["UN3090", "UN3091", "UN3480", "UN3481"].includes(item.un))
    notes.push(afman
      ? "Check the packing paragraph for the Class 9 lithium battery label and A14.4.8.5 for the excepted lithium battery mark and its equipment exceptions."
      : "Lithium batteries have their own marking and labeling rules (Class 9 lithium battery label, lithium battery mark in some cases). Check the packing instruction.");

  // ---------- labels ----------
  const labelsNeeded = !(isLq && !air);
  if (!labelsNeeded) {
    notes.push("Limited quantities by highway or rail don't need hazard labels (§ 173.150(b)).");
  } else {
    const { codes, notes: labelNotes } = packageLabels(item, regKey);
    codes.forEach((code, i) =>
      labels.push(
        code === "MAG"
          ? { key: "hazard-MAG", code, primary: true, text: "Magnetized Material label (in place of the Class 9 label)", cite: "AFMAN 24-604, A15.3.3" }
          : {
            key: `hazard-${code}`,
            code,
            primary: i === 0,
            text: `${i === 0 ? "Primary" : "Subsidiary"} hazard label: ${code}`,
            cite: LABEL || "§§ 172.400, 172.402",
          }
      )
    );
    // the LOX/LIN cart gives its own OXYGEN label note
    notes.push(...labelNotes.filter((n) => !(cryo && /A15\.4\.2\.1/.test(n))));
    if (afman && cls === "3" && liquid)
      notes.push("If the liquid's Reid vapor pressure is more than 110 kPa (16 psi) at 38 °C (100 °F), also put a white bung label, 76 × 127 mm (3 × 5 in), near the bung or closure (A15.4.3).");
    if (overpack)
      notes.push(`An overpack or package of 1.8 m³ (64 ft³) or more carries its labels on two opposite sides (${afman ? "A15.3.8" : "§ 172.406(e)"}).`);
    if (cls === "7" && codes.length)
      notes.push(
        `Class 7: the label is Radioactive White-I, Yellow-II or Yellow-III depending on surface radiation level and transport index, and needs the contents, activity and TI entered.${
          afman ? " Put it on two opposite sides (A15.4.6.1, MIL-STD-129R 5.13.11), and take any NRC storage label off before shipment (5.13.11.1)." : ""
        }`
      );
    if (cls === "1") notes.push(`Class 1: the label shows the division and compatibility group (${item.hazardClass}).`);
  }
  if (cao) labels.push({ key: "cao", code: "CAO", text: "Cargo Aircraft Only label", cite: LABEL || "§ 172.402(c)" });
  if (afman) {
    // MIL-STD-129R: DoD marking beyond the hazmat marks
    if (!cylinder && !cryo)
      notes.push(
        "Each unit container keeps the manufacturer's hazard warning label (29 CFR 1910.1200). If it's gone, or the product was poured into another container, apply a DD Form 2521 (or 2522) (MIL-STD-129R 5.13.9)."
      );
    if (cls === "1")
      notes.push(
        "Ammunition and explosives: every exterior container and unit load also gets the Ammunition/Explosives Packaging Label with its 2D (PDF417) bar code, or the legacy identification marking until the stock is re-marked (MIL-STD-129R 5.14.5)."
      );
    notes.push("Marking in capital letters, as large as the package allows and at least 0.09 in (2.3 mm) high (MIL-STD-129R 4.2.8).");
  }
  if (labels.length)
    notes.push(
      `Put the labels on the same side as, and near, the shipping name marking; subsidiary labels next to the primary label${
        cylinder && !box ? ". On a cylinder they can go on the shoulder" : box ? ". Labels go on the box (and on each cylinder too when it's an overpack)" : ""
      }.${afman ? "" : " (§ 172.406)"}`
    );

  if (!cryo)
    notes.push(
      "Different hazardous materials can share one outer packaging only when the rules allow it (they must not react with each other); check the packing paragraph and the Compatibility page."
    );

  // not ticked: say whether this UN number and quantity would qualify
  const lqSuggestion = !pkg.limitedQuantity && lqCheck.status !== "no" ? lqCheck : null;
  // excepted quantity: raised only when it could apply (lithium batteries have their own exceptions)
  const eqSuggestion = !pkg.exceptedQuantity && ["yes", "check"].includes(eqCheck.status) ? eqCheck : null;
  if (li) {
    const out = lithiumOverrides(plan({ lq: null, cao, lqSuggestion: null, fedex: fedexFor(false) }), li, { afman, container, LABEL });
    if (ch3)
      out.notes = [...out.notes,
        "Chapter 3: batteries installed in equipment need no extra packaging; individuals may hand carry the minimum spares the operation needs, in original wrapping or non-conductive material (no UN packaging, no Shipper's Declaration) (3.5.1.6, A13.7.2.1, A17.3.3). Airdrop missions: equipment may go in a rucksack, airdrop container or door bundle without a Shipper's Declaration (A13.8.3, A13.9.3). Equipment that isn't individual issue still follows A13.7–A13.9.",
      ];
    return out;
  }
  return plan({ lq, cao, lqSuggestion, eqSuggestion, fedex: fedexFor(isLq) });
}

/**
 * Gas cylinders packed in a box or crate built for them. Whether the box is the outer
 * packaging or an overpack depends on the cylinder specification and on what the box
 * does: AFMAN A3.3.2.3.2, A3.3.2.7, A3.3.2.12, A14.3.7, Table A17.1 Key 16.1.6;
 * 49 CFR §§ 173.25, 173.301(a)(9)-(h), 173.301b(c).
 */
function cylinderBoxSteps({ item, box, container, afman, div, packaging, warnings, notes }) {
  const what = container.name.replace(/^Cylinders in an? /, "");
  const specText = box.spec ? `${box.spec} cylinders` : "Cylinders";
  packaging.push({
    text: `${specText}: authorized for this gas by ${afman ? "the packing paragraph" : "the § 173 section"}, filled no higher than the marked service pressure, within their retest date, valves tightly closed.`,
    cite: afman ? "AFMAN 24-604, A3.3.2.2 and the packing paragraph" : "§§ 173.301, 180.205",
  });
  if (box.role === "outer") {
    packaging.push({
      text: box.forcedOuter
        ? `${box.spec} cylinders must travel in a strong outer packaging: the ${what} is the package. It must keep each cylinder and its parts from being deformed or broken in a 1.2 m (4 ft) drop onto concrete or steel.`
        : `The ${what} is the package and protects the valves (boxing or crating). It must be able to pass the Packing Group I drop test.`,
      cite: box.forcedOuter ? (afman ? "AFMAN 24-604, A3.3.2.7" : "§ 173.301(a)(9)") : afman ? "AFMAN 24-604, A3.3.2.3.2" : "§ 173.301(h)(2)(ii), (h)(3)",
    });
    packaging.push({
      text: `Brace each cylinder inside the box (blocking, cradles or partitions) so it can't shift, roll or strike the valve${box.perBox > 1 ? "s or each other" : ""}.`,
      cite: afman ? "AFMAN 24-604, A3.3.2.2.1" : "§ 173.24(b)",
    });
    if (!afman && div === "2.2" && !(item.subsidiaryHazards || []).some((h) => division(h) === "5.1"))
      notes.push("Under 49 CFR a DOT cylinder of Division 2.2 gas (no oxidizer subsidiary) is exempt from the valve protection rules (§ 173.301(h)(1)(i)); the box is still the package, so mark and label it.");
  } else if (box.role === "overpack") {
    packaging.push({
      text: "Each cylinder must already be a complete, authorized package on its own: valve protected by a securely attached cap, collar or guard (or a recessed valve), and fully marked and labeled.",
      cite: afman ? "AFMAN 24-604, A3.3.2.3.1, A3.3.2.3.3" : "§§ 173.25(a)(1), 173.301(h), 173.301b(c)",
    });
    packaging.push({
      text: `The ${what} is an overpack: it holds the cylinders together for handling. Brace them so they can't shift inside it.`,
      cite: afman ? "AFMAN 24-604, A14.3.7 (overpack defined in Attachment 1)" : "§§ 171.8, 173.25",
    });
    notes.push(
      afman
        ? `On the Shipper's Declaration enter the cylinders (“${box.perBox} Cylinder${box.perBox === 1 ? "" : "s"} × …”) and “Overpack Used” (or “All Packed in One ${container.declarationType}”), with the number of overpacks when there is more than one (Table A17.1, Key 16.1.6).`
        : "On the shipping paper the packages are the cylinders. “Overpack Used” is added after the quantity (required by IATA; harmless under 49 CFR)."
    );
  } else {
    warnings.push(
      `Say what the ${what} does (“What the box does” above). Check two things on the cylinders: the specification stamped on the shoulder (DOT 3E, 3HT, 39, 2P, 2Q, 4D… always need an outer packaging), and whether each valve has its own cap or guard. No cap or guard → the box protects the valves and is the package. Cap or guard on, box only groups them → overpack.`
    );
    packaging.push({
      text: `Until that is settled the ${what} is treated as the package: it must protect the cylinders and valves and be able to pass the Packing Group I drop test.`,
      cite: afman ? "AFMAN 24-604, A3.3.2.3.2, A3.3.2.7, A14.3.7" : "§§ 173.25, 173.301(h)",
    });
  }
  if (div === "2.3")
    warnings.push(
      `Poison gas: cylinders with a wall under 2.03 mm (0.080 in) and no fitted valve protection need a strong outer box that protects the cylinder and valve from a 2.0 m (7 ft) drop onto concrete or steel${afman ? " (A3.3.2.12)" : ""}.`
    );
  if (box.spec === "DOT 4BA") notes.push("Spherical DOT 4BA cylinders need a strong outer packaging; AFMAN also allows them securely mounted on a warehouse pallet (A3.3.2.7).");
}

/**
 * Lithium cells and batteries replace the general packaging, marking and labeling with
 * § 173.185 / AFMAN A3.3.9.2, A13.7–A13.9 (see utils/lithium.js).
 */
function lithiumOverrides(p, li, { afman, container, LABEL }) {
  const keepQty = p.packaging.filter((x) => /^Net quantity/.test(x.text));
  const excepted = li.status === "excepted";
  // marks: excepted packages carry only the lithium marks; otherwise name, address (and the
  // MIL-STD-129 identification marking), spec mark
  const general = excepted ? [] : p.marks.filter((m) => ["psn", "address", "ident"].includes(m.key));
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

/**
 * Does § 173.<nb> list this UN packaging code? From the codes extracted from the section's
 * text by scripts/cfr/build_cfr.py (packaging-codes.json). Null when the section has no
 * extracted codes or there's no code to look for.
 */
export function sectionListsCode(nb, code) {
  if (!/^\d+[a-z]?$/.test(nb || "") || !code) return null;
  const byPar = PACKAGING_CODES[`173.${nb}`];
  if (!byPar) return null;
  const paragraphs = Object.entries(byPar)
    .filter(([, codes]) => codes.includes(code))
    .map(([path]) => path);
  return { section: `173.${nb}`, paragraphs };
}

/**
 * AFMAN Table A20.1 (printed page 486), vermiculite Type 1, Grade 3 (fine) or Grade 4 (super
 * fine): the least vermiculite around each inner packaging, by inner packaging size. Typed in
 * from the printed table (the PDF extraction scrambles its columns).
 */
export const VERMICULITE = [
  { L: 0.5, size: "0.5 L (1 pt)", sides: "2.5 cm (1.0 in)", topBottom: "3.8 cm (1.5 in)" },
  { L: 1.0, size: "1.0 L (1 qt)", sides: "2.5 cm (1.0 in)", topBottom: "5.0 cm (2.0 in)" },
  { L: 2.5, size: "2.5 L (½ gal)", sides: "3.8 cm (1.5 in)", topBottom: "5.0 cm (2.0 in)" },
  { L: 4, size: "4 L (1 gal)", sides: "3.8 cm (1.5 in)", topBottom: "6.5 cm (2.5 in)" },
  { L: 7.6, size: "7.6 L (2 gal)", sides: "5.0 cm (2.0 in)", topBottom: "10.0 cm (4.0 in)" },
  { L: 20, size: "20 L (5 gal)", sides: "7.5 cm (3.0 in)", topBottom: "15.5 cm (6.0 in)" },
  { L: 24.6, size: "24.6 L (6.5 gal)", sides: "9.0 cm (3.5 in)", topBottom: "16.5 cm (6.5 in)" },
  { L: 49.3, size: "49.3 L (13 gal)", sides: "10.0 cm (4.0 in)", topBottom: "19.0 cm (7.5 in)" },
  { L: 56.8, size: "56.8 L (15 gal)", sides: "11.5 cm (4.5 in)", topBottom: "20.5 cm (8.0 in)" },
];

/** The Table A20.1 row for an inner packaging of `liters`: the next size up (the table gives minimums, A20.4.4.1). */
export const vermiculiteFor = (liters) => (liters > 0 ? VERMICULITE.find((r) => liters <= r.L + 1e-9) || null : null);

/**
 * AFMAN A20.4: Packing Group I liquids of Classes 3, 4 or 8, or Divisions 5.1 or 6.1, in a
 * combination packaging with glass, earthenware, plastic or metal inner packagings, by air.
 */
export const needsAbsorbent = (item) => {
  const cls = classNum(item.hazardClass);
  return item.pg === "I" && (["3", "4", "8"].includes(cls) || ["5.1", "6.1"].includes(division(item.hazardClass)));
};

function absorbentSteps({ item, pkg, inner, quantity, packaging, notes }) {
  if (!needsAbsorbent(item) || !["glass", "plastic", "metal"].includes(inner.material)) return;
  const A = (p) => `AFMAN 24-604, ${p}`;
  packaging.push({
    text: "Packing Group I liquid: put the inner packagings in a rigid, leakproof receptacle or intermediate packaging with enough absorbent to take the entire contents of all of them, then pack that in the outer packaging. The absorbent must not react dangerously with the liquid.",
    cite: A("A20.4, A20.4.1, A20.4.2"),
  });
  const liters = quantity?.dim === "volume" ? quantity.innerBase : null;
  const row = vermiculiteFor(liters);
  const each = liters ? `${+(+pkg.innerQty).toFixed(3)} ${pkg.unit}` : "";
  packaging.push({
    text: row
      ? `Vermiculite (Type 1, Grade 3 fine or Grade 4 super fine) around each ${each} inner packaging: at least ${row.sides} on the sides and ${row.topBottom} on top and bottom (Table A20.1, ${row.size} row). Or completely wrap each inner packaging in absorbent sheet, or use cellulosic material to its maker's capacity (the vermiculite amounts if unknown). Firmly tamp loose fill so settling doesn't leave the inner packagings short.`
      : liters
        ? `Each ${each} inner packaging is larger than Table A20.1 goes (56.8 L, 15 gal): use enough absorbent for its entire contents, from the absorbent's specification data or the packaging test report.`
        : "Absorbent amount: enter the inner packaging quantity in L, mL or gal to get the vermiculite amount from Table A20.1 (by inner packaging size: 2.5 cm (1 in) on the sides and 3.8 cm (1.5 in) top and bottom for 0.5 L, up to 11.5 cm (4.5 in) and 20.5 cm (8 in) for 56.8 L).",
    cite: A("A20.4.4, Table A20.1, A20.4.4.3"),
  });
  notes.push(
    "Absorbent (Attachment 20): Table A20.1 gives minimums; if the packaging's test report or the packing instruction calls for more, use that. Other absorbents are fine if they take the entire contents. Absorbent isn't cushioning: cushion and secure the inner packagings separately (A20.4.4–A20.4.5)."
  );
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

  if (afman && liquid) absorbentSteps({ item, pkg, inner, quantity, packaging, notes });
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
    if (plan.eq?.applies) {
      skipped.push({
        item,
        reason: regKey === "afman" ? "Excepted quantity: no Shipper's Declaration needed (AFMAN A19.2.13.3)" : "Excepted quantity: no shipping paper needed by highway, rail or air (§ 173.4a(h))",
      });
      return;
    }
    if (plan.lithium?.noShippingPaper) {
      skipped.push({ item, reason: "Excepted lithium batteries: no shipping papers or Shipper's Declaration needed (§ 173.185(c) / AFMAN A3.3.9.2.3)" });
      return;
    }
    const box = cylinderBox(pkg);
    const overpacked = box?.role === "overpack";
    const boxes = num(pkg.count) || 1;
    lines.push({
      ...newLine(item, regKey),
      psn: pkg.psn || "",
      technicalName: pkg.technicalName || "",
      // an overpack's packages are the cylinders in it (AFMAN Table A17.1 Key 16.1.6)
      packages: String(overpacked ? boxes * box.perBox : boxes),
      ...(overpacked ? { overpack: overpackText(boxes) } : {}),
      // an article goes on the declaration as what it is ("808 Generator"), not as a packaging
      packageType: plan.article ? (pkg.description || "").trim() || plan.container.declarationType : overpacked ? "Cylinder" : plan.container.gasCart ? "Cylinders mounted on a cart" : plan.container.cryo ? CRYO_CARTS[pkg.cryoCart]?.short || plan.container.declarationType : plan.container.declarationType,
      article: Boolean(plan.article),
      // fuel, batteries … for Additional Handling Information
      ...(plan.article ? { details: Object.fromEntries(ARTICLE_DETAIL_KEYS.map((k) => [k, pkg[k] ?? ""])) } : {}),
      quantity: box && !overpacked ? String(+(num(pkg.innerQty) * box.perBox).toFixed(3) || "") : perPackage(pkg, plan.single),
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
