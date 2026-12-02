// AFMAN 24-604 references in text and their in-app library address. The library sits at
// #/afman24604/… (outside the regulation URLs, so following a link doesn't switch the active
// regulation). Recognized:
//   A14.3.5 / A3.3.2.3.2            attachment paragraphs
//   paragraph 2.4.1 / para 3.5      chapter paragraphs (only with "paragraph"/"para", or after
//   AFMAN 24-604, 3.2.1              "AFMAN 24-604," — a bare 2.4.1 could be anything)
//   Table A17.1 / Figure A14.5      tables and figures
//   Attachment 21                   attachments

const PATTERNS = [
  { kind: "table", re: /\bTable\s+(A\d{1,2}\.\d{1,2})\b/g },
  { kind: "figure", re: /\bFigure\s+(A\d{1,2}\.\d{1,2})\b/g },
  { kind: "attachment", re: /\bAttachments?\s+(\d{1,2})\b(?!\.\d)/g },
  { kind: "paragraph", re: /(?<![\w.])(A\d{1,2}\.\d{1,3}(?:\.\d{1,3})*)(?![\d])/g },
  { kind: "paragraph", re: /\b(?:[Pp]aragraphs?|[Pp]ara\.?|AFMAN 24-604,)\s+(\d\.\d{1,2}(?:\.\d{1,2})*)(?![\d])/g, group: 1 },
];

/** In-app address for a reference. */
export const afmanHref = (kind, ref) => {
  if (kind === "table") return `/afman24604/table-${ref}`;
  if (kind === "figure") return `/afman24604/figure-${ref}`;
  if (kind === "attachment") return `/afman24604/attachment-${ref}`;
  if (kind === "chapter") return `/afman24604/chapter-${ref}`;
  return `/afman24604/${ref}`;
};

/** Which chapter/attachment file holds a reference ("A14.3.5" → attachment-14, "table-A17.1" → attachment-17). */
export function containerFor(ref) {
  const s = String(ref || "");
  let m = /^(?:table-|figure-)?A(\d{1,2})\./.exec(s);
  if (m) return `attachment-${m[1]}`;
  m = /^(attachment|chapter)-(\d{1,2})$/.exec(s);
  if (m) return `${m[1]}-${m[2]}`;
  m = /^(\d)\./.exec(s);
  if (m) return `chapter-${m[1]}`;
  return null;
}

/**
 * Find AFMAN references in a text: [{ start, end, text, kind, ref }], non-overlapping, in order.
 * Numbers inside "Table A17.1" / "Figure A14.5" aren't also taken as paragraphs.
 */
export function findAfmanRefs(text) {
  const s = String(text ?? "");
  const hits = [];
  PATTERNS.forEach(({ kind, re }) => {
    for (const m of s.matchAll(re)) {
      const ref = m[1].replace(/\.$/, "");
      const start = kind === "paragraph" && m[0] !== m[1] ? m.index + m[0].lastIndexOf(m[1]) : m.index;
      const whole = kind === "table" || kind === "figure" || kind === "attachment";
      hits.push({ start: whole ? m.index : start, end: whole ? m.index + m[0].length : start + ref.length, kind, ref });
    }
  });
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let last = -1;
  for (const h of hits) {
    if (h.start >= last) {
      out.push({ ...h, text: s.slice(h.start, h.end) });
      last = h.end;
    }
  }
  return out;
}
