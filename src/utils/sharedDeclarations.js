// Sharing saved declarations with other HazRef users (accounts-worker: /shared). A shared copy is
// stored readable on the server, unlike everything else an account syncs, and is listed only while
// its owner's account is public. The signer's name and title are left out.

import { loadRegulation } from "../regulations/RegulationContext";

export const PERSONAL_FIELDS = ["signatory", "signatoryTitle"];

/** The declaration as it's shared: without the person who signs it. */
export function shareableDecl(decl) {
  const copy = JSON.parse(JSON.stringify(decl));
  PERSONAL_FIELDS.forEach((k) => delete copy[k]);
  return copy;
}

/** One line per material, e.g. "UN1203 Gasoline, 3, II", for the list and for searching. */
export function materialsOf(decl, items = []) {
  return (decl.lines || [])
    .map((line) => {
      const item = items[line.id];
      if (!item) return "";
      const name = line.psn || item.name;
      return [item.un, name, item.hazardClass, item.pg].filter(Boolean).join(", ").replace(/^(UN|NA|ID)(\d{4}), /, "$1$2 ").slice(0, 200);
    })
    .filter(Boolean)
    .slice(0, 100);
}

/** Shares (or updates) a saved declaration. `request` is useAccount().request. */
export async function shareSaved(request, entry) {
  let items = [];
  try {
    items = (await loadRegulation(entry.reg)).items;
  } catch {
    // shared without the material summary
  }
  return request("/shared", {
    method: "PUT",
    body: { sourceId: entry.id, name: entry.name, reg: entry.reg, decl: shareableDecl(entry.decl), materials: materialsOf(entry.decl, items) },
  });
}

export const unshareSaved = (request, entry) => request("/shared", { method: "DELETE", body: { sourceId: entry.id } });
