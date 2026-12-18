// Liquid oxygen (LOX) and liquid nitrogen (LIN) carts, trailers and tanks: AFMAN 24-604 A6.11.
//
//   A6.11.2     prepared per T.O. 37C2-8-1-127, built for low-temperature liquefied gas and air
//               shipment, filled to Figure A3.4, connected to the aircraft's overboard vent
//               (A3.3.2.16.2), accessories protected; the authorized containers are listed in
//               A6.11.2.1–A6.11.2.18
//   A3.3.2.16   pressure relief and control (A3.3.2.16.1), the vent hose kit and instructions
//               (A3.3.2.16.2)
//   A14.4.2.3   orientation arrows and "VENT RATE ** SCFH"
//   A15.4.2.1   an "OXYGEN" label may replace the 2.2 and 5.1 labels
//   A22.1.3     passengers in the compartment with an oxygen-displacing gas need supplemental oxygen

const A = (n) => `AFMAN 24-604, ${n}`;

/** The cryogenic carts, trailers and tanks A6.11.2 authorizes. mount: how it's drawn. */
export const CRYO_CARTS = {
  tmu70: {
    label: "TMU-70/M LOX servicing trailer (MIL-A-85415)",
    short: "TMU-70/M LOX servicing trailer",
    text: "TMU-70/M (MIL-A-85415) LOX servicing trailer, equipped with an absolute pressure relief valve",
    cite: "A6.11.2.8",
    mount: "trailer",
    loxOnly: true,
  },
  tmu27: {
    label: "TMU-27M, MIL-T-38170 or MA-1 trailer-mounted container, 50 gal (189 L)",
    short: "TMU-27M trailer-mounted container",
    text: "Type TMU-27M, MIL-T-38170 or MA-1 trailer-mounted container, 189 L (50 gal)",
    cite: "A6.11.2.2",
    mount: "trailer",
    note: "MIL-T-38170 container: vented to the outside of the aircraft. Monitor the vent valve so the pressure doesn't build over 40 psig, vent it down to 5 psig whenever necessary in flight, and close the valve when not venting (A6.11.2.13).",
  },
  trailer500: {
    label: "500 gal LIN/LOX trailer (NSN 3655-01-626-3554RN / -3553RN)",
    short: "500 gal LIN/LOX trailer",
    text: "500 gal LIN/LOX trailer, NSN 3655-01-626-3554RN or 3655-01-626-3553RN, from partial to total capacity",
    cite: "A6.11.2.18",
    mount: "trailer",
    note: "Up to three 500 gal LIN/LOX trailers per aircraft, each connected to the overboard vent system (A6.11.2.18).",
  },
  tmu24e: {
    label: "TMU-24E storage and transfer tank on a cargo pallet, 400 gal (1,514 L)",
    short: "TMU-24E tank on pallet",
    text: "TMU-24E (MIL-T-27720) liquid oxygen or nitrogen storage and transfer tank, 1,514 L (400 gal), mounted on an aircraft cargo pallet",
    cite: "A6.11.2.9",
    mount: "pallet",
  },
  nru5e: {
    label: "NRU-5/E air-transportable tank, 400 gal (1,514 L)",
    short: "NRU-5/E tank",
    text: "NRU-5/E air-transportable 1,514 L (400 gal) tank (MIL-T-38261)",
    cite: "A6.11.2.6",
    mount: "skid",
  },
  c1: {
    label: "C-1 container, 500 gal (1,892 L)",
    short: "C-1 container",
    text: "C-1 container, 1,892 L (500 gal)",
    cite: "A6.11.2.3",
    mount: "skid",
  },
};

/** Liquid oxygen or liquid nitrogen: the gases A6.11.2's carts carry. */
export const isLoxLin = (item) => ["UN1073", "UN1977"].includes(item?.un);
export const isLox = (item) => item?.un === "UN1073";

/** Packaging steps, marks, notes and warnings for a LOX/LIN cart. */
export function cryoCartRules(item, pkg) {
  const cart = CRYO_CARTS[pkg.cryoCart];
  const lox = isLox(item);
  const packaging = [];
  const marks = [];
  const notes = [];
  const warnings = [];

  if (!isLoxLin(item)) warnings.push("The A6.11.2 carts and tanks are for liquid oxygen or liquid nitrogen. Use a DOT 4L cylinder or another A6.11.2 container for this gas.");
  if (!cart) warnings.push("Choose the cart, trailer or tank: only the types listed in A6.11.2 are authorized.");
  else if (cart.loxOnly && !lox) warnings.push(`The ${cart.short} is a LOX servicing trailer (${cart.cite}). For liquid nitrogen, use a container A6.11.2 lists for it.`);

  packaging.push(
    cart
      ? { text: `${cart.text}: authorized for air shipment.`, cite: A(cart.cite) }
      : { text: "An authorized cryogenic container from the A6.11.2 list.", cite: A("A6.11.2") },
    {
      text: "Prepare it per T.O. 37C2-8-1-127: built for low-temperature liquefied gas and strong enough for air shipment and handling. Protect the valves, gauges and other accessories against damage.",
      cite: A("A6.11.2"),
    },
    { text: "Fill no higher than the Figure A3.4 filling density.", cite: A("A3.3.2.6.8.2, A6.11.2") },
    {
      text: "Working pressure relief device(s), placed so venting can't freeze them, and a pressure control system that keeps it from becoming liquid full.",
      cite: A("A3.3.2.16.1.6, A3.3.2.16.1.7, A3.3.2.16.1.9"),
    },
    {
      text: `Connect it to the aircraft's overboard vent system. Provide at least 4.6 m (15 ft) of 25.4 mm (1 in) inside-diameter tubing or hose compatible with the product${lox ? " (no rubber tubing for liquid oxygen)" : ""}, enough clamps for the unit, the aircraft vent adapter and any other hoses (no sealing compound), and T fittings with extra hose to manifold two or more units to one vent. Route it free of kinks, sharp bends and restrictions.`,
      cite: A("A3.3.2.16.2.1–A3.3.2.16.2.3, A6.11.2"),
    },
    {
      text: "Give the venting instructions in the Additional Handling Information of the Shipper's Declaration, unless they're in a separate instruction with the shipment or attached to the cart. The aircrew monitors the vent valves in flight.",
      cite: A("A3.3.2.16.2, A17.5.2"),
    },
    { text: "Load, stow and handle it upright, the way its orientation arrows point.", cite: A("1.8.5, A14.4.2.3") }
  );

  marks.push(
    {
      key: "arrows",
      text: "Orientation arrows (↑↑) and THIS END UP",
      detail: "Orientation arrows showing the upright position, with any special orientation instructions (e.g. THIS END UP).",
      cite: A("A14.4.2.3"),
    },
    {
      key: "ventRate",
      text: "VENT RATE __ SCFH",
      detail: "The total venting rate in standard cubic feet per hour, on the top head or valve protection band, letters at least ½ in (12.7 mm) high.",
      cite: A("A14.4.2.3"),
    }
  );

  if (cart?.note) notes.push(cart.note);
  notes.push(
    lox
      ? "Liquid oxygen: keep it in a cool, well-ventilated place, out of direct sun, and away from fire hazards, grease, oil and other organic or easily oxidized material. Avoid direct contact (A6.11.1)."
      : "Keep it in a cool, well-ventilated place, out of direct sun and away from fire hazards. Avoid direct contact (A6.11.1)."
  );
  if (lox)
    notes.push("Labels: an “OXYGEN” label (same letter size and color as the oxidizer label) may replace the oxidizer label, or both the 2.2 and 5.1 labels (A15.4.2.1).");
  else
    notes.push("Liquid nitrogen displaces oxygen: passengers in the same compartment need serviceable supplemental oxygen for everyone, beyond the aircraft's emergency oxygen (A22.1.3).");
  return { cart, packaging, marks, notes, warnings };
}
