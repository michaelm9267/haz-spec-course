// Copies the sql.js (and pdf.js) browser runtime into public/vendor/sql.js so it is served as a
// static file (and included in the build) instead of going through webpack, which
// can't bundle sql.js's Node-only imports (fs, path, crypto).
// Runs automatically before `npm start` and `npm run build`.
const fs = require("fs");
const path = require("path");

const src = path.dirname(require.resolve("sql.js/dist/sql-wasm.js"));
const dest = path.join(__dirname, "..", "public", "vendor", "sql.js");
fs.mkdirSync(dest, { recursive: true });
for (const file of ["sql-wasm.js", "sql-wasm.wasm"]) fs.copyFileSync(path.join(src, file), path.join(dest, file));
console.log(`sql.js ${require("sql.js/package.json").version} copied to public/vendor/sql.js`);

// pdf.js (legacy browser build) for the SDS reader, loaded the same way: as static files,
// so webpack doesn't bundle it. The PDF is read in the browser; nothing is uploaded.
const pdfSrc = path.dirname(require.resolve("pdfjs-dist/legacy/build/pdf.min.js"));
const pdfDest = path.join(__dirname, "..", "public", "vendor", "pdfjs");
fs.mkdirSync(pdfDest, { recursive: true });
for (const file of ["pdf.min.js", "pdf.worker.min.js"]) fs.copyFileSync(path.join(pdfSrc, file), path.join(pdfDest, file));
console.log(`pdf.js ${require("pdfjs-dist/package.json").version} copied to public/vendor/pdfjs`);
