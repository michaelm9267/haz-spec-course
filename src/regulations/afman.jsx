import { getHazardClass, splitList } from "../utils/hazard";
import React from "react";
import { Link } from "react-router-dom";
import { afmanExceptedQuantity, afmanLimitedQuantity } from "../utils/quantities";
import { CfrText } from "../components/CfrViews";
import { AfmanDataStatus, AfmanLibrary } from "../components/AfmanViews";

export const afmanEdition = "6 June 2025, incorporating Change 1 dated 17 August 2026";
export const afmanManualUrl =
  "https://static.e-publishing.af.mil/production/1/af_a4/publication/afman24-604/afman24-604.pdf";

const CARGO_ONLY_CODES = ["P1", "P2", "P3", "P4"];

/**
 * Split an AFMAN special-provisions cell into codes. Handles normal "A1, P5"
 * lists as well as codes merged during PDF extraction ("N34P4").
 */
export const parseAfmanProvisions = (value) =>
  [...new Set((value || "").toUpperCase().match(/[A-Z]*\d+/g) || [])];

const classLabel = (code) => {
  const info = getHazardClass(code);
  return info ? `${code} – ${info.Label}` : code;
};

const normaliseItem = (row, id) => {
  const provisionCodes = parseAfmanProvisions(row.SpecProv);
  return {
    id,
    un: row.UN,
    name: row.PSN,
    symbols: row.TN,
    hazardClass: row.Class,
    subsidiaryClasses: splitList(row.SubClass),
    subsidiaryHazards: splitList(row.SubClass),
    pg: row.PG,
    provisionCodes,
    forbidden: /FORBIDDEN/i.test(row.PackingPara),
    airForbidden: false,
    cargoOnly: provisionCodes.some((c) => CARGO_ONLY_CODES.includes(c)),
    raw: row,
  };
};

const afman = {
  key: "afman",
  name: "AFMAN 24-604",
  description: "Preparing hazardous materials for military air shipment",
  forbiddenLabel: "Forbidden for air transport",
  tabs: {
    items: "Item Table (A4.1)",
    provisions: "Special Provisions (A4.2)",
    substances: "Hazardous Substances & RQs (A4.3)",
  },
  symbols: {
    "✭": "A technical name is required in association with the PSN.",
    "+": "Fixes the proper shipping name, hazard class and packing group for this entry, whether or not the material meets the definition of that class or packing group.",
    D: "The PSN applies only to domestic shipments (these items also have NA numbers). For international shipments, select an alternate PSN not preceded by a D.",
  },

  async load() {
    const [items, provisions, substances] = await Promise.all([
      import("../data-file/item-table.json"),
      import("../data-file/special-provisions.json"),
      import("../data-file/hazardous_substances.json"),
    ]);
    const provisionList = provisions.default.P.map((p) => ({ code: p.provision, details: p.details }));
    return {
      items: items.default.HazData.map(normaliseItem),
      provisions: provisionList,
      provisionMap: new Map(provisionList.map((p) => [p.code, p.details])),
      substances: substances.default.map((s) => ({
        substance: s.substance,
        lbs: s.reportable_quantity_lbs,
        kg: s.reportable_quantity_kg,
      })),
      sourceNote: (
        <>
          Source: AFMAN 24-604 ({afmanEdition}), Attachment 4 Tables A4.1–A4.3. <AfmanDataStatus /> Full text: <Link to="/afman24604">AFMAN 24-604 library</Link>.
        </>
      ),
      sourceUrl: afmanManualUrl,
      provisionsMissingText: "Not defined in Table A4.2 of this edition (flagged for review in the AFMAN data quality report).",
    };
  },

  itemColumns: [
    { key: "symbols", header: "Symbol", width: "4rem" },
    { key: "un", header: "UN/ID", width: "6rem" },
    { key: "name", header: "Proper Shipping Name" },
    { key: "hazardClass", header: "Hazard Class", render: (i) => i.hazardClass && classLabel(i.hazardClass) },
    { key: "sub", header: "Subsidiary", render: (i) => i.subsidiaryClasses.map(classLabel).join(", ") },
    { key: "pg", header: "PG", width: "6rem" },
    { key: "sp", header: "Special Provisions", render: (i) => i.raw.SpecProv },
    { key: "para", header: "Packing Para", width: "8rem", render: (i) => i.raw.PackingPara },
  ],

  filterItem: (i, q) => [i.un, i.name, i.hazardClass, i.raw.SubClass].some((f) => f.toLowerCase().includes(q)),

  quantityCards: (i) => [afmanExceptedQuantity(i), afmanLimitedQuantity(i)],

  // the full-text library (see HazTables)
  extraTabs: () => [{ key: "library", label: "AFMAN 24-604 Library", Component: () => <AfmanLibrary embedded /> }],

  detailFields: (i) => [
    { label: "Packing group", value: i.pg || "Not specified" },
    {
      label: "Packing paragraph",
      value: /forbidden/i.test(i.raw.PackingPara)
        ? "FORBIDDEN"
        : i.raw.PackingPara
          ? <CfrText text={i.raw.PackingPara} />
          : "Blank in Table A4.1 (no packing paragraph listed)",
    },
    { label: "Table A4.1 source", value: <Link to="/afman24604/table-A4.1">AFMAN 24-604, Table A4.1</Link> },
  ],
};

export default afman;
