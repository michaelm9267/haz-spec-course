// Answer questions about an uploaded SDS, in the browser, without AI: work out what the
// question is about (gloves, eyes, spills, shipping …), answer from that section's
// breakdown, and fall back to the best-matching lines of the whole SDS.

import { SECTIONS, shippingHints } from "./sds";
import { sectionDetails } from "./sdsDetails";

const pick = (sds, n, labels) => {
  const { items } = sectionDetails(n, sds.sections[n] || "", sds);
  return labels ? items.filter((i) => labels.some((l) => i.label === l)) : items;
};
const extras = (sds, n, title) => sectionDetails(n, sds.sections[n] || "", sds).extra.filter((x) => !title || x.title.startsWith(title));
const hz = (sds, re) => sds.hazards.filter((h) => re.test(h.code));
const rowsToItems = (xs) => xs.flatMap((x) => x.rows.map((r) => ({ label: r.label, value: r.value || "", plain: r.plain })));

// Each topic: what questions look like, and how to answer from the SDS.
// answer(sds) → { text, items: [{ label, value, plain }], sections: [n] }
const TOPICS = [
  {
    id: "eyes",
    re: /\beyes?\b|splash(?:ed)? in/i,
    answer: (s) => ({ items: pick(s, 4, ["In eyes"]).concat(pick(s, 8, ["Eye / face protection"])), sections: [4, 8] }),
  },
  {
    id: "skin",
    re: /\bskin\b|on (?:my|your|their) (?:hands?|arms?)|touch/i,
    answer: (s) => ({ items: pick(s, 4, ["On skin"]).concat(pick(s, 8, ["Hand protection (gloves)", "Skin / body protection"])), sections: [4, 8] }),
  },
  {
    id: "swallow",
    re: /swallow|ingest|\bdr[ai]nk\b|\bdrinking\b|\beat(?:s|en|ing)?\b|\bmouth\b/i,
    answer: (s) => ({ items: pick(s, 4, ["If swallowed"]).concat(pick(s, 11, ["Swallowed (oral LD50)", "Aspiration hazard"])), sections: [4, 11] }),
  },
  {
    id: "breathe",
    re: /breath|inhal|fumes?|\bvapou?rs?\b|dizzy/i,
    answer: (s) => ({
      items: pick(s, 4, ["If breathed in"]).concat(pick(s, 8, ["Respiratory protection", "Engineering controls"]), pick(s, 11, ["Breathed in (inhalation LC50)"])),
      sections: [4, 8],
    }),
  },
  {
    id: "firstaid",
    re: /first[\s-]?aid|exposed|exposure symptoms|symptoms|what (?:do|should) (?:i|we) do if|doctor|hospital/i,
    answer: (s) => ({ items: pick(s, 4), sections: [4] }),
  },
  {
    id: "ppe",
    re: /glove|\bppe\b|\bwear(?:ing)?\b|protective|goggles?|safety glasses|respirator|\bmask\b|face shield|apron|ventilat/i,
    answer: (s) => ({ items: pick(s, 8, ["Eye / face protection", "Hand protection (gloves)", "Skin / body protection", "Respiratory protection", "Engineering controls"]), sections: [8] }),
  },
  {
    id: "limits",
    re: /exposure limit|\bpel\b|\btlv\b|\brel\b|\bppm\b|\bidlh\b|how much (?:can|is safe)/i,
    answer: (s) => ({ items: rowsToItems(extras(s, 8, "Exposure limits")), sections: [8] }),
  },
  {
    id: "flammable",
    re: /flammab|catch(?:es)? fire|\bburn|ignit|flash ?point|combustib|explo/i,
    answer: (s) => {
      const fp = s.properties.flashPoint;
      const fire = hz(s, /^H2[2-5]/);
      const text = fp?.c != null
        ? fp.c < 23
          ? `Yes — highly flammable. Its flash point is ${fp.text}, below 23 °C, so its vapor can catch fire at room temperature.`
          : fp.c < 60
            ? `Yes — flammable. Its flash point is ${fp.text}, below 60 °C.`
            : fp.c <= 93
              ? `It's combustible rather than flammable: flash point ${fp.text} (60–93 °C).`
              : `Not easily: its flash point is ${fp.text}, above 93 °C.`
        : fire.length
          ? "Yes — the SDS gives it fire hazard statements."
          : "The SDS doesn't give a flash point or fire hazard statements.";
      return {
        text,
        items: fire.map((h) => ({ label: h.code, value: h.text, plain: h.plain })).concat(pick(s, 9, ["Autoignition temperature", "Explosive limits (LEL / UEL)"]), pick(s, 5, ["Use to put it out"])),
        sections: [9, 2, 5],
      };
    },
  },
  {
    id: "fire",
    re: /extinguish|put (?:it|the fire)? ?out|fire[\s-]?fight|in a fire|on fire/i,
    answer: (s) => ({ items: pick(s, 5).concat(rowsToItems(extras(s, 5))), sections: [5] }),
  },
  {
    id: "spill",
    re: /spill|leak|clean(?:ing)?[\s-]?up|release|dropped|broke/i,
    answer: (s) => ({ items: pick(s, 6), sections: [6] }),
  },
  {
    id: "storage",
    re: /\bstor(?:e|ed|age|ing)\b|shelf|keep it|temperature/i,
    answer: (s) => ({ items: pick(s, 7).concat(pick(s, 10, ["Keep away from", "Conditions to avoid"])), sections: [7, 10] }),
  },
  {
    id: "incompatible",
    re: /\bmix|incompatib|react|together with|store (?:it )?with|keep (?:it )?away|pack(?:ed)? with/i,
    answer: (s) => ({ items: pick(s, 10, ["Keep away from", "Dangerous reactions", "Conditions to avoid", "Breaks down into"]).concat(pick(s, 7, ["Store away from"])), sections: [10, 7] }),
  },
  {
    id: "ship",
    re: /\bship|transport|\bun\b|un ?number|\bna\b number|hazard class|\bclass\b|packing group|\bpg\b|\bdot\b|iata|imdg|hazmat|placard|label|proper shipping name|declar|\bfly\b|aircraft/i,
    answer: (s) => {
      const t = s.transport;
      const text = t.un
        ? `The SDS lists ${t.un}${t.psn ? `, ${t.psn}` : ""}${t.cls ? `, Class ${t.cls}` : ""}${t.pg ? `, PG ${t.pg}` : ""}. Verify it against the regulation before you certify.`
        : t.notRegulated
          ? "The SDS says it isn't regulated for transport. Verify that against Sections 2, 3 and 9."
          : "Section 14 doesn't give a UN number. Classify it from Sections 2, 3 and 9.";
      return {
        text,
        items: pick(s, 14).concat(shippingHints(s).map((h) => ({ label: "Note", value: h }))),
        sections: [14],
        un: t.unAll?.length ? t.unAll : [t.un].filter(Boolean),
      };
    },
  },
  {
    id: "ingredients",
    re: /ingredient|\bcontains?\b|what'?s in it|what is in it|made (?:of|from)|\bcas\b|composition|chemicals? in/i,
    answer: (s) => ({
      text: s.ingredients.length ? `It lists ${s.ingredients.length} ingredient${s.ingredients.length === 1 ? "" : "s"}.` : "No ingredients with CAS numbers were found.",
      items: s.ingredients.map((i) => ({ label: i.name, value: [i.cas && `CAS ${i.cas}`, i.percent].filter(Boolean).join(", ") })),
      sections: [3],
    }),
  },
  {
    id: "cancer",
    re: /cancer|carcino|tumou?r|iarc|\bntp\b|prop(?:osition)? ?65/i,
    answer: (s) => {
      const h = hz(s, /^H35/);
      const rows = rowsToItems(extras(s, 11, "Cancer"));
      return {
        text: h.length || rows.length ? "" : "The SDS doesn't list a cancer hazard (no H350/H351 or carcinogen listing found).",
        items: h.map((x) => ({ label: x.code, value: x.text, plain: x.plain })).concat(rows),
        sections: [11, 2],
      };
    },
  },
  {
    id: "toxic",
    re: /toxic|poison|\bld50|\blc50|deadly|lethal|\bkill|health effects?|\bharm(?:ful)?\b|dangerous|\bhazard(?:s|ous)?\b|\bsafe\b|signal word/i,
    answer: (s) => ({
      text: s.signalWord ? `Signal word: ${s.signalWord}${s.signalWord === "Danger" ? " (the more severe one)" : " (the less severe one)"}.` : "",
      items: s.hazards.map((h) => ({ label: h.code, value: h.text, plain: h.plain })).concat(pick(s, 11, ["Swallowed (oral LD50)", "Skin (dermal LD50)", "Breathed in (inhalation LC50)"])),
      sections: [2, 11],
    }),
  },
  {
    id: "dispose",
    re: /dispos|waste|throw (?:it )?away|trash|\brcra\b|recycl|drain|empty container/i,
    answer: (s) => ({ items: pick(s, 13).concat(rowsToItems(extras(s, 13))), sections: [13] }),
  },
  {
    id: "environment",
    re: /environment|fish|aquatic|water ?way|marine pollutant|ecolog|bioaccum/i,
    answer: (s) => ({
      items: hz(s, /^H4/).map((h) => ({ label: h.code, value: h.text, plain: h.plain })).concat(pick(s, 12)),
      sections: [12],
    }),
  },
  {
    id: "contact",
    re: /emergency|phone|number to call|who (?:makes|made|do i call)|manufacturer|supplier|company|chemtrec/i,
    answer: (s) => ({ items: pick(s, 1, ["Manufacturer / supplier", "Address", "Phone", "Emergency phone"]), sections: [1] }),
  },
  {
    id: "properties",
    re: /\bph\b|acid|alkaline|\bbase\b|boil|density|specific gravity|weigh|odou?r|\bsmells?\b|colou?r|liquid|solid|gas\b|melt|freez|evaporat|vapou?r pressure|viscos/i,
    answer: (s) => ({ items: pick(s, 9), sections: [9] }),
  },
  {
    id: "regulatory",
    re: /\brq\b|reportable|sara|tsca|cercla|epcra|tier ?ii|regulat/i,
    answer: (s) => ({ items: rowsToItems(extras(s, 15)), sections: [15] }),
  },
  {
    id: "date",
    re: /\bdate\b|revis|current|how old|out of date|updated/i,
    answer: (s) => ({ text: s.revision ? `The SDS is dated ${s.revision}.` : "No revision date was found.", items: pick(s, 16), sections: [16] }),
  },
  {
    id: "product",
    re: /what is (?:this|it)|product name|what product|used for|\buse\b/i,
    answer: (s) => ({ items: pick(s, 1, ["Product", "Product code / part number", "Recommended use", "Restrictions on use"]), sections: [1] }),
  },
];

const STOP = new Set("a an and are as at be by can do does for from how i if in is it its me my of on or should the this to was what when where which who why will with you your".split(" "));
const words = (s) => (s || "").toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => w.length > 1 && !STOP.has(w)) || [];
const stem = (w) => w.replace(/(ing|ed|es|s)$/, "");

/** The lines of the SDS that best match the question: [{ section, text }] (best first). */
export function searchSds(sds, question, limit = 4) {
  const q = [...new Set(words(question).map(stem))];
  if (!q.length) return [];
  const hits = [];
  for (const [n, text] of Object.entries(sds.sections)) {
    for (const line of text.split("\n").slice(1)) {
      const l = line.trim();
      if (l.length < 8) continue;
      const lw = new Set(words(l).map(stem));
      const score = q.filter((w) => lw.has(w)).length;
      if (score) hits.push({ section: Number(n), text: l, score: score / Math.sqrt(lw.size + 1) + score });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Answer a question about the SDS: { topics: [ids], text, items, sections, un, lines }.
 * Up to two matching topics are combined; lines are the best-matching SDS lines when no
 * topic matched (or the topic found nothing).
 */
export function askSds(sds, question) {
  let matched = TOPICS.filter((t) => t.re.test(question || ""));
  const has = (id) => matched.some((t) => t.id === id);
  // a specific route beats general first aid; "hazard class" is a shipping question
  if (["eyes", "skin", "swallow", "breathe"].some(has)) matched = matched.filter((t) => t.id !== "firstaid");
  if (has("ship")) matched = matched.filter((t) => t.id !== "toxic");
  matched = matched.slice(0, 2);
  const parts = matched.map((t) => ({ id: t.id, ...t.answer(sds) }));
  const items = [];
  parts.forEach((p) => p.items.forEach((i) => i && i.value !== undefined && !items.some((x) => x.label === i.label && x.value === i.value) && items.push(i)));
  const text = parts.map((p) => p.text).filter(Boolean).join(" ");
  const sections = [...new Set(parts.flatMap((p) => p.sections))].filter((n) => sds.sections[n]);
  const un = [...new Set(parts.flatMap((p) => p.un || []))];
  // nothing found for the topic (or no topic): show the lines that match best
  const lines = !items.length ? searchSds(sds, question) : [];
  return {
    topics: parts.map((p) => p.id),
    text: text || (!items.length && !lines.length ? "I couldn't find that in this SDS. Try other words, or open the sections below." : ""),
    items,
    sections,
    un,
    lines,
  };
}

/** Questions to suggest, chosen from what this SDS actually has. */
export function suggestedQuestions(sds) {
  const q = ["What PPE do I need?", "What do I do if it gets in my eyes?", "How do I clean up a spill?", "How do I ship it?"];
  if (sds.properties.flashPoint || sds.hazards.some((h) => /^H22/.test(h.code))) q.push("Is it flammable?");
  if (sds.ingredients.length) q.push("What's in it?");
  q.push("What should I keep it away from?", "How do I dispose of it?");
  if (sds.hazards.some((h) => /^H35/.test(h.code)) || /carcino|IARC/i.test(sds.sections[11] || "")) q.push("Does it cause cancer?");
  return q;
}

export const sectionTitle = (n) => SECTIONS[n]?.title || "";

// ---------- question bank (browse, and suggest as you type) ----------
// Every question here is one the matcher above answers.
export const QUESTION_BANK = {
  "What it is": [
    "What is this product?",
    "What is it used for?",
    "Who makes this product?",
    "What's the emergency phone number?",
    "Who do I call in an emergency?",
    "When was this SDS last revised?",
    "Is this SDS out of date?",
  ],
  "Hazards": [
    "Is it dangerous?",
    "What are the hazards?",
    "What does the signal word mean?",
    "Is it toxic?",
    "Is it safe to handle?",
    "Does it cause cancer?",
    "Is it on the Prop 65 list?",
    "What is the LD50?",
  ],
  "First aid": [
    "What do I do if it gets in my eyes?",
    "What do I do if it gets on my skin?",
    "What if someone swallows it?",
    "What if I breathe in the fumes?",
    "What are the symptoms of exposure?",
    "What is the first aid for exposure?",
    "Should I make someone vomit if they swallow it?",
  ],
  "PPE and exposure": [
    "What PPE do I need?",
    "What gloves should I wear?",
    "Do I need safety glasses or goggles?",
    "Do I need a respirator?",
    "What is the exposure limit?",
    "What is the OSHA PEL?",
    "Do I need ventilation?",
  ],
  "Fire": [
    "Is it flammable?",
    "What is the flash point?",
    "Can it explode?",
    "How do I put out a fire?",
    "What extinguisher should I use?",
    "What does it give off when it burns?",
  ],
  "Spills and storage": [
    "How do I clean up a spill?",
    "What do I do if it leaks?",
    "How should I store it?",
    "What temperature should I store it at?",
    "What should I keep it away from?",
    "What can't it be mixed with?",
    "Can I store it with oxidizers?",
    "Is it reactive?",
  ],
  "What's in it": [
    "What's in it?",
    "What are the CAS numbers?",
    "What chemicals does it contain?",
    "Is it a liquid or a solid?",
    "What is the pH?",
    "Is it an acid or a base?",
    "What is the boiling point?",
    "What is the specific gravity?",
    "What does it smell like?",
  ],
  "Shipping": [
    "How do I ship it?",
    "What is the UN number?",
    "What is the proper shipping name?",
    "What hazard class is it?",
    "What packing group is it?",
    "Is it regulated for transport?",
    "Can it go on an aircraft?",
    "Is it hazmat?",
    "What labels does it need?",
    "Is it a marine pollutant?",
  ],
  "Environment and disposal": [
    "Is it harmful to the environment?",
    "Is it toxic to fish?",
    "Can it go down the drain?",
    "How do I dispose of it?",
    "Is it hazardous waste?",
    "What are the RCRA waste codes?",
    "What do I do with the empty container?",
  ],
  "Regulations": [
    "What is the reportable quantity (RQ)?",
    "Is it a SARA 313 chemical?",
    "Is it on the TSCA inventory?",
    "What regulations apply to it?",
  ],
};
export const ALL_QUESTIONS = Object.entries(QUESTION_BANK).flatMap(([category, qs]) => qs.map((q) => ({ q, category })));

/**
 * Bank questions matching what's typed: every typed word (or its start) must appear in the
 * question or its category. Questions that start with the typed text come first.
 */
export function matchQuestions(typed, limit = 12) {
  const t = (typed || "").toLowerCase().trim();
  if (!t) return ALL_QUESTIONS.slice(0, limit);
  const ws = t.split(/\s+/).filter((w) => w.length > 0 && !STOP.has(w));
  const scored = ALL_QUESTIONS.map((x) => {
    const hay = `${x.q} ${x.category}`.toLowerCase();
    const hayWords = hay.match(/[a-z0-9]+/g) || [];
    const all = (ws.length ? ws : [t]).every((w) => hayWords.some((h) => h.startsWith(stem(w)) || h.startsWith(w)) || hay.includes(w));
    return all ? { ...x, score: (x.q.toLowerCase().startsWith(t) ? 0 : 1) + (hay.includes(t) ? 0 : 1) } : null;
  }).filter(Boolean);
  return scored.sort((a, b) => a.score - b.score).slice(0, limit);
}
