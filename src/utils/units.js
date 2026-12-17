// Unit conversions for the converter calculator: mass, volume and pressure, with exact
// factors (NIST Handbook 44: 1 lb = 0.45359237 kg, 1 US gal = 231 in³ = 3.785411784 L).
// A liquid's volume and mass convert through its specific gravity (density relative to water).

export const DIMENSIONS = {
  mass: { label: "Weight (mass)", base: "kg" },
  volume: { label: "Volume", base: "L" },
  pressure: { label: "Pressure", base: "kPa" },
};

/** factor: how many of the base unit (kg, L or kPa) one of this unit is. */
export const UNITS = {
  mg: { sym: "mg", label: "milligrams (mg)", dim: "mass", factor: 1e-6 },
  g: { sym: "g", label: "grams (g)", dim: "mass", factor: 1e-3 },
  kg: { sym: "kg", label: "kilograms (kg)", dim: "mass", factor: 1 },
  t: { sym: "t", label: "metric tons (t)", dim: "mass", factor: 1000 },
  oz: { sym: "oz", label: "ounces (oz)", dim: "mass", factor: 0.028349523125 },
  lb: { sym: "lb", label: "pounds (lb)", dim: "mass", factor: 0.45359237 },
  ton: { sym: "short tons", label: "short tons (2,000 lb)", dim: "mass", factor: 907.18474 },

  mL: { sym: "mL", label: "milliliters (mL)", dim: "volume", factor: 1e-3 },
  L: { sym: "L", label: "liters (L)", dim: "volume", factor: 1 },
  m3: { sym: "m³", label: "cubic meters (m³)", dim: "volume", factor: 1000 },
  floz: { sym: "fl oz", label: "US fluid ounces (fl oz)", dim: "volume", factor: 0.0295735295625 },
  pt: { sym: "pt", label: "US pints (pt)", dim: "volume", factor: 0.473176473 },
  qt: { sym: "qt", label: "US quarts (qt)", dim: "volume", factor: 0.946352946 },
  gal: { sym: "gal", label: "US gallons (gal)", dim: "volume", factor: 3.785411784 },
  in3: { sym: "in³", label: "cubic inches (in³)", dim: "volume", factor: 0.016387064 },
  ft3: { sym: "ft³", label: "cubic feet (ft³)", dim: "volume", factor: 28.316846592 },

  kPa: { sym: "kPa", label: "kilopascals (kPa)", dim: "pressure", factor: 1 },
  MPa: { sym: "MPa", label: "megapascals (MPa)", dim: "pressure", factor: 1000 },
  bar: { sym: "bar", label: "bar", dim: "pressure", factor: 100 },
  psi: { sym: "psi", label: "pounds per square inch (psi)", dim: "pressure", factor: 6.894757293168361 },
  atm: { sym: "atm", label: "atmospheres (atm)", dim: "pressure", factor: 101.325 },
};

/** Which kinds of quantity each physical state is measured in. */
export const STATES = {
  solid: { label: "Solid", dims: ["mass"], from: "lb", to: "kg" },
  liquid: { label: "Liquid", dims: ["volume", "mass"], from: "gal", to: "L" },
  gas: { label: "Gas", dims: ["mass", "volume", "pressure"], from: "psi", to: "kPa" },
};

export const unitsFor = (state, dim) => Object.keys(UNITS).filter((u) => UNITS[u].dim === dim && STATES[state].dims.includes(dim));

/**
 * Convert value from one unit to another. Volume ↔ mass (liquids) needs the specific gravity:
 * 1 L of water is 1 kg, so kg = L × SG. Returns null when the conversion isn't possible.
 */
export function convert(value, from, to, { sg } = {}) {
  const v = typeof value === "number" ? value : parseFloat(value);
  const a = UNITS[from];
  const b = UNITS[to];
  if (!Number.isFinite(v) || !a || !b) return null;
  const base = v * a.factor;
  if (a.dim === b.dim) return base / b.factor;
  const g = typeof sg === "number" ? sg : parseFloat(sg);
  if (!(g > 0)) return null;
  if (a.dim === "volume" && b.dim === "mass") return (base * g) / b.factor;
  if (a.dim === "mass" && b.dim === "volume") return base / g / b.factor;
  return null;
}

/** A readable number: up to 6 significant figures, no exponent for everyday sizes. */
export function formatQuantity(n) {
  if (n === null || !Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e9 || abs < 1e-6) return n.toExponential(4);
  const digits = Math.max(0, 5 - Math.floor(Math.log10(abs)));
  return n.toLocaleString("en-US", { maximumFractionDigits: Math.min(digits, 8) });
}
