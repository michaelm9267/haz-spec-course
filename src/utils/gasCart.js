// Compressed gas cylinders mounted on a servicing cart or trailer (a nitrogen "bottle cart"):
// AFMAN 24-604.
//
//   A3.3.2.13    non-flammable gas cylinders (oxygen, air, nitrogen …) may ship secured in the
//                holders of equipment, protected from accidental damage; not the A3.3.2.7
//                cylinders that need an outer packaging
//   A3.3.2.3.4   valve protection: secured as an attached component of a vehicle, equipment,
//                trailer or cart so the valve can't be damaged
//   A3.3.2.5     manifolded cylinders (49 CFR 178.74, 178.75) with every valve closed
//   A3.3.2.1.4   valves tightly closed and protected
//   A3.3.2.2     DOT/UN cylinders, requalified per 49 CFR Part 180 (A3.3.2.2.2)
//   A3.3.2.6     no more than the marked service pressure at 21 °C (70 °F)
//   A3.3.2.8     MIL-STD-101 color code for DoD and DLA cylinders
//   A22.1.3      passengers with a gas that can displace oxygen need supplemental oxygen

const A = (n) => `AFMAN 24-604, ${n}`;

/** Division 2.2 (non-flammable, non-toxic) gases: what A3.3.2.13 lets ride mounted on a cart. */
// (a refrigerated liquid goes in an A6.11.2 cryogenic container instead: see cryoCart.js)
export const cartGasOk = (item) => /^2\.2/.test(String(item?.hazardClass || "").trim()) && !/REFRIGERATED LIQUID/i.test(item?.name || "");

// inert gases that can displace the oxygen in the cabin (A22.1.3)
const ASPHYXIANT = /NITROGEN|ARGON|HELIUM|NEON|KRYPTON|XENON|CARBON DIOXIDE/i;

/** Packaging steps, marks, notes and warnings for cylinders mounted on a cart. needsOuter: (spec) => bool (A3.3.2.7). */
export function gasCartRules(item, pkg, needsOuter = () => false) {
  const count = Math.max(1, Math.floor(Number(pkg.cartBottles)) || 1);
  const packaging = [];
  const marks = [];
  const notes = [];
  const warnings = [];

  if (!cartGasOk(item))
    warnings.push("A3.3.2.13 covers cylinders of non-flammable gases (Division 2.2) only. Ship flammable or toxic gas cylinders packaged as the manual says, not mounted on a cart.");
  if (needsOuter(pkg.cylSpec))
    warnings.push(`${pkg.cylSpec} cylinders need a strong outer packaging (A3.3.2.7), and A3.3.2.13 excludes them: they can't ride mounted on the cart.`);

  packaging.push(
    {
      text: `${count} cylinder${count === 1 ? "" : "s"} secured in the cart's holders (racks, cradles or straps) and protected from accidental damage. Held as an attached component of the cart, the valves need no caps when they can't be damaged in transit.`,
      cite: A("A3.3.2.13, A3.3.2.3.4"),
    },
    {
      text: `DOT- or UN-specification cylinders${pkg.cylSpec ? ` (${pkg.cylSpec})` : ""}, or ones under a DOT special permit, in good condition and within their requalification dates (49 CFR Part 180).`,
      cite: A("A3.3.2.2, A3.3.2.2.1, A3.3.2.2.2"),
    },
    { text: "Pressure at 21 °C (70 °F) no higher than each cylinder's marked service pressure.", cite: A("A3.3.2.6") },
    pkg.cartManifold
      ? { text: "Cylinders joined by a manifold: per 49 CFR 178.74 and 178.75, with every cylinder and manifold valve securely closed.", cite: A("A3.3.2.5, A3.3.2.1.4") }
      : { text: "Every cylinder valve tightly closed and protected.", cite: A("A3.3.2.1.4") },
    { text: "Cylinders color-coded to MIL-STD-101 for the gas they hold.", cite: A("A3.3.2.8") }
  );

  marks.push({
    key: "spec",
    text: "Cylinder specification marking (stamped)",
    detail: "The DOT/UN specification, service pressure and requalification date stamped on each cylinder.",
    cite: A("A3.3.2.2.2, Attachment 14"),
  });

  notes.push(
    "Handle with care: don't drop or jar the cart, and keep it in a cool, ventilated place away from heat, sparks and ignition sources (A3.3.2.1.1, A3.3.2.1.3).",
    "Mark and label the cart where the aircrew and the people unloading it can see them (1.8.3, 1.10.8)."
  );
  if (ASPHYXIANT.test(item?.name || ""))
    notes.push("This gas can displace oxygen: passengers in the same compartment need serviceable supplemental oxygen for everyone, beyond the aircraft's emergency oxygen (A22.1.3).");
  return { count, packaging, marks, notes, warnings };
}
