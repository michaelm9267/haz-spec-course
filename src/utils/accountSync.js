// Syncing HazRef's saved data with an account (the engine; React and the network are in account.js).
//
// The app keeps working from localStorage exactly as it does without an account. When signed in,
// this compares the synced keys with what was last synced, uploads local changes (encrypted) and
// downloads other devices' changes. Each key is one item on the server.
//
// Conflicts (the same item changed on two devices between syncs): the newer edit wins. A
// Shipper's Declaration draft that loses is never thrown away: it's kept in My declarations.

import { decryptItem, encryptItem } from "./accountCrypto";

/** The keys that follow the account: drafts, saved declarations, home station, recent DoDAACs. */
export const SYNC_KEY = /^hazref\.(declaration\.(afman|cfr|iata)|declaration\.redBorders|packaging\.[A-Za-z0-9_-]+|homeShipper|dodaac\.recent|saved\.[A-Za-z0-9._-]+)$/;
const DRAFT_KEY = /^hazref\.declaration\.(afman|cfr|iata)$/;

/** FNV-1a (53-bit) of a stored value; null (not stored) has its own hash. */
export function hashText(s) {
  if (s === null || s === undefined) return "-";
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return ((h2 >>> 0) * 2097152 + ((h1 >>> 0) & 0x1fffff)).toString(36) + ":" + s.length;
}

export const emptySyncState = () => ({ cursor: 0, synced: {}, dirtyAt: {}, linked: false });

const syncableLocalKeys = (storage) => {
  const out = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && SYNC_KEY.test(k)) out.push(k);
  }
  return out;
};

const read = (storage, k) => {
  try {
    return storage.getItem(k);
  } catch {
    return null;
  }
};
const write = (storage, k, v) => {
  try {
    if (v === null) storage.removeItem(k);
    else storage.setItem(k, v);
  } catch {
    // storage full or unavailable: the next sync tries again
  }
};

/** True when there's something to upload (cheap: no network, no crypto). */
export function hasLocalChanges(storage, state) {
  const keys = new Set([...syncableLocalKeys(storage), ...Object.keys(state.synced)]);
  for (const k of keys) if (hashText(read(storage, k)) !== (state.synced[k]?.hash ?? hashText(null))) return true;
  return false;
}

/**
 * One sync: download, then upload. Returns { state, changed (keys written here), kept (drafts
 * saved to My declarations), errors }.
 *   storage   localStorage (or a stand-in)
 *   api       { getItems(since) → { items, cursor }, putItems(items) → { results } }
 *   dataKey   the account's AES key (CryptoKey)
 *   keepCopy  (key, value) → saves a declaration draft that's about to be replaced
 *   canUpload () → false stops before uploading (signed out mid-sync, or this device's data was
 *             just cleared: an upload then would delete it from the account too)
 */
export async function syncOnce({ storage, api, dataKey, state: input, keepCopy = () => {}, canUpload = () => true, now = Date.now() }) {
  const state = { cursor: input.cursor || 0, synced: { ...input.synced }, dirtyAt: { ...input.dirtyAt }, linked: Boolean(input.linked) };
  const changed = new Set();
  const kept = [];
  const errors = [];
  const knownHash = (k) => state.synced[k]?.hash ?? hashText(null);
  const isDirty = (k) => hashText(read(storage, k)) !== knownHash(k);

  // when each local change was first noticed: the "edit time" used for conflicts
  for (const k of new Set([...syncableLocalKeys(storage), ...Object.keys(state.synced)])) {
    if (isDirty(k)) state.dirtyAt[k] ||= now;
    else delete state.dirtyAt[k];
  }

  const applyRemote = async (r) => {
    let value = null;
    let editedAt = 0;
    if (r.data) {
      try {
        const item = await decryptItem(dataKey, r.key, r.data);
        value = typeof item.v === "string" ? item.v : null;
        editedAt = Number(item.t) || 0;
      } catch {
        errors.push(`Couldn't decrypt ${r.key}.`);
        return;
      }
    }
    if (!SYNC_KEY.test(r.key)) return;
    const local = read(storage, r.key);
    const take = () => {
      if (local !== value) {
        write(storage, r.key, value);
        changed.add(r.key);
      }
      state.synced[r.key] = { seq: r.seq, hash: hashText(value) };
      delete state.dirtyAt[r.key];
    };
    if (!isDirty(r.key) || local === value) return take();
    // changed here and on another device (or this device's own data, met for the first time)
    const localNewer = state.linked && (state.dirtyAt[r.key] || now) > editedAt;
    if (localNewer) {
      // keep ours; it uploads below with the server's seq as its base
      state.synced[r.key] = { seq: r.seq, hash: knownHash(r.key) };
      return;
    }
    if (DRAFT_KEY.test(r.key) && local) {
      try {
        keepCopy(r.key, local);
        kept.push(r.key);
      } catch {
        // couldn't keep a copy: keep ours instead of losing it
        state.synced[r.key] = { seq: r.seq, hash: knownHash(r.key) };
        return;
      }
    }
    take();
  };

  // ---- download ----
  const got = await api.getItems(state.cursor);
  for (const r of got.items) await applyRemote(r);
  state.cursor = Math.max(state.cursor, Number(got.cursor) || 0);

  // ---- upload ----
  if (!canUpload()) return { state, changed: [...changed], kept, errors };
  const pending = [];
  for (const k of new Set([...syncableLocalKeys(storage), ...Object.keys(state.synced)])) {
    if (!isDirty(k)) continue;
    const value = read(storage, k);
    if (value === null && !state.synced[k]) continue; // never uploaded: nothing to delete
    pending.push({ k, value });
  }
  for (let i = 0; i < pending.length; i += 50) {
    const batch = pending.slice(i, i + 50);
    const items = [];
    for (const { k, value } of batch)
      items.push({ key: k, base: state.synced[k]?.seq || 0, data: value === null ? null : await encryptItem(dataKey, k, { v: value, t: state.dirtyAt[k] || now }) });
    const res = await api.putItems(items);
    for (const r of res.results) {
      const sent = batch.find((b) => b.k === r.key);
      if (r.ok) {
        state.synced[r.key] = { seq: r.seq, hash: hashText(sent.value) };
        delete state.dirtyAt[r.key];
      } else if (r.conflict) {
        // someone else wrote it since our download: settle it now, upload again next time
        if (r.current) await applyRemote({ key: r.key, seq: r.current.seq, data: r.current.data });
        else state.synced[r.key] = { seq: 0, hash: knownHash(r.key) };
      } else if (r.error) errors.push(r.error);
    }
  }
  state.linked = true;
  return { state, changed: [...changed], kept, errors };
}
