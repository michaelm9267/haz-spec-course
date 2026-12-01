// Text from a PDF, in the browser, with pdf.js. scripts/copy-sqljs.js copies pdf.js to
// public/vendor/pdfjs before start/build; it's loaded with a script tag the first time an
// SDS is opened. The file never leaves the browser.
import { assetUrl } from "./hazard";

const VENDOR = "vendor/pdfjs";
let ready;

const loadScript = (src) =>
  new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error("Couldn't load the PDF reader."));
    document.head.appendChild(s);
  });

const pdfjs = () => {
  if (!ready) {
    ready = (window.pdfjsLib ? Promise.resolve() : loadScript(assetUrl(`${VENDOR}/pdf.min.js`)))
      .then(() => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = assetUrl(`${VENDOR}/pdf.worker.min.js`);
        return window.pdfjsLib;
      })
      .catch((e) => {
        ready = undefined;
        throw e;
      });
  }
  return ready;
};

/**
 * pdf.js gives text in pieces with positions: put pieces on the same line (same y, within
 * a couple of points) together, left to right, so "Flash point: 23 °C" stays on one line.
 */
export function itemsToLines(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4];
    const y = it.transform[5];
    let row = rows.find((r) => Math.abs(r.y - y) < 2.5);
    if (!row) rows.push((row = { y, parts: [] }));
    row.parts.push({ x, s: it.str });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((r) =>
      r.parts
        .sort((a, b) => a.x - b.x)
        .map((p) => p.s)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
    );
}

/** All the text of a PDF file (File or ArrayBuffer), page by page, one line per text row. */
export async function pdfText(file) {
  const lib = await pdfjs();
  const data = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  const doc = await lib.getDocument({ data }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(itemsToLines(content.items).join("\n"));
  }
  return pages.join("\n");
}
