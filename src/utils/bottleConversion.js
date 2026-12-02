// Gas bottle conversion: the legacy "Bottle Conversion Page" spreadsheet method.
//
// Net gas (kg) from cylinder pressure, internal cylinder dimensions, the gas's specific
// gravity and the number of identical cylinders. The workbook's own constants are kept
// (π = 3.142, 0.00512, 0.4536) so the results match it; this is an estimate that ignores
// temperature, compressibility and phase changes (liquefied gases).

export const BOTTLE_CONSTANTS = {
  pi: 3.142,
  cubicInchesPerCubicFoot: 1728,
  gasWeightFactor: 0.00512,
  kilogramsPerPound: 0.4536,
  kpaPerPsi: 6.894757293168361,
};

// "Properties of Common Gases" sheet (Methyl Chloride spelled correctly; value unchanged)
export const BOTTLE_GASES = [
  { name: "Acetylene", sg: 0.897 },
  { name: "Air", sg: 1.0 },
  { name: "Ammonia", sg: 0.587 },
  { name: "Argon", sg: 1.377 },
  { name: "Carbon Dioxide", sg: 1.516 },
  { name: "Carbon Monoxide", sg: 0.965 },
  { name: "Ethylene", sg: 0.967 },
  { name: "Helium", sg: 0.138 },
  { name: "Hydrochloric Acid", sg: 1.256 },
  { name: "Hydrogen", sg: 0.069 },
  { name: "Methane", sg: 0.553 },
  { name: "Methyl Chloride", sg: 1.738 },
  { name: "Nitric Oxide", sg: 1.034 },
  { name: "Nitrogen", sg: 0.966 },
  { name: "Nitrous Oxide", sg: 1.518 },
  { name: "Oxygen", sg: 1.103 },
  { name: "Steam", sg: 0.623 },
  { name: "Sulfur Dioxide", sg: 2.208 },
];

export const BOTTLE_DEFAULTS = { gas: "Oxygen", count: "1", radius: "1.75", height: "10", pressure: "1410", pressureUnit: "psi" };

export const gasGravity = (name) => BOTTLE_GASES.find((g) => g.name === name)?.sg;

/** A finite number from a form value, or null when it's empty or not a number. */
const toNumber = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/** Field messages for invalid inputs ({} when everything is valid). */
export function validateBottle(input) {
  const errors = {};
  if (gasGravity(input.gas) === undefined) errors.gas = "Choose a gas from the list.";
  const count = toNumber(input.count);
  if (count === null || !Number.isInteger(count) || count < 1) errors.count = "Enter a whole number of cylinders, 1 or more.";
  const radius = toNumber(input.radius);
  if (radius === null || radius <= 0) errors.radius = "Enter a radius greater than 0 inches.";
  const height = toNumber(input.height);
  if (height === null || height <= 0) errors.height = "Enter a height greater than 0 inches.";
  const pressure = toNumber(input.pressure);
  if (pressure === null || pressure < 0) errors.pressure = `Enter a pressure of 0 ${input.pressureUnit === "kpa" ? "kPa" : "PSI"} or more.`;
  if (input.pressureUnit !== "psi" && input.pressureUnit !== "kpa") errors.pressure = "Choose PSI or kPa.";
  return errors;
}

/**
 * The workbook's calculation at full precision, or { errors } when an input is invalid.
 * Volume includes the cylinder count once; gas weight is built from that total volume.
 */
export function bottleConversion(input) {
  const errors = validateBottle(input);
  if (Object.keys(errors).length) return { errors };
  const { pi, cubicInchesPerCubicFoot, gasWeightFactor, kilogramsPerPound, kpaPerPsi } = BOTTLE_CONSTANTS;
  const specificGravity = gasGravity(input.gas);
  const count = toNumber(input.count);
  const radius = toNumber(input.radius);
  const height = toNumber(input.height);
  const pressure = toNumber(input.pressure);
  const pressurePsi = input.pressureUnit === "kpa" ? pressure / kpaPerPsi : pressure;

  const volumePerCylinderIn3 = height * radius * radius * pi;
  const totalVolumeIn3 = volumePerCylinderIn3 * count;
  const totalVolumeFt3 = totalVolumeIn3 / cubicInchesPerCubicFoot;
  const totalGasLb = pressurePsi * totalVolumeFt3 * specificGravity * gasWeightFactor;
  const totalGasKg = totalGasLb * kilogramsPerPound;

  const result = { specificGravity, pressurePsi, volumePerCylinderIn3, totalVolumeIn3, totalVolumeFt3, totalGasLb, totalGasKg };
  // very large entries could overflow: never hand back Infinity or NaN
  if (!Object.values(result).every(Number.isFinite)) return { errors: { form: "These values are too large to calculate. Check the entries." } };
  return { result };
}

/** Fixed decimals for display (full precision is kept for the calculation). */
export const fixed = (n, digits) => (Number.isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "—");
