// "Add to home screen" support.
//
// Chrome, Edge and Samsung Internet (Android and desktop) fire `beforeinstallprompt` once,
// early in the page's life, when the site can be installed. It's caught here, at import time
// (src/index.js imports this file first), so the button can show the browser's own install
// prompt later. Safari on iPhone/iPad never fires it: there the user adds the site from the
// Share menu, so the app shows those steps instead (InstallHelp.jsx).

import { useSyncExternalStore } from "react";

let deferredPrompt = null;
let installedNow = false;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep the event for our own button instead of the browser's mini bar
    deferredPrompt = e;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedNow = true;
    notify();
  });
}

/** "ios" | "android" | "desktop", from the browser's user agent. */
export function devicePlatform(nav = typeof navigator !== "undefined" ? navigator : {}) {
  const ua = nav.userAgent || "";
  // iPadOS 13+ reports itself as a Mac; a touch screen gives it away
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/** True when the page is running as the installed app (opened from the home screen). */
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return Boolean(window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone);
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const snapshot = () => `${Boolean(deferredPrompt)}|${installedNow}`;

/**
 * { platform, installed, canPrompt, promptInstall }. canPrompt: the browser's own install
 * prompt is available; promptInstall() shows it and resolves to "accepted" or "dismissed".
 */
export function useInstall() {
  useSyncExternalStore(subscribe, snapshot, snapshot);
  return {
    platform: devicePlatform(),
    installed: installedNow || isStandalone(),
    canPrompt: Boolean(deferredPrompt),
    promptInstall: async () => {
      const prompt = deferredPrompt;
      if (!prompt) return "unavailable";
      prompt.prompt();
      const choice = await prompt.userChoice;
      deferredPrompt = null; // a prompt can only be shown once
      notify();
      return choice?.outcome || "dismissed";
    },
  };
}
