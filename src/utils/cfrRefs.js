// 49 CFR references in text ("§ 173.27(f)(2)", "§§ 173.24 and 173.24a", "49 CFR 172.101")
// and the in-app library address for each (#/49cfr/173.27?p=f-2). The library route sits
// outside the regulation URLs so following a reference doesn't switch the active regulation.

// Parts in HazRef's 49 CFR library: 105–110 and 171–180.
const NUM = String.raw`(10[5-9]|110|17[1-9]|180)\.(\d+[a-z]?(?:-\d+(?!\d|\.\d))?)((?:\([a-zA-Z0-9]{1,4}\))*)`;
export const SECTION_REF = new RegExp(NUM, "g");
// a citation: § / §§ / "49 CFR", then one or more section numbers joined by , ; and or through
export const CITATION = new RegExp(
  String.raw`(?:§§?|49\s*CFR)\s*(?:§\s*)?` + NUM + String.raw`(?:(?:,|;|,? and|,? or|,? through| to)\s*(?:§\s*)?` + NUM + ")*",
  "g"
);

/** "(f)(2)(i)" → "f-2-i" (the ?p= value and the paragraph's element id). */
export const pathKey = (path) => (path || "").replace(/^\(|\)$/g, "").split(")(").filter(Boolean).join("-");

/** In-app address of a section (and paragraph). */
export const cfrHref = (section, path = "") => `/49cfr/${encodeURIComponent(section)}${path ? `?p=${pathKey(path)}` : ""}`;

/** File name the build gives a section ("Appendix A to Part 172" → "appendix-a-to-part-172"). */
export const sectionFile = (number) =>
  String(number)
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * Split a text into plain strings and references: [{ text }, { text, section, path }].
 * Only cited numbers (after § / §§ / 49 CFR) are references, so "110.2 lbs" stays text.
 */
export function splitCfrRefs(text) {
  const s = String(text ?? "");
  const out = [];
  let last = 0;
  for (const cite of s.matchAll(CITATION)) {
    const start = cite.index;
    for (const ref of cite[0].matchAll(SECTION_REF)) {
      const at = start + ref.index;
      if (at > last) out.push({ text: s.slice(last, at) });
      out.push({ text: ref[0], section: `${ref[1]}.${ref[2]}`, path: ref[3] || "" });
      last = at + ref[0].length;
    }
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}
