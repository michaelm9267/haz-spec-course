import React from "react";
import ClassCard from "../components/ClassCard";
import { normaliseItem } from "./cfr";
import { cfrExceptedQuantity, cfrLimitedQuantity } from "../utils/quantities";
import { FEDEX as variations, VARIATION_TEXT, fedexRefuses, fedexVariations } from "../utils/fedex";

// IATA DGR (air), built without IATA's licensed data:
//  - identification (UN/ID number, proper shipping name, class, subsidiary hazards,
//    packing group) from the UN-numbered entries of the 49 CFR § 172.101 table, which
//    is harmonised with the UN Model Regulations Dangerous Goods List that the IATA
//    list is based on. Domestic-only entries (NA numbers, symbol "D") are left out.
//  - passenger / cargo aircraft quantity limits and A special provisions from 49 CFR,
//    shown as reference values only.
//  - IATA packing instructions are NOT included; the shipper enters them from the DGR.
//  - FedEx Express operator variations (FX) from FedEx's published list.

const isIataEntry = (row) => /^(UN|ID)\d{4}$/.test(row.un) && !row.symbols.includes("D");

const aCodes = (item) => item.provisionCodes.filter((c) => /^A\d+$/.test(c));

const iata = {
  key: "iata",
  name: "IATA DGR",
  description: "International air transport (IATA Dangerous Goods Regulations), built from public data",
  forbiddenLabel: "Forbidden for air transport",
  tabs: {
    items: "List of Dangerous Goods",
    provisions: "Special Provisions (A)",
    variations: `FedEx Variations (${variations.edition})`,
  },
  symbols: {
    G: "★ A technical name is required in parentheses with the proper shipping name.",
    "+": "Proper shipping name, class and packing group are fixed for this entry.",
  },

  async load() {
    const [hmt, provisions, meta] = await Promise.all([
      import("../data-file/cfr/hmt.json"),
      import("../data-file/cfr/special-provisions.json"),
      import("../data-file/cfr/meta.json"),
    ]);
    const provisionList = provisions.default
      .filter((p) => /^A\d+$/.test(p.provision))
      .map((p) => ({ code: p.provision, details: p.details }));
    const asOf = new Date(`${meta.default.asOf}T00:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    return {
      items: hmt.default.filter(isIataEntry).map(normaliseItem),
      provisions: provisionList,
      provisionMap: new Map(provisionList.map((p) => [p.code, p.details])),
      substances: [],
      variations: variations.variations,
      sourceNote:
        `Built from public data: UN/ID entries of the 49 CFR § 172.101 table (eCFR, ${asOf}), harmonised with the UN Model Regulations list that IATA uses; ` +
        `aircraft limits and A provisions from 49 CFR as reference values; FedEx Express variations ${variations.edition}. ` +
        "IATA packing instructions and IATA-only limits are not included. Verify every entry against the current IATA DGR.",
      provisionsMissingText: "Not defined in the 49 CFR text of § 172.102. Check the IATA DGR, Subsection 4.4.",
    };
  },

  itemColumns: [
    { key: "un", header: "UN/ID", width: "6rem" },
    { key: "name", header: "Proper Shipping Name", render: (i) => `${i.name}${i.symbols.includes("G") ? " ★" : ""}` },
    { key: "hazardClass", header: "Class", width: "5rem" },
    { key: "labels", header: "Hazard labels", width: "8rem", render: (i) => i.raw.labels },
    { key: "pg", header: "PG", width: "4rem" },
    { key: "sp", header: "SP", width: "8rem", render: (i) => aCodes(i).join(", ") },
    { key: "pax", header: "Pax aircraft (ref.)", width: "8rem", render: (i) => i.raw.qtyPassenger },
    { key: "cao", header: "CAO (ref.)", width: "8rem", render: (i) => i.raw.qtyCargo },
    {
      key: "fedex",
      header: "FedEx",
      width: "7rem",
      render: (i) => {
        const v = fedexVariations(i);
        if (!v.length) return "";
        const codes = [...new Set(v.map((x) => x.code))].join(", ");
        return fedexRefuses(i) ? `Not accepted (${codes})` : codes;
      },
    },
  ],

  filterItem: (i, q) => [i.un, i.name, i.hazardClass, i.raw.labels].some((f) => f.toLowerCase().includes(q)),

  // 49 CFR air rules as the closest public reference
  quantityCards: (i) => [cfrExceptedQuantity(i), cfrLimitedQuantity(i)[1]],

  detailFields: (i) => [
    { label: "Packing group", value: i.pg || "None" },
    { label: "Hazard labels", value: i.raw.labels || "—" },
    { label: "Special provisions (A)", value: aCodes(i).join(", ") || "None" },
    { label: "Packing instruction", value: "See the current IATA DGR, Subsection 4.2 (licensed data, not included)" },
    { label: "Passenger aircraft limit (49 CFR ref.)", value: i.raw.qtyPassenger || "—" },
    { label: "Cargo aircraft only limit (49 CFR ref.)", value: i.raw.qtyCargo || "—" },
  ],

  ExtraSections: ({ item }) => {
    const fx = fedexVariations(item);
    return (
      <>
        {item.labels.length > 0 && (
          <section>
            <h2>Required {item.labels.length > 1 ? "labels" : "label"}</h2>
            <div className="class-cards">
              {item.labels.map((code) => (
                <ClassCard key={code} code={code} />
              ))}
            </div>
          </section>
        )}
        <section>
          <h2>FedEx Express variations ({variations.edition})</h2>
          {fx.length === 0 ? (
            <p>No entry-specific FedEx variation. FX-06 to FX-10 and FX-18 still apply to every shipment.</p>
          ) : (
            <ul>
              {fx.map((v, n) => (
                <li key={n} title={VARIATION_TEXT.get(v.code)}>
                  <strong>{v.code}</strong>: {v.why}
                </li>
              ))}
            </ul>
          )}
          <p>
            <a href={variations.source} target="_blank" rel="noreferrer">
              FedEx DG IATA Variations {variations.edition} (PDF)
            </a>
          </p>
        </section>
      </>
    );
  },
};

export default iata;
