// Shipper's declarations as XML files: save one to a file, open it again later or on another
// computer, or hand it to someone else. The format is described in public/declaration.xsd.
//
//   <ShippersDeclaration xmlns="urn:hazref:shippers-declaration" version="1" regulation="afman">
//     <Shipment> one element per form field: <shipper>…</shipper> <mode>airCao</mode> … </Shipment>
//     <Items>
//       <Item un="UN1203" name="Gasoline" class="3" pg="II">
//         <Description>UN1203, Gasoline, 3, II</Description>   (as printed; for people and other systems)
//         <packages>4</packages> … <details> … </details>       (what was entered)
//       </Item>
//     </Items>
//   </ShippersDeclaration>
//
// Field values are text unless marked: type="boolean" | "number" | "object" (nested fields);
// auto="true" means "filled in automatically" (e.g. the emergency information follows the materials).
// Opening a file matches each item to the current hazmat table by UN number and name (table
// positions change between editions), and reports anything it couldn't match.

import { basicDescription, blankDeclaration, CERTIFICATIONS, newLine } from "./declaration";
import { findEquivalent } from "./hazard";

export const XML_NS = "urn:hazref:shippers-declaration";
export const XML_VERSION = 1;
export const REGULATION_NAMES = { afman: "AFMAN 24-604", cfr: "49 CFR", iata: "IATA DGR" };

// Fields of the form kept in the file, in order. Unknown fields of newer versions are kept too.
const SHIPMENT_FIELDS = Object.keys(blankDeclaration("cfr", null)).filter((k) => k !== "lines");
const NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // characters XML 1.0 can't hold (control characters other than tab and newlines)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "");
const attrs = (o) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join("");

/** One field as an element (nested objects become nested elements). */
function fieldXml(key, value, pad) {
  if (!NAME.test(key) || /^xml/i.test(key)) return ""; // not a usable element name
  if (value === undefined) return `${pad}<${key} auto="true"/>\n`;
  if (value === null) return `${pad}<${key} type="null"/>\n`;
  if (typeof value === "boolean" || typeof value === "number") return `${pad}<${key} type="${typeof value}">${value}</${key}>\n`;
  if (typeof value === "object" && !Array.isArray(value)) {
    const inner = Object.entries(value)
      .map(([k, v]) => fieldXml(k, v, `${pad}  `))
      .join("");
    return `${pad}<${key} type="object">\n${inner}${pad}</${key}>\n`;
  }
  if (Array.isArray(value)) return ""; // only `lines` is a list, written as <Items>
  return value === "" ? `${pad}<${key}/>\n` : `${pad}<${key}>${esc(value)}</${key}>\n`;
}

/** The printed description, with an incomplete line filled out with the defaults first. */
const describe = (line, item, regKey) => {
  try {
    return basicDescription({ ...newLine(item, regKey), ...line }, item);
  } catch {
    return [item.un, item.name, item.hazardClass, item.pg].filter(Boolean).join(", ");
  }
};

/**
 * The declaration as an XML document. `items` is the regulation's hazmat table (for the
 * printed description of each line).
 */
export function declarationToXml(decl, regKey, items = [], { now = new Date() } = {}) {
  const shipment = [...SHIPMENT_FIELDS, ...Object.keys(decl).filter((k) => k !== "lines" && !SHIPMENT_FIELDS.includes(k))]
    .filter((k) => k in decl || SHIPMENT_FIELDS.includes(k))
    .map((k) => fieldXml(k, decl[k], "    "))
    .join("");
  const lines = (decl.lines || [])
    .map((line) => {
      const item = items[line.id];
      const head = attrs(item ? { un: item.un, name: item.name, class: item.hazardClass, pg: item.pg } : {});
      const printed = item ? `      <Description>${esc(describe(line, item, regKey))}</Description>\n` : "";
      const body = Object.entries(line)
        .map(([k, v]) => fieldXml(k, v, "      "))
        .join("");
      return `    <Item${head}>\n${printed}${body}    </Item>\n`;
    })
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<!-- Shipper's declaration for dangerous goods (${REGULATION_NAMES[regKey] || regKey}), saved from HazRef. ` +
    `Open it in HazRef's Shipper's declaration page (Open file) to edit or print it. -->\n` +
    `<ShippersDeclaration xmlns="${XML_NS}" version="${XML_VERSION}"${attrs({ regulation: regKey, saved: now.toISOString() })}>\n` +
    `  <Shipment>\n${shipment}  </Shipment>\n` +
    `  <Items>\n${lines}  </Items>\n` +
    `</ShippersDeclaration>\n`
  );
}

// What the form is called in file names: the AFMAN declaration is DAF Form 7507.
const FORM_NAMES = { afman: "DAF7507", cfr: "ShippingPaper", iata: "DGD" };

/** The shipment's TCN: AFMAN keeps it in the reference box, 49 CFR and IATA in their own field. */
export const tcnOf = (decl, regKey) => String((regKey === "afman" ? decl.reference : decl.tcn) || "").trim();

/**
 * The name for the declaration's files (saved page, XML data, PDF), without the extension:
 * "<TCN>_DAF7507" (e.g. FA50306340A0010XX_DAF7507). Without a TCN: "DAF7507_<date>".
 */
export function declarationBaseName(decl, regKey) {
  const form = FORM_NAMES[regKey] || "Declaration";
  const tcn = tcnOf(decl, regKey)
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "")
    .slice(0, 40);
  return tcn ? `${tcn}_${form}` : `${form}_${decl.date || new Date().toISOString().slice(0, 10)}`;
}

/** A file name for the download: "FA50306340A0010XX_DAF7507.html" (or .xml). */
export const declarationFileName = (decl, regKey, ext = "xml") => `${declarationBaseName(decl, regKey)}.${ext}`;

// ---------- reading a file ----------

const childElements = (el) => Array.from(el.childNodes).filter((n) => n.nodeType === 1);

/** One element back into a value (the reverse of fieldXml). */
function readField(el) {
  if (el.getAttribute("auto") === "true") return undefined;
  const type = el.getAttribute("type");
  if (type === "null") return null;
  if (type === "object") return Object.fromEntries(childElements(el).map((c) => [c.localName, readField(c)]));
  const text = el.textContent;
  if (type === "boolean") return text.trim() === "true";
  if (type === "number") return Number(text.trim());
  return text;
}

export class DeclarationFileError extends Error {}

/**
 * Read a saved declaration. Returns { regKey, decl, notes }: notes are the things the user
 * should know (items matched by name, items not found, a file from a newer version …).
 * `itemsFor(regKey)` gives the hazmat table of a regulation (may return a promise).
 * Throws DeclarationFileError when the file isn't a HazRef declaration.
 */
export async function declarationFromXml(text, itemsFor) {
  if (!String(text || "").trim()) throw new DeclarationFileError("The file is empty.");
  // a declaration saved as a page (Save as file) carries its XML inside
  text = declarationXmlIn(text);
  // DOMParser doesn't load external entities or DTDs, so a hostile file can't reach anything.
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new DeclarationFileError("This isn't a valid XML file.");
  const root = doc.documentElement;
  if (root.localName !== "ShippersDeclaration" || (root.namespaceURI && root.namespaceURI !== XML_NS)) {
    throw new DeclarationFileError("This XML file isn't a HazRef shipper's declaration.");
  }
  const regKey = root.getAttribute("regulation");
  if (!REGULATION_NAMES[regKey]) throw new DeclarationFileError(`Unknown regulation in the file: “${regKey || "none"}”.`);
  const notes = [];
  const version = Number(root.getAttribute("version") || 1);
  if (version > XML_VERSION) notes.push("This file was saved by a newer version of HazRef; anything this version doesn't know was left out.");

  const section = (name) => childElements(root).find((c) => c.localName === name);
  const fields = {};
  const shipment = section("Shipment");
  if (shipment) childElements(shipment).forEach((c) => (fields[c.localName] = readField(c)));
  // fields the file doesn't have take the blank form's values (but no default shipper: the file says who)
  const blank = blankDeclaration(regKey, null);
  const decl = { ...blank, ...Object.fromEntries(Object.entries(fields).filter(([k]) => k in blank)), lines: [] };
  if (!fields.certification) decl.certification = CERTIFICATIONS[regKey] || blank.certification;

  const items = (await itemsFor(regKey)) || [];
  const itemEls = section("Items") ? childElements(section("Items")).filter((c) => c.localName === "Item") : [];
  itemEls.forEach((el, n) => {
    const line = {};
    childElements(el).forEach((c) => {
      if (c.localName !== "Description") line[c.localName] = readField(c);
    });
    const wanted = { un: el.getAttribute("un") || "", name: el.getAttribute("name") || "", pg: el.getAttribute("pg") || "" };
    const label = [wanted.un, wanted.name].filter(Boolean).join(" ") || `line ${n + 1}`;
    // The table position saved in the file is used only if it's still the same material.
    const atId = items[Number(line.id)];
    const same = atId && (!wanted.un || atId.un === wanted.un) && (!wanted.name || atId.name === wanted.name);
    const match = same ? atId : wanted.un || wanted.name ? findEquivalent(wanted, items) : null;
    if (!match) {
      notes.push(`${label}: not in the current ${REGULATION_NAMES[regKey]} table, so it was left out. Add it again.`);
      return;
    }
    if (!same) notes.push(`${label}: matched to “${[match.un, match.name, match.pg].filter(Boolean).join(" ")}” in the current table. Check it.`);
    // fields the file lacks (an older or hand-edited file) take a new line's defaults
    decl.lines.push({ ...newLine(match, regKey), ...line, id: match.id });
  });
  return { regKey, decl, notes };
}

// ---------- the declaration as a page that looks like the form ----------
// "Save as file" writes an HTML page: open it in any browser and it shows the declaration as
// printed (and prints the same), with the XML above embedded in it, so HazRef can open it again.

const EMBED_ID = "hazref-declaration";

/**
 * A self-contained HTML page: the form as shown (`formHtml`), the page's styles (`css`), and
 * the declaration's XML, which HazRef reads back when the page is opened with Open file.
 */
export function declarationToHtml({ xml, formHtml, css = "", title = "Shipper's Declaration for Dangerous Goods", savedOn = new Date() }) {
  // the XML goes in a <script type="application/xml"> block, which the browser doesn't run or show;
  // its text can't end the block early: < in values is already &lt;, and the comment is dropped
  const data = xml.replace(/<!--[\s\S]*?-->\n?/g, "").replace(/<\/script/gi, "<\\/script");
  const when = savedOn.toISOString().slice(0, 10);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="HazRef">
<title>${esc(title)}</title>
<style>
${css.replace(/<\/style/gi, "<\\/style")}
/* the saved page */
body { margin: 0; padding: 16px; background: #e9ecef; }
.saved-note { max-width: 8.5in; margin: 0 auto 12px; font: 14px/1.4 system-ui, sans-serif; color: #333; }
.saved-form { width: 8.5in; margin: 0 auto; }
.saved-form .decl-doc { box-shadow: 0 1px 4px rgba(0, 0, 0, 0.2); }
@media print { body { padding: 0; background: #fff; } .saved-note { display: none; } .saved-form { width: auto; } }
</style>
</head>
<body>
<p class="saved-note no-print">Saved from HazRef on ${when}. Print it with Ctrl+P (⌘P on a Mac). To change it, open this file in HazRef's Shipper's declaration page with <b>Open file</b>.</p>
<main class="saved-form">
${formHtml}
</main>
<script type="application/xml" id="${EMBED_ID}">
${data}</script>
</body>
</html>
`;
}

/** The declaration XML in a saved file: an HTML page saved by HazRef, or an XML file. */
export function declarationXmlIn(text) {
  const t = String(text || "");
  if (!/^\s*(<!DOCTYPE html|<html)/i.test(t)) return t;
  const doc = new DOMParser().parseFromString(t, "text/html");
  const block = doc.getElementById(EMBED_ID);
  if (!block) throw new DeclarationFileError("This web page wasn't saved by HazRef's Shipper's declaration page.");
  return block.textContent.trim();
}
