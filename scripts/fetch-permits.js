#!/usr/bin/env node
// Pull DOT special permits into the app's permit library (public/data/permits).
//
// PHMSA's site blocks automated downloads, so this takes the most recent copy the Internet
// Archive's Wayback Machine holds of each permit PDF, pulls out its text with pdf.js and
// saves SP<number>.txt plus an index.json. Special permits are U.S. government documents
// (public domain). The copies can lag PHMSA: the app shows the archive date and links to
// PHMSA's own page for the current revision.
//
//   node scripts/fetch-permits.js 7573 9232 8439      the permits named
//   node scripts/fetch-permits.js                     refresh the ones already in the library
//
// Scanned permits (images, no text layer) are listed in the index as "scanned" with no text.

const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "..", "public", "data", "permits");
const INDEX = path.join(OUT, "index.json");
const pdfUrl = (n) => `https://www.phmsa.dot.gov/hazmat/documents/offer/SP${n}.pdf/offerserver/SP${n}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the same line building as src/utils/pdftext.js
function itemsToLines(items) {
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
    .map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.s).join(" ").replace(/\s+/g, " ").trim());
}

async function pdfText(bytes) {
  const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) pages.push(itemsToLines((await (await doc.getPage(i)).getTextContent()).items).join("\n"));
  return pages.join("\n");
}

async function latestSnapshot(n) {
  const res = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(pdfUrl(n).replace(/^https:\/\//, ""))}`);
  const json = await res.json();
  const c = json.archived_snapshots && json.archived_snapshots.closest;
  return c && c.available ? c.timestamp : null;
}

const header = (text) => {
  const flat = text.replace(/\s+-\s+/g, "-").replace(/[ \t]+/g, " ");
  const m = (re) => (re.exec(flat) || [])[1];
  return {
    revision: (m(/\(\s*([A-Z -]+REVISION)\s*\)/) || "").replace(/\s+/g, " ").trim() || null,
    expiration: m(/EXPIRATION DATE\s*:\s*(\d{4}-\d{2}-\d{2})/) || null,
    grantee: (m(/GRANTEE\s*:\s*([^\n]+)/) || "").trim() || null,
    un: [...new Set((flat.match(/\b(?:UN|NA)\s?\d{4}\b/g) || []).map((u) => u.replace(/\s/, "")))],
  };
};

async function fetchPermit(n) {
  const ts = await latestSnapshot(n);
  if (!ts) return { number: n, status: "missing" };
  const res = await fetch(`https://web.archive.org/web/${ts}id_/${pdfUrl(n)}`);
  if (!res.ok) return { number: n, status: "missing" };
  const text = await pdfText(Buffer.from(await res.arrayBuffer()));
  const archived = `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`;
  if (text.replace(/\s/g, "").length < 200) return { number: n, status: "scanned", archived };
  fs.writeFileSync(path.join(OUT, `SP${n}.txt`), text);
  return { number: n, status: "ok", archived, ...header(text) };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const index = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, "utf8")) : { permits: [] };
  const asked = process.argv.slice(2).map((a) => a.replace(/\D/g, "")).filter(Boolean);
  const numbers = asked.length ? asked : index.permits.map((p) => p.number);
  if (!numbers.length) {
    console.log("Usage: node scripts/fetch-permits.js <permit numbers…>");
    return;
  }
  for (const n of numbers) {
    try {
      const entry = await fetchPermit(n);
      index.permits = [...index.permits.filter((p) => p.number !== n), entry];
      console.log(`SP${n}: ${entry.status}${entry.archived ? ` (archived ${entry.archived})` : ""}`);
    } catch (e) {
      console.log(`SP${n}: failed — ${e.message}`);
    }
    await sleep(1500); // go easy on the archive
  }
  index.permits.sort((a, b) => Number(a.number) - Number(b.number));
  index.updated = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(INDEX, JSON.stringify(index, null, 1));
})();
