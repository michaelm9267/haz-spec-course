// "My declarations": Shipper's Declarations saved by name in this browser (and synced with an
// account when signed in). Each one is its own key, hazref.saved.decl.<id>, holding
// { id, name, reg, savedAt, decl }. The working draft per regulation (hazref.declaration.<reg>)
// is separate: opening a saved declaration copies it into the draft.

export const PREFIX = "hazref.saved.decl.";
const EVENT = "hazref-saved-declarations";

const storage = () => (typeof localStorage !== "undefined" ? localStorage : null);

const parse = (key, text) => {
  try {
    const d = JSON.parse(text);
    if (d && typeof d.name === "string" && d.decl && Array.isArray(d.decl.lines) && d.reg) return { ...d, key };
  } catch {
    // not one of ours
  }
  return null;
};

/** Every saved declaration, newest first. */
export function listSaved(store = storage()) {
  if (!store) return [];
  const out = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && k.startsWith(PREFIX)) {
      const d = parse(k, store.getItem(k));
      if (d) out.push(d);
    }
  }
  return out.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

const notify = () => typeof window !== "undefined" && window.dispatchEvent(new CustomEvent(EVENT));

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Saves a declaration; with `id`, replaces that one. Returns the saved entry. */
export function saveDeclaration({ id, name, reg, decl }, store = storage(), now = Date.now()) {
  const entry = { id: id || newId(), name: String(name || "").trim() || "Untitled declaration", reg, savedAt: now, decl };
  store.setItem(PREFIX + entry.id, JSON.stringify(entry));
  notify();
  return { ...entry, key: PREFIX + entry.id };
}

export function deleteSaved(id, store = storage()) {
  store.removeItem(PREFIX + id);
  notify();
}

/** A short summary of what's in a saved declaration, for the list. */
export const savedSummary = (d) => {
  const n = d.decl.lines.length;
  return `${n} material${n === 1 ? "" : "s"}`;
};

/** Keeps a draft that sync is about to replace (account.js), so no work is lost. */
export function keepDraftCopy(draftKey, value, store = storage(), now = Date.now()) {
  const reg = draftKey.split(".").pop();
  const decl = JSON.parse(value);
  if (!decl || !Array.isArray(decl.lines)) return null;
  const empty = decl.lines.length === 0 && !String(decl.consignee || "").trim() && !String(decl.reference || decl.tcn || "").trim();
  if (empty) return null; // a blank form isn't worth keeping
  const when = new Date(now).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return saveDeclaration({ name: `Draft kept from this device (${when})`, reg, decl }, store, now);
}

export const SAVED_EVENT = EVENT;
