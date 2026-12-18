// MIL-STD-129R (18 February 2014), Military Marking for Shipment and Storage: the DoD marking
// that goes with the hazmat marks of AFMAN 24-604 (which calls for it in 1.10.3).

/** Address marking for a DoD shipment: the military shipping label (MIL-STD-129R 5.2). */
export const MSL_MARK = {
  key: "address",
  text: "Military shipping label (MSL)",
  detail:
    "Address marking: an MSL with the TCN, piece number and ultimate consignee DODAAC in linear and 2D (PDF417) bar codes, plus the shipper and consignee in the clear (a DD Form 1387 in contingency operations when manual entry is the only means). On a box, right of center on the identification-marked side.",
  cite: "MIL-STD-129R, 5.2.1, 5.2.2, 5.3.2; AFMAN 24-604, Attachment 14",
};

/** Identification text marking on an exterior container (MIL-STD-129R 5.1.2). */
export const identMark = (where = "exterior container", cite = "MIL-STD-129R, 5.1.2") => ({
  key: "ident",
  text: "Identification marking",
  detail: `On the ${where}, in this order: NSN, CAGE, part number, nomenclature (required for hazardous items), quantity and unit of issue, contract or PIIN (not needed when repacked by a military installation), pack date, gross weight as “WT” in pounds, PSN and UN number, shelf life and serial numbers when applicable.`,
  cite,
});

