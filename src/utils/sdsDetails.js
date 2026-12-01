// Section-by-section breakdown of an SDS in plain words: the labelled fields each section
// usually has, with explanations of the technical parts (LD50s, exposure limits, NFPA
// ratings, RCRA waste codes, regulatory lists). Anything not recognized is still shown,
// as the section's own sentences.

import { fieldLong, flashPoint, transport } from "./sds";

const num = (s) => {
  const m = /(-?\d[\d,]*(?:\.\d+)?)/.exec(s || "");
  return m ? parseFloat(m[1].replace(/,/g, "")) : null;
};

// ---------- explainers ----------

/** Oral / dermal LD50 (mg/kg) in plain words, with the GHS category and 49 CFR Division 6.1 criteria. */
export function explainLD50(value, route = "oral", liquid = false) {
  const v = num(value);
  if (v === null || !/mg\s*\/\s*kg/i.test(value)) return "";
  const cuts = route === "dermal" ? [50, 200, 1000, 2000, 5000] : [5, 50, 300, 2000, 5000];
  const words = ["Fatal (GHS category 1)", "Fatal (GHS category 2)", "Toxic (GHS category 3)", "Harmful (GHS category 4)", "May be harmful (GHS category 5)"];
  const i = cuts.findIndex((c) => v <= c);
  const lethal = `the dose that killed half the test animals — ${v.toLocaleString()} mg per kg of body weight`;
  const g = i === -1 ? "Low acute toxicity (above the GHS cut-offs)" : words[i];
  // § 173.133(a)(1): Division 6.1 packing groups
  const pg =
    route === "dermal"
      ? v <= 50 ? "I" : v <= 200 ? "II" : v <= 1000 ? "III" : null
      : v <= 5 ? "I" : v <= 50 ? "II" : v <= (liquid ? 500 : 200) ? "III" : null;
  return `${g}: ${lethal}. Lower numbers are more toxic.${pg ? ` Meets Division 6.1 (poison) PG ${pg} by ${route} toxicity (49 CFR 173.133).` : ""}`;
}

/** LC50 by inhalation in plain words. */
export function explainLC50(value) {
  const v = num(value);
  if (v === null) return "";
  if (/ppm/i.test(value)) return `${v.toLocaleString()} ppm in air killed half the test animals. Below 5,000 ppm for a gas is Division 2.3 (toxic gas) territory; lower is more toxic.`;
  if (/mg\s*\/\s*(l|m3|m³)/i.test(value)) return `${v.toLocaleString()} ${/mg\s*\/\s*l/i.test(value) ? "mg per liter" : "mg per cubic meter"} of air killed half the test animals. Lower is more toxic.`;
  return "";
}

const NFPA_WORDS = {
  health: ["no hazard", "slight", "moderate — temporary injury", "serious — major injury", "severe — can be deadly"],
  fire: ["won't burn", "burns only if heated a lot", "burns if moderately heated", "catches fire at room temperature", "extremely flammable"],
  reactivity: ["stable", "unstable if heated", "violent chemical change possible", "can explode with heat or shock", "can explode at room temperature"],
};
/** NFPA 704 / HMIS ratings (0–4) found in a text, each with its meaning. */
export function ratings(text) {
  const out = [];
  for (const [system, re] of [["NFPA", /NFPA/i], ["HMIS", /HMIS/i]]) {
    if (!re.test(text || "")) continue;
    const block = (text.slice(text.search(re)) || "").slice(0, 400);
    const h = /Health\s*(?:Hazard)?\s*[:=-]?\s*\**\s*([0-4])/i.exec(block);
    const f = /(?:Flammability|Fire)\s*(?:Hazard)?\s*[:=-]?\s*([0-4])/i.exec(block);
    const r = /(?:Instability|Reactivity|Physical\s+Hazard)\s*[:=-]?\s*([0-4])/i.exec(block);
    if (h || f || r)
      out.push({
        system,
        parts: [
          h && { name: "Health", n: +h[1], plain: NFPA_WORDS.health[+h[1]] },
          f && { name: "Flammability", n: +f[1], plain: NFPA_WORDS.fire[+f[1]] },
          r && { name: system === "HMIS" ? "Physical hazard" : "Instability", n: +r[1], plain: NFPA_WORDS.reactivity[+r[1]] },
        ].filter(Boolean),
      });
  }
  return out;
}

const RCRA = {
  D001: "ignitable (flash point below 60 °C, oxidizers and similar)",
  D002: "corrosive (pH ≤ 2 or ≥ 12.5, or corrodes steel)",
  D003: "reactive (unstable, reacts with water, or gives off toxic gas)",
  D004: "toxic: arsenic", D005: "toxic: barium", D006: "toxic: cadmium", D007: "toxic: chromium", D008: "toxic: lead", D009: "toxic: mercury",
  D010: "toxic: selenium", D011: "toxic: silver", D018: "toxic: benzene", D019: "toxic: carbon tetrachloride", D021: "toxic: chlorobenzene",
  D022: "toxic: chloroform", D035: "toxic: methyl ethyl ketone", D039: "toxic: tetrachloroethylene", D040: "toxic: trichloroethylene",
};
/** RCRA hazardous waste codes in a text, each explained. */
export function wasteCodes(text) {
  const out = [];
  for (const m of new Set((text || "").match(/\b[DFKPU]\d{3}\b/g) || [])) {
    const t = m[0];
    const plain =
      RCRA[m] ||
      (t === "D" ? "toxicity-characteristic waste (fails the TCLP leaching test for a listed chemical)" :
       t === "F" ? "listed waste from common processes (e.g. F001–F005 spent solvents)" :
       t === "K" ? "listed waste from a specific industry process" :
       t === "P" ? "acutely hazardous discarded commercial chemical (strictest rules)" :
       "toxic discarded commercial chemical");
    out.push({ code: m, plain });
  }
  return out;
}

const LIMIT_WORDS = {
  PEL: "OSHA permissible exposure limit — the legal maximum average over an 8-hour shift",
  TLV: "ACGIH threshold limit value — the recommended maximum average over an 8-hour shift",
  REL: "NIOSH recommended exposure limit (10-hour average)",
  STEL: "short-term limit — a 15-minute average you shouldn't exceed",
  IDLH: "immediately dangerous to life or health — escape-only level",
  Ceiling: "never to be exceeded, even briefly",
};
/** Exposure limits (OSHA PEL, ACGIH TLV, NIOSH REL, STEL, IDLH, ceiling) with their values. */
export function exposureLimits(text) {
  const out = [];
  const lines = (text || "").split("\n");
  for (const line of lines) {
    for (const [key, re] of [
      ["PEL", /\b(?:OSHA\s*)?PEL\b/i],
      ["TLV", /\b(?:ACGIH\s*)?TLV\b/i],
      ["REL", /\b(?:NIOSH\s*)?REL\b/i],
      ["STEL", /\bSTEL\b/i],
      ["IDLH", /\bIDLH\b/i],
      ["Ceiling", /\bCeiling\b|\bTLV-C\b/i],
    ]) {
      if (!re.test(line)) continue;
      const v = /(\d[\d,.]*\s*(?:ppm|mg\s*\/\s*m3|mg\/m³|f\/cc))/i.exec(line.slice(line.search(re)));
      if (v && !out.some((o) => o.key === key && o.value === v[1])) out.push({ key, value: v[1].replace(/\s+/g, " "), plain: LIMIT_WORDS[key] });
    }
  }
  return out;
}

const IARC = { "1": "causes cancer in humans", "2A": "probably causes cancer in humans", "2B": "possibly causes cancer in humans", "3": "not classifiable as causing cancer" };

/** Split a section's text into readable sentences/lines (heading line dropped, page furniture removed). */
export function sentences(text) {
  return (text || "")
    .split("\n")
    .slice(1)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 2 && !/^page\s+\d+\s+of\s+\d+/i.test(l) && !/^(safety data sheet|sds|msds)$/i.test(l));
}

// ---------- per section ----------

const item = (label, value, plain) => (value ? { label, value, plain } : null);
// descriptive answers wrap onto several lines: follow them (short facts use field())
const F = (text, labels) => fieldLong(text, labels.map((l) => l.replace(/ /g, "\\s+")));

/**
 * The detailed breakdown of one section: { items: [{ label, value, plain }], extra: [{ title, rows }] }.
 * items: labelled fields found; extra: interpreted tables (limits, ratings, codes).
 */
export function sectionDetails(n, text, sds = {}) {
  const t = text || "";
  const items = [];
  const extra = [];
  const add = (...xs) => xs.forEach((x) => x && items.push(x));

  switch (Number(n)) {
    case 1:
      add(
        item("Product", sds.product, "The name on the container."),
        item("Product code / part number", sds.productCode),
        item("Recommended use", sds.use),
        item("Restrictions on use", F(t, ["Restrictions? on use", "Uses advised against"])),
        item("Manufacturer / supplier", sds.supplier, "Who to contact about the product."),
        item("Address", F(t, ["Address"])),
        item("Phone", F(t, ["Phone(?: number)?", "Telephone", "Tel"])),
        item("Emergency phone", sds.emergencyPhone, "24-hour number for spills, exposures and fires — often CHEMTREC or the maker. This can go on the shipping paper as the emergency response number if it's monitored 24 hours."),
      );
      break;
    case 2:
      add(item("Signal word", sds.signalWord, sds.signalWord === "Danger" ? "The more severe of the two signal words." : sds.signalWord ? "The less severe of the two signal words." : ""));
      if (sds.classifications?.length) extra.push({ title: "Hazard classes (GHS)", rows: sds.classifications.map((c) => ({ label: c, plain: /Category\s*1/i.test(c) ? "Category 1 is the most severe." : "" })) });
      if (sds.hazards?.length) extra.push({ title: "Hazard statements", rows: sds.hazards.map((h) => ({ label: `${h.code} — ${h.text || "hazard statement"}`, plain: h.plain })) });
      if (sds.pictograms?.length) extra.push({ title: "Pictograms", rows: sds.pictograms.map((p) => ({ label: p.name })) });
      {
        const p = [...new Set((t.match(/\bP\d{3}(?:\s*\+\s*P\d{3})*/g) || []).map((x) => x.replace(/\s/g, "")))];
        if (p.length)
          extra.push({
            title: "Precautionary statements (P-codes)",
            rows: [{ label: p.join(", "), plain: "How to work with it safely: P1xx general, P2xx prevention, P3xx response, P4xx storage, P5xx disposal." }],
          });
      }
      add(item("Hazards not otherwise classified", F(t, ["Hazards not otherwise classified", "Other hazards", "HNOC"])));
      break;
    case 3:
      if (sds.ingredients?.length)
        extra.push({
          title: "Ingredients",
          rows: sds.ingredients.map((i) => ({ label: `${i.name}${i.cas ? ` (CAS ${i.cas})` : ""}`, value: i.percent, plain: i.cas ? "The CAS number identifies the exact chemical — search it to find its own hazards." : "" })),
        });
      if (/trade\s+secret|proprietary|withheld/i.test(t)) add(item("Trade secret", "Yes", "The exact identity or amount of some ingredients is withheld as a trade secret. The hazards still have to be disclosed."));
      add(item("Substance or mixture", /\bmixture\b/i.test(t) ? "Mixture" : /\bsubstance\b/i.test(t) ? "Substance" : ""));
      break;
    case 4:
      add(
        item("If breathed in", F(t, ["Inhalation", "If inhaled", "Inhaled"]), "Move the person to fresh air first."),
        item("On skin", F(t, ["Skin contact", "Skin", "If on skin"])),
        item("In eyes", F(t, ["Eye contact", "Eyes?", "If in eyes"]), "Rinse for at least 15 minutes, holding the eyelids open, unless the SDS says otherwise."),
        item("If swallowed", F(t, ["Ingestion", "If swallowed", "Swallowed"]), /do not induce vomiting/i.test(t) ? "Don't make the person throw up — the SDS says not to." : ""),
        item("Symptoms and effects", F(t, ["Most important symptoms(?: and effects)?(?:, both acute and delayed)?", "Symptoms", "Acute effects"])),
        item("Note to doctor / medical attention", F(t, ["Notes? to (?:physician|doctor)", "Indication of (?:any )?immediate medical attention", "Medical attention"])),
      );
      break;
    case 5:
      add(
        item("Use to put it out", F(t, ["Suitable extinguishing media", "Extinguishing media", "Suitable media"])),
        item("Don't use", F(t, ["Unsuitable extinguishing media", "Unsuitable media", "Extinguishing media (?:which|that) must not be used"]), "Using these can spread the fire or cause a reaction."),
        item("Special hazards in a fire", F(t, ["Specific hazards(?: arising from the chemical)?", "Special hazards", "Unusual fire and explosion hazards", "Fire hazard"])),
        item("Gives off when it burns", F(t, ["Hazardous combustion products", "Hazardous decomposition products", "Combustion products"]), "Smoke and gases from a fire — often toxic."),
        item("Firefighter protection", F(t, ["Special protective (?:equipment|actions)(?: for fire-?fighters)?", "Protective equipment", "Fire-?fighting instructions"])),
      );
      for (const r of ratings(t)) extra.push({ title: `${r.system} ratings (0 = none, 4 = severe)`, rows: r.parts.map((p) => ({ label: `${p.name}: ${p.n}`, plain: p.plain })) });
      break;
    case 6:
      add(
        item("Protect yourself", F(t, ["Personal precautions(?:, protective equipment and emergency procedures)?", "Personal precautions"])),
        item("Protect the environment", F(t, ["Environmental precautions"]), "Keep it out of drains, sewers and waterways."),
        item("Contain and clean up", F(t, ["Methods (?:and materials )?for containment(?: and cleaning up)?", "Methods for cleaning up", "Clean-?up methods", "Containment"])),
      );
      if (/RQ|reportable quantity/i.test(t)) add(item("Reporting", "A spill over the reportable quantity must be reported", "Report to the National Response Center (1-800-424-8802) if a release exceeds the RQ."));
      break;
    case 7:
      add(
        item("Safe handling", F(t, ["Precautions for safe handling", "Handling"])),
        item("Storage", F(t, ["Conditions for safe storage(?:, including any incompatibilities)?", "Storage conditions", "Storage"])),
        item("Store away from", F(t, ["Incompatible (?:materials|products)", "Incompatibilities", "Store away from"])),
        item("Storage temperature", F(t, ["Storage temperature"])),
      );
      break;
    case 8: {
      const lim = exposureLimits(t);
      if (lim.length) extra.push({ title: "Exposure limits (how much in the air is OK)", rows: lim.map((l) => ({ label: `${l.key}: ${l.value}`, plain: l.plain })) });
      add(
        item("Engineering controls", F(t, ["(?:Appropriate )?engineering controls", "Ventilation"]), "Ventilation or enclosures that keep it out of the air you breathe."),
        item("Eye / face protection", F(t, ["Eye(?:\\/face)? protection", "Eye protection", "Eyes"])),
        item("Hand protection (gloves)", F(t, ["Hand protection", "Gloves?", "Protective gloves"]), "Use the glove material named — not every glove stops every chemical."),
        item("Skin / body protection", F(t, ["Skin(?: and body)? protection", "Body protection", "Skin"])),
        item("Respiratory protection", F(t, ["Respiratory protection", "Respirator"]), "Needed when ventilation can't keep it below the exposure limits."),
        item("Hygiene", F(t, ["(?:General )?hygiene (?:measures|considerations)"])),
      );
      break;
    }
    case 9: {
      const fp = flashPoint(t);
      add(
        item("Physical state", sds.properties?.state, "Solid, liquid or gas — decides which packaging and rules apply."),
        item("Color", sds.properties?.color),
        item("Odor", sds.properties?.odor),
        item("Flash point", fp?.text, fp?.c !== null && fp?.c !== undefined ? `${Math.round(fp.c)} °C / ${Math.round(fp.f)} °F: the lowest temperature at which its vapor can catch fire. ${fp.c < 23 ? "Below 23 °C — highly flammable." : fp.c < 60 ? "Below 60 °C — a flammable liquid by transport rules." : fp.c <= 93 ? "60–93 °C — combustible." : "Above 93 °C — hard to ignite."}` : "The lowest temperature at which its vapor can catch fire."),
        item("Boiling point", sds.properties?.boilingPoint, "Together with the flash point, it sets a flammable liquid's packing group (35 °C or below is PG I)."),
        item("pH", sds.properties?.pH, "0–7 acid, 7 neutral, 7–14 base. 2 or below, or 12.5 or above, is likely corrosive."),
        item("Vapor pressure", sds.properties?.vaporPressure, "How easily it evaporates — higher means more vapor in the air."),
        item("Specific gravity / density", sds.properties?.specificGravity, "Weight compared with water (1.0). Under 1 floats; needed for liters ↔ kilograms."),
        item("Solubility in water", F(t, ["Solubility(?: in water)?", "Water solubility"])),
        item("Autoignition temperature", F(t, ["Auto-?ignition temperature"]), "It catches fire on its own at this temperature, no flame needed."),
        item("Explosive limits (LEL / UEL)", F(t, ["(?:Upper\\/lower|Lower\\/upper)?\\s*(?:flammability|explosive) limits?", "LEL", "Explosion limits"]), "The range of vapor-in-air mixtures that can ignite."),
        item("Viscosity", F(t, ["Viscosity"])),
      );
      break;
    }
    case 10:
      add(
        item("Reactivity", F(t, ["Reactivity"])),
        item("Stability", F(t, ["Chemical stability", "Stability"])),
        item("Dangerous reactions", F(t, ["Possibility of hazardous reactions", "Hazardous reactions", "Hazardous polymerization"])),
        item("Conditions to avoid", F(t, ["Conditions to avoid"]), "Heat, sparks, sunlight or moisture that can set off a reaction."),
        item("Keep away from", F(t, ["Incompatible materials", "Materials to avoid", "Incompatibility"]), "Don't store or pack it with these."),
        item("Breaks down into", F(t, ["Hazardous decomposition products"])),
      );
      break;
    case 11: {
      const oral = F(t, ["LD50 (?:oral|\\(oral\\))", "Oral LD50", "LD50 oral", "Acute toxicity,? oral", "Oral"]);
      const dermal = F(t, ["LD50 (?:dermal|\\(dermal\\))", "Dermal LD50", "LD50 dermal", "Acute toxicity,? dermal", "Dermal"]);
      const inh = F(t, ["LC50 (?:inhalation|\\(inhalation\\))", "Inhalation LC50", "LC50 inhalation", "Acute toxicity,? inhalation", "Inhalation"]);
      const liquid = /liquid/i.test(sds.properties?.state || "");
      add(
        item("Routes of exposure", F(t, ["(?:Likely|Probable) routes of exposure", "Routes of (?:entry|exposure)"])),
        item("Swallowed (oral LD50)", oral, explainLD50(oral, "oral", liquid)),
        item("Skin (dermal LD50)", dermal, explainLD50(dermal, "dermal")),
        item("Breathed in (inhalation LC50)", inh, explainLC50(inh)),
        item("Skin corrosion / irritation", F(t, ["Skin corrosion\\/irritation", "Skin irritation"])),
        item("Eye damage / irritation", F(t, ["Serious eye damage\\/(?:eye )?irritation", "Eye irritation"])),
        item("Sensitization (allergy)", F(t, ["(?:Respiratory or skin )?sensiti[sz]ation"])),
        item("Germ cell mutagenicity", F(t, ["Germ cell mutagenicity", "Mutagenicity"])),
        item("Reproductive toxicity", F(t, ["Reproductive toxicity"])),
        item("Organ damage (single exposure)", F(t, ["STOT[- ]SE", "Specific target organ toxicity[ -]+single exposure"])),
        item("Organ damage (repeated exposure)", F(t, ["STOT[- ]RE", "Specific target organ toxicity[ -]+repeated exposure"])),
        item("Aspiration hazard", F(t, ["Aspiration hazard"]), "If swallowed and it gets into the lungs it can cause serious damage."),
        item("Symptoms", F(t, ["Symptoms", "Signs and symptoms"])),
      );
      const carc = [];
      const iarc = /IARC[^\n]*?Group\s*(1|2A|2B|3)\b/i.exec(t);
      if (iarc) carc.push({ label: `IARC Group ${iarc[1].toUpperCase()}`, plain: IARC[iarc[1].toUpperCase()] });
      if (/\bNTP\b[^\n]*(known|reasonably anticipated)/i.test(t)) carc.push({ label: "NTP listed", plain: "U.S. National Toxicology Program lists it as a known or reasonably anticipated carcinogen." });
      if (/OSHA[^\n]*carcinogen/i.test(t) && !/not\s+(?:listed|regulated)[^\n]*OSHA|OSHA[^\n]*not/i.test(t)) carc.push({ label: "OSHA regulated carcinogen", plain: "OSHA regulates it as a carcinogen." });
      if (/no (?:component|ingredient)[^\n]*(?:carcinogen|IARC|NTP|OSHA)/i.test(t)) carc.push({ label: "Not listed as a carcinogen", plain: "No ingredient is on the IARC, NTP or OSHA cancer lists at reportable levels." });
      if (carc.length) extra.push({ title: "Cancer", rows: carc });
      break;
    }
    case 12:
      add(
        item("Toxicity to fish", F(t, ["(?:Toxicity to )?fish", "LC50 fish", "Fish"])),
        item("Toxicity to daphnia / invertebrates", F(t, ["(?:Toxicity to )?(?:daphnia|aquatic invertebrates|invertebrates)"])),
        item("Toxicity to algae", F(t, ["(?:Toxicity to )?algae"])),
        item("Breaks down in the environment", F(t, ["Persistence and degradability", "Biodegradability", "Degradability"]), "“Readily biodegradable” means it breaks down quickly."),
        item("Builds up in living things", F(t, ["Bioaccumulative potential", "Bioaccumulation"])),
        item("Moves in soil", F(t, ["Mobility in soil", "Mobility"])),
        item("Other effects", F(t, ["Other adverse effects"])),
      );
      if ((sds.hazards || []).some((h) => ["H400", "H410", "H411"].includes(h.code)))
        add(item("Transport", "Likely an environmentally hazardous substance / marine pollutant", "H400/H410/H411 materials usually need the marine pollutant mark (vessel) or ship as UN3077/UN3082 if nothing else applies."));
      break;
    case 13: {
      add(
        item("How to dispose of it", F(t, ["Disposal methods?", "Waste (?:treatment|disposal) methods?", "Waste from residues"])),
        item("Empty containers", F(t, ["Contaminated packaging", "Container disposal", "Empty containers?"]), "Empty containers can still hold hazardous residue."),
      );
      const codes = wasteCodes(t);
      if (codes.length) extra.push({ title: "RCRA hazardous waste codes (U.S. EPA)", rows: codes.map((c) => ({ label: c.code, plain: c.plain })) });
      break;
    }
    case 14: {
      const tr = sds.transport || transport(t);
      if (tr.blocks?.length)
        extra.push({
          title: "Shipping description by regulation",
          rows: tr.blocks.map((b) => ({ label: `${b.mode || "Transport"}: ${b.un || (b.notRegulated ? "Not regulated" : "—")}${b.psn ? `, ${b.psn}` : ""}${b.cls ? `, Class ${b.cls}` : ""}${b.pg ? `, PG ${b.pg}` : ""}`, plain: "" })),
        });
      add(
        item("UN / NA number", tr.un, "The four-digit ID for the material's entry in the hazardous materials tables."),
        item("Proper shipping name", tr.psn, "The exact name that goes on the shipping paper and the package."),
        item("Hazard class", tr.cls, tr.cls ? `Class ${tr.cls}: ${CLASS_WORDS[tr.cls[0]] || ""}` : ""),
        item("Packing group", tr.pg, tr.pg ? `PG ${tr.pg}: ${tr.pg === "I" ? "great danger" : tr.pg === "II" ? "medium danger" : "minor danger"}.` : ""),
        item("Marine pollutant", F(t, ["Marine pollutant", "Environmental hazards?"])),
        item("Not regulated", tr.notRegulated && !tr.un ? "The SDS says it isn't regulated for transport" : "", "Verify — an SDS can be out of date or cover only one mode."),
        item("Special precautions", F(t, ["Special precautions(?: for user)?"])),
      );
      break;
    }
    case 15: {
      const rows = [];
      if (/SARA\s*302|extremely hazardous substance|\bEHS\b/i.test(t)) rows.push({ label: "SARA 302", plain: "Extremely Hazardous Substance: emergency planning notification above its threshold planning quantity." });
      if (/SARA\s*31[12]/i.test(t)) rows.push({ label: "SARA 311/312", plain: "Hazard categories for community right-to-know reporting (Tier II inventory)." });
      if (/SARA\s*313|TRI\b|toxic release inventory/i.test(t)) rows.push({ label: "SARA 313 (TRI)", plain: "Listed for the Toxic Release Inventory — annual release reporting above thresholds." });
      const rq = /(?:CERCLA|RQ|reportable quantity)[^\n]*?(\d[\d,.]*\s*(?:lbs?|pounds|kg))/i.exec(t);
      if (rq || /CERCLA/i.test(t))
        rows.push({ label: `CERCLA${rq ? ` RQ ${rq[1]}` : ""}`, plain: "Reportable quantity: a release this large must be reported, and a package holding at least this much is marked “RQ” on shipping papers and packages." });
      if (/TSCA/i.test(t)) rows.push({ label: "TSCA", plain: /not\s+(?:listed|on)[^\n]*TSCA|TSCA[^\n]*not/i.test(t) ? "Check: an ingredient may not be on the TSCA inventory." : "On the U.S. TSCA chemical inventory." });
      if (/Prop(?:osition)?\s*65/i.test(t)) rows.push({ label: "California Prop 65", plain: "Contains a chemical California lists as causing cancer or reproductive harm; a warning is required there." });
      if (rows.length) extra.push({ title: "Regulatory lists", rows });
      break;
    }
    case 16:
      add(
        item("Revision date", sds.revision, "Check it's current — SDSs should be updated when the hazard information changes."),
        item("Prepared by", F(t, ["Prepared by", "Author"])),
        item("Revision notes", F(t, ["Revision (?:summary|notes)", "Changes"])),
      );
      for (const r of ratings(t)) extra.push({ title: `${r.system} ratings (0 = none, 4 = severe)`, rows: r.parts.map((p) => ({ label: `${p.name}: ${p.n}`, plain: p.plain })) });
      break;
    default:
  }
  return { items, extra };
}

const CLASS_WORDS = { 1: "explosives", 2: "gases", 3: "flammable liquids", 4: "flammable solids", 5: "oxidizers and organic peroxides", 6: "toxic and infectious substances", 7: "radioactive", 8: "corrosives", 9: "miscellaneous" };
