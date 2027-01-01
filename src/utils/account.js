/* global globalThis */
// Optional HazRef accounts: sign-up, sign-in, recovery and background sync (see accountCrypto.js
// for the encryption, accountSync.js for the sync rules, accounts-worker/ for the server).
//
// Accounts are turned on by setting REACT_APP_ACCOUNT_API (the accounts Worker's address) when
// the site is built. Without it, nothing here runs and the app is unchanged. Signed out, the app
// works exactly as before; signing in only adds syncing.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_ITERATIONS,
  RECOVERY_ITERATIONS,
  dataKeyFromRaw,
  deriveKeys,
  newDataKey,
  newRecoveryCode,
  newSalt,
  normalizeRecoveryCode,
  unwrapDataKey,
  wrapDataKey,
} from "./accountCrypto";
import { SYNC_KEY, emptySyncState, hasLocalChanges, syncOnce } from "./accountSync";
import { keepDraftCopy } from "./savedDeclarations";

export const ACCOUNT_API = String(process.env.REACT_APP_ACCOUNT_API || "").replace(/\/+$/, "");
export const SESSION_KEY = "hazref.account";
export const SYNCED_EVENT = "hazref-synced";
export const USERNAME_RULE = /^[a-z0-9][a-z0-9._-]{2,31}$/;
export const MIN_PASSWORD = 10;

export class AccountError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}

/** Calls the account service. opts: { method, body, token, base, fetchImpl }. */
export async function call(path, { method = "GET", body, token, base = ACCOUNT_API, fetchImpl = globalThis.fetch } = {}) {
  let res;
  try {
    res = await fetchImpl(`${base}${path}`, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new AccountError("Can't reach the account service. Check your connection and try again.");
  }
  let data = {};
  try {
    data = await res.json();
  } catch {
    // no body
  }
  if (!res.ok) throw new AccountError(data.error || `The account service answered ${res.status}.`, res.status);
  return data;
}

export const normalizeUsername = (u) => String(u || "").trim().toLowerCase();

export function checkNewCredentials(username, password, confirm) {
  if (!USERNAME_RULE.test(normalizeUsername(username))) return "Usernames are 3–32 characters: letters, numbers, dots, dashes or underscores.";
  if (String(password).length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for your password.`;
  if (confirm !== undefined && password !== confirm) return "The passwords don't match.";
  return "";
}

// ---------- account operations (no React; `opts` are passed to call()) ----------

/** Creates an account. → { session, recoveryCode } */
export async function createAccount(username, password, opts = {}) {
  const user = normalizeUsername(username);
  const iterations = opts.iterations || DEFAULT_ITERATIONS;
  const salt = newSalt();
  const pw = await deriveKeys(password, salt, iterations);
  const dk = await newDataKey();
  const recoveryCode = newRecoveryCode();
  const rcSalt = newSalt();
  const rc = await deriveKeys(normalizeRecoveryCode(recoveryCode), rcSalt, RECOVERY_ITERATIONS);
  const res = await call("/signup", {
    ...opts,
    method: "POST",
    body: {
      username: user,
      salt,
      iterations,
      auth: pw.auth,
      wrappedKey: await wrapDataKey(pw.wrap, dk.raw),
      rcSalt,
      rcAuth: rc.auth,
      rcWrappedKey: await wrapDataKey(rc.wrap, dk.raw),
    },
  });
  return { session: { username: user, token: res.token, dataKey: dk.raw, sync: emptySyncState() }, recoveryCode };
}

/** Signs in. → session */
export async function signIn(username, password, opts = {}) {
  const user = normalizeUsername(username);
  const pre = await call("/prelogin", { ...opts, method: "POST", body: { username: user } });
  const pw = await deriveKeys(password, pre.salt, pre.iterations);
  const res = await call("/login", { ...opts, method: "POST", body: { username: user, auth: pw.auth } });
  let dataKey;
  try {
    dataKey = await unwrapDataKey(pw.wrap, res.wrappedKey);
  } catch {
    throw new AccountError("Signed in, but couldn't unlock your data. Try your password again.");
  }
  return { username: user, token: res.token, dataKey, sync: emptySyncState() };
}

/** Sets a new password with the recovery code. → session */
export async function recoverAccount(username, code, newPassword, opts = {}) {
  const user = normalizeUsername(username);
  const pre = await call("/prelogin", { ...opts, method: "POST", body: { username: user } });
  const rc = await deriveKeys(normalizeRecoveryCode(code), pre.rcSalt, RECOVERY_ITERATIONS);
  const begin = await call("/recover/begin", { ...opts, method: "POST", body: { username: user, rcAuth: rc.auth } });
  const dataKey = await unwrapDataKey(rc.wrap, begin.rcWrappedKey);
  const iterations = opts.iterations || DEFAULT_ITERATIONS;
  const salt = newSalt();
  const pw = await deriveKeys(newPassword, salt, iterations);
  const res = await call("/recover/finish", {
    ...opts,
    method: "POST",
    body: { username: user, rcAuth: rc.auth, salt, iterations, auth: pw.auth, wrappedKey: await wrapDataKey(pw.wrap, dataKey) },
  });
  return { username: user, token: res.token, dataKey, sync: emptySyncState() };
}

/** Changes the password (signs out other devices). → updated session */
export async function changePassword(session, oldPassword, newPassword, opts = {}) {
  const pre = await call("/prelogin", { ...opts, method: "POST", body: { username: session.username } });
  const old = await deriveKeys(oldPassword, pre.salt, pre.iterations);
  const iterations = opts.iterations || DEFAULT_ITERATIONS;
  const salt = newSalt();
  const pw = await deriveKeys(newPassword, salt, iterations);
  const res = await call("/password", {
    ...opts,
    method: "POST",
    token: session.token,
    body: { auth: old.auth, salt, iterations, newAuth: pw.auth, wrappedKey: await wrapDataKey(pw.wrap, session.dataKey) },
  });
  return { ...session, token: res.token };
}

/** Deletes the account and everything synced to it (this device's copy stays). */
export async function deleteAccount(session, password, opts = {}) {
  const pre = await call("/prelogin", { ...opts, method: "POST", body: { username: session.username } });
  const pw = await deriveKeys(password, pre.salt, pre.iterations);
  await call("/account", { ...opts, method: "DELETE", token: session.token, body: { auth: pw.auth } });
}

// ---------- the session on this device ----------

export function loadSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY));
    return s && s.username && s.token && s.dataKey ? { ...s, sync: s.sync || emptySyncState() } : null;
  } catch {
    return null;
  }
}

const saveSession = (s) => {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // storage unavailable: signed in for this page only
  }
};

/** Removes this device's copy of the synced data (drafts, saved declarations, home station...). */
export function removeLocalCopy(storage = localStorage) {
  const keys = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && SYNC_KEY.test(k)) keys.push(k);
  }
  keys.forEach((k) => storage.removeItem(k));
}

// ---------- React ----------

const AccountContext = createContext({ enabled: false, username: null, status: { state: "off" } });

const SYNC_EVERY = 30000; // download other devices' changes this often while the page is visible
const CHECK_EVERY = 4000; // look for local changes to upload this often

/**
 * Keeps the signed-in session and syncs in the background: on sign-in, when the page is opened
 * or comes back into view, every 30 s while it's visible, and a few seconds after a local change.
 */
export function AccountProvider({ children, base = ACCOUNT_API }) {
  const enabled = Boolean(base);
  const [session, setSession] = useState(() => (enabled ? loadSession() : null));
  const [status, setStatus] = useState(() => ({ state: session ? "idle" : "signedOut", lastSync: session?.lastSync || null, message: "", kept: 0 }));
  // from /me: { public, admin, shared }
  const [profile, setProfile] = useState(null);
  const busy = useRef(false);
  const again = useRef(false);
  const lastPull = useRef(0);
  const opts = useMemo(() => ({ base }), [base]);

  const endSession = useCallback((message = "") => {
    saveSession(null);
    setSession(null);
    setProfile(null);
    setStatus({ state: "signedOut", lastSync: null, message, kept: 0 });
  }, []);

  const syncNow = useCallback(async () => {
    const s = loadSession();
    if (!enabled || !s) return;
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    setStatus((st) => ({ ...st, state: "syncing" }));
    try {
      const api = {
        getItems: (since) => call(`/items?since=${since}`, { ...opts, token: s.token }),
        putItems: (items) => call("/items", { ...opts, method: "PUT", token: s.token, body: { items } }),
      };
      const res = await syncOnce({ storage: localStorage, api, dataKey: await dataKeyFromRaw(s.dataKey), state: s.sync, keepCopy: keepDraftCopy, canUpload: () => loadSession()?.token === s.token });
      lastPull.current = Date.now();
      const latest = loadSession();
      if (!latest || latest.token !== s.token) return; // signed out while syncing
      const lastSync = Date.now();
      saveSession({ ...latest, sync: res.state, lastSync });
      if (res.changed.length) window.dispatchEvent(new CustomEvent(SYNCED_EVENT, { detail: { keys: res.changed } }));
      setStatus((st) => ({ state: "ok", lastSync, message: res.errors[0] || "", kept: st.kept + res.kept.length }));
    } catch (e) {
      if (e.status === 401) endSession("You were signed out (your session ended or your password was changed on another device). Your data on this device is still here.");
      else setStatus((st) => ({ ...st, state: "error", message: e.message || "Sync failed." }));
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        setTimeout(syncNow, 0);
      }
    }
  }, [enabled, opts, endSession]);

  // background sync while signed in
  useEffect(() => {
    if (!session) return undefined;
    syncNow();
    const tick = () => {
      if (document.visibilityState === "hidden") return;
      const s = loadSession();
      if (!s) return;
      if (Date.now() - lastPull.current > SYNC_EVERY || hasLocalChanges(localStorage, s.sync)) syncNow();
    };
    const id = setInterval(tick, CHECK_EVERY);
    const onVisible = () => document.visibilityState === "visible" && syncNow();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", syncNow);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", syncNow);
    };
  }, [session, syncNow]);

  /** A signed-in request to the account service; a 401 ends the session. */
  const request = useCallback(
    async (path, { method = "GET", body } = {}) => {
      const s = loadSession();
      if (!enabled || !s) throw new AccountError("Sign in first.", 401);
      try {
        return await call(path, { ...opts, method, body, token: s.token });
      } catch (e) {
        if (e.status === 401 && loadSession()?.token === s.token) endSession("Your session ended. Sign in again.");
        throw e;
      }
    },
    [enabled, opts, endSession]
  );

  const refreshProfile = useCallback(async () => {
    try {
      const me = await request("/me");
      setProfile({ public: Boolean(me.public), admin: Boolean(me.admin), shared: me.shared || 0 });
    } catch {
      // offline: try again on the next sign-in or page load
    }
  }, [request]);

  useEffect(() => {
    if (session?.token) refreshProfile();
  }, [session?.token, refreshProfile]);

  // signing in or out in another tab
  useEffect(() => {
    if (!enabled) return undefined;
    const onStorage = (e) => {
      if (e.key !== SESSION_KEY) return;
      const s = loadSession();
      setSession((cur) => (cur?.token === s?.token ? cur : s));
      if (!s) setStatus({ state: "signedOut", lastSync: null, message: "", kept: 0 });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [enabled]);

  const start = useCallback((s) => {
    saveSession(s);
    setSession(s);
    setStatus({ state: "idle", lastSync: null, message: "", kept: 0 });
  }, []);

  const value = useMemo(
    () => ({
      enabled,
      username: session?.username || null,
      status,
      syncNow,
      profile,
      admin: Boolean(profile?.admin),
      request,
      refreshProfile,
      /** Public: declarations this account shares are listed for other signed-in users. */
      setPublic: async (value) => {
        await request("/profile", { method: "POST", body: { public: value } });
        setProfile((p) => ({ ...(p || { admin: false, shared: 0 }), public: value }));
      },
      /** A request that works signed in or out (e.g. reading the forum). */
      read: (path) => call(path, { ...opts, token: loadSession()?.token }),
      /** Sends a Help question (signed in or not). */
      ask: async (message, contact = "", page = "") => {
        const s = loadSession();
        return call("/help", { ...opts, method: "POST", token: s?.token, body: { message, contact, page } });
      },
      signUp: async (username, password) => {
        const { session: s, recoveryCode } = await createAccount(username, password, opts);
        start(s);
        return recoveryCode;
      },
      signIn: async (username, password) => start(await signIn(username, password, opts)),
      recover: async (username, code, password) => start(await recoverAccount(username, code, password, opts)),
      changePassword: async (oldPassword, newPassword) => {
        const s = loadSession();
        const next = await changePassword(s, oldPassword, newPassword, opts);
        saveSession({ ...loadSession(), token: next.token });
        setSession(loadSession());
      },
      signOut: async ({ removeData = false } = {}) => {
        const s = loadSession();
        if (s) await call("/logout", { ...opts, method: "POST", token: s.token }).catch(() => {});
        if (removeData) removeLocalCopy();
        endSession();
      },
      deleteAccount: async (password) => {
        await deleteAccount(loadSession(), password, opts);
        endSession("Your account and everything synced to it were deleted. This device's copy is still here.");
      },
    }),
    [enabled, session, status, syncNow, profile, request, refreshProfile, opts, start, endSession]
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export const useAccount = () => useContext(AccountContext);
