// Packages loaded in a freight container: an ISU (Internal airlift/helicopter Slingable Unit)
// as used at a Cargo Deployment Function, a CONEX, MILVAN, QUADCON and the like.
//
// AFMAN 24-604:
//   1.10.2  a freight container isn't the outer packaging or an overpack: everything inside is
//           packaged, marked and labeled as the manual says, and restrained against shifting
//   1.10.3  mark and label each package inside (and per MIL-STD-129)
//   1.10.5  contents compatible per Attachment 18
//   1.10.8  stow packages so their marks and labels show, as far as possible
//   1.11    hazardous materials next to the door, where the aircrew can reach them in flight;
//           only 1.11.1–1.11.9 may go in a container the aircrew can't get into
//   A14.3.8 the container needs no shipping name or UN number, but a label for each hazard
//           class/division inside and Cargo Aircraft Only if any of it is; a marking board may be
//           used (A14.3.11, A15.1.6, A15.3.7)
//   463L pallet (not a container: no 1.11 access question, no container labels): 1.10.1, 1.10.6,
//           1.10.8 (marks and labels visible), A14.1.4/A15.1.6 (a marking board when they can't be),
//           A15.2.5, A15.4.1, A18.2.4 (O: a pallet position apart), 1.8.4 (food), A13.4.2.4 (vehicles)
//   Vehicles and SE inside: drain the fuel, purge below 38 °C flash point, take out wet
//   batteries (A13.4.2.10, A13.4.3.3, A13.20.2.7, A13.20.3.2, A7.11.2.8)

import { checkLoad } from "./compatibility";
import { articleFuelKind as fuelKind, articleKind } from "./articles";
import { division } from "./quantities";

export const FREIGHT_CONTAINERS = {
  isu90: { label: "ISU-90", name: "ISU-90", height: 90 },
  isu70: { label: "ISU-70", name: "ISU-70", height: 70 },
  isu60: { label: "ISU-60", name: "ISU-60", height: 60 },
  other: { label: "Other freight container (CONEX, MILVAN, QUADCON …)", name: "Freight container", height: 90 },
  pallet463l: { label: "463L pallet", name: "463L pallet", height: 96, pallet: true },
};

const CITE = (n) => `AFMAN 24-604, ${n}`;

// Fuels with a flash point below 38 °C (100 °F): purge them too, not just drain
export const LOW_FLASH_FUELS = ["gasoline", "mixGas", "e85", "jp4", "avgas", "methanol", "ethanol"];
const FUEL_LEVEL = { purged: 0, residual: 1, quarter: 2, half: 3, threeQuarter: 4, full: 5 };
const WET = ["wet", "wetAlkali"];

/**
 * May this package ride where the aircrew can't get to it (1.11.1–1.11.9)?
 * { status: "ok" | "conditional" | "no", text, cite }
 */
export function inaccessibleRule(item, pkg = {}) {
  const d = division(item.hazardClass) || "";
  const cls = (item.hazardClass || "").replace(/\s/g, "");
  const kind = articleKind(item);
  const ok = (text, n) => ({ status: "ok", text, cite: CITE(n) });
  const cond = (text, n) => ({ status: "conditional", text, cite: CITE(n) });

  if (item.un === "UN1044") return ok("Fire extinguishers secured in holders or brackets, or packaged per the manual.", "1.11.2");
  if (kind) {
    const fk = fuelKind(kind);
    const fuel = pkg.fuel || (fk ? "residual" : "");
    const upright = " Secure installed batteries upright.";
    if (fk === "gas")
      return fuel === "purged"
        ? ok(`Gas emptied from the tanks, lines and regulator.${upright}`, "1.11.3")
        : { status: "no", text: "1.11.3 covers vehicles and SE drained of liquid fuel. Empty the gas, or stow it where the aircrew can reach it.", cite: CITE("1.11.3") };
    if (fk === "liquid") {
      const low = LOW_FLASH_FUELS.includes(pkg.fuelType);
      if (low && fuel !== "purged")
        return { status: "no", text: "Fuel with a flash point below 38 °C (100 °F): drain and purge it.", cite: CITE("1.11.3") };
      if (FUEL_LEVEL[fuel] > FUEL_LEVEL.residual)
        return { status: "no", text: "Completely drain the fuel (no more than 500 mL / 17 oz left) and seal the lines and tank.", cite: CITE("1.11.3") };
      return ok(`Drained${low ? " and purged" : " to 500 mL (17 oz) or less"}, lines and tank sealed.${upright}`, "1.11.3");
    }
    if (kind === "machinery") return cond("Mechanical apparatus: allowed when drained and secured as 1.11.3 says.", "1.11.3");
    return ok(`Vehicles, SE or other mechanical apparatus.${upright}`, "1.11.3");
  }
  if (["UN2990", "UN3072"].includes(item.un)) return ok("Life-saving appliances packaged per the manual.", "1.11.4");
  if (d === "7" || item.un === "UN2807" || /THERMOMETER/i.test(item.name || "")) return ok("Radioactive material, magnetized material or thermometers.", "1.11.5");
  if (cls === "1.4S") return ok("Division 1.4S packaged per the manual.", "1.11.6");
  if (d[0] === "1") return cond("Only if it's secured for air movement per the item's service drawing or technical manual.", "1.11.9");
  if (d === "2.2") return cond("Non-flammable gas or non-flammable aerosol: only in a strong outer container.", "1.11.7");
  if (/^ID\s?8000$/i.test(item.un || "")) return cond("Consumer commodities: only if none contains a liquid or a flammable gas.", "1.11.8");
  return { status: "no", text: "Not on the 1.11 list: stow it next to the door where the aircrew can reach it in flight.", cite: CITE("1.11") };
}

/**
 * What the freight container needs, from what's packed in it.
 *   entries: [{ pkg, item, plan }]   (plan from packagingPlan)
 * -> { container, labels, rows, warnings, notes }
 */
export function freightContainerPlan({ type, accessible = true, entries, chapter3 = false }) {
  const container = FREIGHT_CONTAINERS[type] || FREIGHT_CONTAINERS.other;
  const pallet = Boolean(container.pallet);
  const warnings = [];
  const notes = [];
  const labels = [];
  const addLabel = (code, from) => {
    const l = labels.find((x) => x.code === code);
    if (l) l.from.push(from);
    else labels.push({ key: code === "CAO" ? "cao" : `hazard-${code}`, code, from: [from] });
  };

  const rows = entries.map(({ pkg, item, plan }) => {
    const name = `${item.un} ${item.name}`.trim();
    const regulated = !plan.blocked && !plan.article?.nonRegulated && !plan.eq?.applies;
    if (plan.blocked) warnings.push(`${name}: can't be shipped as entered (${plan.blocked}), so it can't go in the ${container.name} either.`);
    if (regulated) {
      // an unpackaged article carries no label of its own; the container still shows its class
      const codes = plan.labels.filter((l) => l.key.startsWith("hazard-")).map((l) => l.code);
      (codes.length ? codes : plan.article ? [item.hazardClass] : []).forEach((c) => addLabel(c, item.un));
      // A15.3.2: no Cargo Aircraft Only label on a Chapter 3 (A17.3 mobility) shipment
      if (!chapter3 && (plan.cao || plan.labels.some((l) => l.key === "cao"))) addLabel("CAO", item.un);
    }

    // vehicles and equipment in a freight container, or on a pallet
    const kind = articleKind(item);
    if (pallet && kind && regulated) {
      const fuel = pkg.fuel || (fuelKind(kind) ? "residual" : "");
      if (kind.startsWith("vehicle") && fuelKind(kind) === "liquid" && FUEL_LEVEL[fuel] > FUEL_LEVEL.residual)
        warnings.push(`${name}: when palletized, drain the fuel tanks, unless it's palletized because of the aircraft's subfloor requirements (A13.4.2.4).`);
    } else if (kind && regulated) {
      const fk = fuelKind(kind);
      const fuel = pkg.fuel || (fk ? "residual" : "");
      const fuelCite = kind.startsWith("vehicle") ? "A13.4.2.10" : kind === "engineOther" ? "A13.20.2.7" : "A7.11.2.8";
      if (fk === "liquid" && FUEL_LEVEL[fuel] > FUEL_LEVEL.residual)
        warnings.push(`${name}: in a freight container, drain the fuel tank (${fuelCite}).`);
      if (fk === "liquid" && LOW_FLASH_FUELS.includes(pkg.fuelType) && fuel !== "purged")
        warnings.push(`${name}: the fuel's flash point is below 38 °C (100 °F), so purge the tank and fuel system as well (${fuelCite}).`);
      if (fk === "gas" && fuel !== "purged") warnings.push(`${name}: empty the gas from the tanks, lines and regulator before it goes in the container (${fuelCite}).`);
      if (WET.includes(pkg.battery))
        warnings.push(
          `${name}: take out the wet (acid or alkali) battery and package it per A12.4. Packaged wet batteries only go in the container if the aircrew can reach them (${kind.startsWith("vehicle") ? "A13.4.3.3" : "A13.20.3.2"}).`
        );
    }

    const access = inaccessibleRule(item, pkg);
    if (!pallet && !accessible && regulated && access.status === "no") warnings.push(`${name}: ${access.text} (${access.cite}).`);
    return { pkg, item, plan, name, regulated, access };
  });

  // Attachment 18 among the contents (1.10.5)
  const loaded = rows.filter((r) => r.regulated);
  const { pairs } = checkLoad(
    loaded.map((r, i) => ({ key: i, item: r.item, eq: !!r.pkg.exceptedQuantity })),
    chapter3 ? "afman3" : "afman2"
  );
  pairs
    .filter((p) => p.level === "X" || p.level === "O")
    .forEach((p) => {
      const a = loaded[p.a.key].name;
      const b = loaded[p.b.key].name;
      warnings.push(
        pallet
          ? p.level === "X"
            ? `${a} and ${b} may not be loaded, transported or stored together (A18.2.3): they can't share this pallet.`
            : `${a} and ${b} must be a 463L pallet position or 2.2 m (88 in) apart in all directions (A18.2.4): build them on separate pallets, not adjoining ones.`
          : p.level === "X"
            ? `${a} and ${b} may not be loaded together (Attachment 18): put them in separate containers.`
            : `${a} and ${b} must be separated by a 463L pallet position or 2.2 m (88 in) in all directions (A18.2.4); that's not possible inside one ${container.name}, so load them in separate containers.`
      );
    });

  if (pallet) palletNotes(loaded, notes);
  else {
    notes.push(
      `The ${container.name} isn't the outer packaging or an overpack: pack, mark and label every item inside as shown above, and restrain the contents against horizontal and vertical shifting (1.10.2, 1.10.3).`,
      accessible
        ? "Stow the hazardous materials next to the door so the aircrew can see and reach them in flight. Give the key or combination of a locked, unescorted container to the aircraft commander (1.11)."
        : "The aircrew can't reach the contents, so only the items on the 1.11.1–1.11.9 list may go inside (see the table).",
      "Place packages so their marks and labels show (1.10.8). For like items, one visible package is enough; for different hazards, at least one package of each (1.10.8.1, 1.10.8.2).",
      "The container needs no shipping name or UN number of the contents (A14.3.8). The labels can go on the container itself or on a marking board (A14.3.11, A15.1.6, A15.3.7).",
      "MIL-STD-129R: every shipment unit inside documented with its own TCN keeps its own MSL (5.3.2.10). A loaded SEAVAN or other unitized load documented as one consolidated shipment unit is exempt from identification marking and carries its MSL on the seal or at the rear (section 5, note 2; 5.3.2.10). A consolidation container for several consignees is marked “MULTIPLE DODAACS” below its identification marking (5.10.15)."
    );
    if (loaded.some((r) => (division(r.item.hazardClass) || "")[0] === "1"))
      notes.push(
        "Explosives may only be unpackaged in a freight container when secured per a service drawing approved for air movement (A5.2.3). Then Key 16 shows the total NEW per PSN/UN number, e.g. “In ISU X 30 Kg N.E.W.” (Table A17.1, Key 16.1.4.5)."
      );
    if (loaded.some((r) => division(r.item.hazardClass) === "7"))
      notes.push(
        "Radioactive material: the container's TI is the sum of the packages' TIs or a measurement at 1 m multiplied by the Table A3.4 factor for its largest cross-section (A3.3.7.7.1.1.2, A3.3.7.7.1.2). The CSI is the sum of the packages' CSIs (A3.3.7.7.2)."
      );
  }

  // the Cargo Aircraft Only label after the hazard labels
  labels.sort((a, b) => (a.code === "CAO") - (b.code === "CAO"));
  if (chapter3 && entries.some(({ plan }) => plan.cao))
    notes.push(`Chapter 3: no Cargo Aircraft Only label on the ${pallet ? "packages or the marking board" : "container"} (A15.3.2). If the shipment is diverted to nontactical airlift (A17.3.5), apply it.`);
  return { container, labels, rows, warnings, notes };
}

/** What to check on a 463L pallet build-up: notes for the loaded rows. */
function palletNotes(loaded, notes) {
  const has = (test) => loaded.some((r) => test(r.item, division(r.item.hazardClass) || ""));
  notes.push(
    "A 463L pallet isn't packaging: every package on it is packed, marked and labeled as shown above (1.10.7). Build the load as stable as a single container (1.10.1), without fiberboard or plywood sideboards unless the manual calls for them (1.10.6).",
    "Place packages so their marks and labels face out and can be seen (1.10.8, A14.1.3, A15.2.5). Like items with the same classification: one package with visible labels is enough (1.10.8.1, A14.1.4). Different hazard classifications: at least one package of each with its labels visible (1.10.8.2).",
    "When a package's marks or labels can't be seen (in the middle of the pallet), put the labels for each hazard class on a marking board on the pallet (A15.1.6, A14.1.4).",
    "Packages with orientation arrows: upright, closures up (1.8.5).",
    "No liquid or toxic hazardous materials on the same pallet as food or MREs; if operations require solids with food, keep them at least 44 in apart and never above the food (1.8.4, A3.3.6.1.6).",
    "MIL-STD-129R: a loaded 463L pallet isn't a palletized unit load for identification marking (Table III), so each package keeps its own identification marking and MSL."
  );
  if (has((i, d) => d[0] === "1"))
    notes.push("Class 1: for like items with the same division and compatibility group, only one set of hazard labels needs to be applied and visible (A15.4.1).");
  if (has((i, d) => d === "7"))
    notes.push("Radioactive Yellow-II and Yellow-III: at least 2 pallet positions (176 in) from people, and 9 m (30 ft) if the aircraft's total TI is over 50 (A3.3.7.5.4).");
  if (has((i) => i.un === "UN1845"))
    notes.push("Dry ice: passengers forward of it, at least one full pallet position away, and nobody in the same pallet position (A3.3.9.6.2, A3.3.9.6.3).");
}
