import React from "react";
import { MARINE_SCOPES, RADIONUCLIDE_SCOPES, itemFields, marineFields, radionuclideFields } from "../utils/searchScopes";
import { Link } from "react-router-dom";
import ClassCard from "../components/ClassCard";
import { CfrDataStatus, CfrLibrary } from "../components/CfrViews";
import { cfrHref } from "../utils/cfrRefs";
import { splitList } from "../utils/hazard";
import { cfrExceptedQuantity, cfrLimitedQuantity, division } from "../utils/quantities";
import { fedexGround } from "../utils/fedex";


/**
 * Column 8 values are § 173 section numbers ("202", "302c"), "None" (no exceptions) or blank.
 * Each section opens in HazRef's 49 CFR library, with its title.
 */
const Section173 = ({ value, titles }) => {
  if (/^\d+[a-z]?$/.test(value)) {
    const n = `173.${value}`;
    return (
      <>
        <Link to={cfrHref(n)}>§ {n}</Link>
        {titles?.get(n) ? ` — ${titles.get(n)}` : titles ? " (not found in Part 173)" : ""}
      </>
    );
  }
  if (value === "None") return "None (no packaging exceptions)";
  return value || "Blank in the § 172.101 table";
};

/** Column 9/10 values as printed; blank stays distinguishable from Forbidden or No limit. */
const shown = (v) => v || "Blank in the § 172.101 table";

export const normaliseItem = (row, id) => {
  const passengerForbidden = row.qtyPassenger === "Forbidden";
  const cargoForbidden = row.qtyCargo === "Forbidden";
  const forbidden = row.hazardClass === "Forbidden";
  return {
    id,
    un: row.un,
    name: row.name,
    symbols: row.symbols,
    hazardClass: row.hazardClass,
    subsidiaryClasses: [],
    labels: splitList(row.labels),
    // labels other than the primary hazard's are the subsidiary hazards
    subsidiaryHazards: splitList(row.labels).filter((l) => division(l) !== division(row.hazardClass)),
    pg: row.pg,
    // split on commas *and* spaces: the eCFR source has at least one missing comma ("B120 IB8")
    provisionCodes: [...new Set(row.specialProvisions.split(/[,\s]+/).filter(Boolean))],
    forbidden,
    airForbidden: !forbidden && passengerForbidden && cargoForbidden,
    cargoOnly: passengerForbidden && Boolean(row.qtyCargo) && !cargoForbidden,
    raw: row,
  };
};

const cfr = {
  key: "cfr",
  name: "49 CFR",
  description: "DOT Hazardous Materials Regulations for all modes of transport",
  forbiddenLabel: "Forbidden for transportation",
  tabs: {
    items: "Hazardous Materials Table (§172.101)",
    provisions: "Special Provisions (§172.102)",
    substances: "Hazardous Substances (40 CFR 302.4)",
  },
  symbols: {
    "+": "Proper shipping name, hazard class and packing group are fixed, whether or not the material meets the class definition.",
    A: "Subject to the regulations only when offered or intended for transportation by aircraft, unless it is a hazardous substance or hazardous waste.",
    D: "Proper shipping name is appropriate for domestic transportation but may be inappropriate for international transportation.",
    G: "One or more technical names must be entered in parentheses with the basic description (see § 172.203(k)).",
    I: "Proper shipping name is appropriate for international transportation.",
    W: "Subject to the regulations only when offered or intended for transportation by vessel, unless it is a hazardous substance or hazardous waste.",
  },

  async load() {
    const [hmt, provisions, substances, meta, sections, rads, marine] = await Promise.all([
      import("../data-file/cfr/hmt.json"),
      import("../data-file/cfr/special-provisions.json"),
      import("../data-file/cfr/hazardous-substances.json"),
      import("../data-file/cfr/meta.json"),
      import("../data-file/cfr/sections-index.json"),
      import("../data-file/cfr/radionuclides.json"),
      import("../data-file/cfr/marine-pollutants.json"),
    ]);
    const titles = new Map(sections.default.map((s) => [s.number, s.title]));
    const provisionList = provisions.default.map((p) => ({ code: p.provision, details: p.details }));
    const asOf = new Date(`${meta.default.asOf}T00:00:00`).toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    return {
      // each item carries the § 173 section titles so its packaging references can name them
      items: hmt.default.map(normaliseItem).map((it) => Object.assign(it, { sectionTitles: titles })),
      provisions: provisionList,
      provisionMap: new Map(provisionList.map((p) => [p.code, p.details])),
      substances: substances.default,
      radionuclides: rads.default,
      marinePollutants: marine.default,
      sectionTitles: titles,
      sourceNote: (
        <>
          Source: eCFR, Title 49 Parts 105–110 and 171–180 ({asOf}). <CfrDataStatus />
        </>
      ),
      provisionsMissingText: "Not defined in the text of § 172.102 (eCFR). Check the regulation.",
      provisionsLink: "#/49cfr/172.102",
    };
  },

  itemColumns: [
    { key: "symbols", header: "Sym", width: "3.5rem" },
    { key: "name", header: "Description / Proper Shipping Name" },
    { key: "hazardClass", header: "Class", width: "6rem" },
    { key: "un", header: "ID No.", width: "6rem" },
    { key: "pg", header: "PG", width: "4rem" },
    { key: "labels", header: "Labels", render: (i) => i.raw.labels },
    { key: "sp", header: "Special Provisions", render: (i) => i.raw.specialProvisions },
    { key: "nonbulk", header: "Non-bulk (§173)", width: "7rem", render: (i) => i.raw.pkgNonBulk },
    { key: "pax", header: "Passenger aircraft/rail", width: "8rem", render: (i) => i.raw.qtyPassenger },
    { key: "cao", header: "Cargo aircraft only", width: "8rem", render: (i) => i.raw.qtyCargo },
  ],

  filterItem: (i, m) => m.test(itemFields(i, true)),

  quantityCards: (i) => [cfrExceptedQuantity(i), ...cfrLimitedQuantity(i)],

  detailFields: (i) => [
    { label: "Packing group", value: i.pg || "None" },
    { label: "Packaging exceptions (8A)", value: <Section173 value={i.raw.pkgExceptions} titles={i.sectionTitles} /> },
    { label: "Non-bulk packaging (8B)", value: <Section173 value={i.raw.pkgNonBulk} titles={i.sectionTitles} /> },
    { label: "Bulk packaging (8C)", value: <Section173 value={i.raw.pkgBulk} titles={i.sectionTitles} /> },
    { label: "Passenger aircraft/rail limit (9A)", value: shown(i.raw.qtyPassenger) },
    { label: "Cargo aircraft only limit (9B)", value: shown(i.raw.qtyCargo) },
    { label: "Vessel stowage location (10A)", value: shown(i.raw.vesselLocation) },
    { label: "Vessel stowage other (10B)", value: shown(i.raw.vesselOther) },
    { label: "FedEx Ground", value: fedexGround(i)?.text || "No restriction listed in the FedEx Ground table" },
  ],

  // radionuclides (40 CFR 302.4 Appendix B, which § 172.101 Appendix A refers to), Appendix B and the full-text library (see HazTables)
  extraTabs: (data) => [
    {
      key: "radionuclides",
      label: "Radionuclides (40 CFR 302.4, App. B)",
      rows: data.radionuclides,
      filterPlaceholder: "Filter by radionuclide",
      getRowKey: (r, i) => `${r.radionuclide}|${i}`,
      filterRow: (r, m) => m.test(radionuclideFields(r)),
      scopes: RADIONUCLIDE_SCOPES,
      columns: [
        { key: "radionuclide", header: "Radionuclide" },
        { key: "atomicNumber", header: "Atomic number", width: "8rem" },
        { key: "rqCi", header: "RQ (Ci)", width: "8rem" },
        { key: "rqTBq", header: "RQ (TBq)", width: "8rem" },
      ],
    },
    {
      key: "marine",
      label: "Marine Pollutants (App. B)",
      rows: data.marinePollutants,
      filterPlaceholder: "Filter by name",
      getRowKey: (r, i) => `${r.name}|${i}`,
      filterRow: (r, m) => m.test(marineFields(r)),
      scopes: MARINE_SCOPES,
      columns: [
        { key: "name", header: "Marine pollutant" },
        { key: "severe", header: "Severe (PP)", width: "8rem", render: (r) => (r.severe ? "PP — severe marine pollutant" : "") },
      ],
    },
    { key: "library", label: "49 CFR Library", Component: () => <CfrLibrary embedded /> },
  ],

  ExtraSections: ({ item }) =>
    item.labels.length > 0 && (
      <section>
        <h2>Required {item.labels.length > 1 ? "labels" : "label"}</h2>
        <div className="class-cards">
          {item.labels.map((code) => (
            <ClassCard key={code} code={code} />
          ))}
        </div>
      </section>
    ),
};

export default cfr;
