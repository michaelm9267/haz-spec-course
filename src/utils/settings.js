// App-wide settings (Settings page) and the list of what HazRef keeps in this browser.
//
// Everything HazRef remembers is in localStorage under keys that start with "hazref.". Nothing
// is sent anywhere. Settings live in one key; other features keep their own keys (drafts, home
// station, recent DoDAACs...) and the Settings page lists and clears those too.

import { useCallback, useEffect, useState } from "react";

const KEY = "hazref.settings";
const EVENT = "hazref-settings";
export const PREFIX = "hazref.";

export const TEXT_SIZES = {
  normal: { label: "Standard", scale: "" },
  large: { label: "Large", scale: "112.5%" },
  xlarge: { label: "Extra large", scale: "125%" },
};

export const DEFAULT_SETTINGS = { textSize: "normal", installHint: true, accountPrompt: true };

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    const s = { ...DEFAULT_SETTINGS, ...(saved && typeof saved === "object" ? saved : {}) };
    if (!TEXT_SIZES[s.textSize]) s.textSize = DEFAULT_SETTINGS.textSize;
    s.installHint = s.installHint !== false;
    s.accountPrompt = s.accountPrompt !== false;
    return s;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Puts the settings that change the whole page into effect. */
export function applySettings(s = loadSettings()) {
  if (typeof document === "undefined") return;
  document.documentElement.style.fontSize = TEXT_SIZES[s.textSize]?.scale || "";
}

export function saveSettings(next) {
  const s = { ...loadSettings(), ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // storage unavailable: the change lasts for this page only
  }
  applySettings(s);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: s }));
  return s;
}

/** [settings, update]: shared by every component that shows a setting. */
export function useSettings() {
  const [s, setS] = useState(loadSettings);
  useEffect(() => {
    const sync = (e) => setS(e.detail || loadSettings());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  const update = useCallback((next) => setS(saveSettings(next)), []);
  return [s, update];
}

// ---------- what's saved in this browser ----------

const REG_NAMES = { afman: "AFMAN 24-604", cfr: "49 CFR", iata: "IATA DGR" };
const regName = (k) => REG_NAMES[k] || k;

/** Plain-words name for a saved key: { label, group } (group "work" = drafts and lists, "pref" = preferences). */
export function describeKey(key, value) {
  let m;
  if (key.startsWith("hazref.saved.decl.")) {
    let name = "";
    try {
      name = JSON.parse(value).name;
    } catch {
      // unreadable: fall back to the plain label
    }
    return { label: `Saved declaration${name ? `: ${name}` : ""}`, group: "work" };
  }
  if (key === "hazref.account") return { label: "Account sign-in and sync status (signs you out on this device)", group: "pref" };
  if ((m = key.match(/^hazref\.declaration\.(afman|cfr|iata)$/))) return { label: `Shipper's Declaration draft (${regName(m[1])})`, group: "work" };
  if ((m = key.match(/^hazref\.packaging\.(\w+)$/))) return { label: `Packaging Guide answers (${regName(m[1])})`, group: "work" };
  if (key === "hazref.homeShipper") return { label: "Home station (default shipper)", group: "work" };
  if (key === "hazref.dodaac.recent") return { label: "Recently picked DoDAACs", group: "work" };
  if (key === "hazref.regulation") return { label: "Last regulation used", group: "pref" };
  if (key === "hazref.afman.chapter3") return { label: "Chapter 3 mission setting", group: "pref" };
  if (key === "hazref.declaration.redBorders") return { label: "Declaration red border setting", group: "pref" };
  if (key === KEY) return { label: "Display and app settings", group: "pref" };
  return { label: key.slice(PREFIX.length), group: "pref" };
}

/** Everything HazRef has saved here: [{ key, label, group, bytes }], drafts first. */
export function savedData(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return [];
  const out = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(PREFIX)) continue;
      const value = storage.getItem(key) || "";
      out.push({ key, ...describeKey(key, value), bytes: (key.length + value.length) * 2 });
    }
  } catch {
    return out;
  }
  return out.sort((a, b) => (a.group === b.group ? a.label.localeCompare(b.label) : a.group === "work" ? -1 : 1));
}

/** Removes saved keys (all of HazRef's when none are given). */
export function clearSaved(keys, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return;
  const list = keys || savedData(storage).map((d) => d.key);
  list.forEach((k) => {
    try {
      storage.removeItem(k);
    } catch {
      // ignore
    }
  });
}

export const formatBytes = (n) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** The link that opens the app: its home page, or the page being viewed. */
export function appLink(which = "home", loc = typeof window !== "undefined" ? window.location : null) {
  if (!loc) return "";
  const base = `${loc.origin}${loc.pathname}`;
  return which === "page" && loc.hash && loc.hash !== "#/" ? `${base}${loc.hash}` : base;
}
