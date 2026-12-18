/* global globalThis */
// End-to-end encryption for HazRef accounts (Web Crypto, in the browser).
//
// The password never leaves the device. From it (PBKDF2-SHA-256, 600,000 rounds, per-user salt)
// come two keys: an "auth" key, sent to the server to prove the password (the server stores only
// a keyed hash of it), and a "wrap" key that stays here. Each account has a random data key
// (AES-256-GCM) that encrypts every synced item; the server keeps it only wrapped (encrypted) with
// the wrap key, and a second copy wrapped with the recovery code's key. So the server, and anyone
// who reads its database, sees usernames and ciphertext only.
//
// A lost password can't be reset by the server (it can't decrypt anything); the recovery code,
// shown once at sign-up, is the way back in.

export const DEFAULT_ITERATIONS = 600000;
export const RECOVERY_ITERATIONS = 100000; // the code itself is 160 random bits

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

export function b64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

export function unb64(s) {
  const bin = atob(String(s));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const newSalt = () => b64(randomBytes(16));

/** { auth: base64, wrap: CryptoKey } from a password (or recovery code) and its salt. */
export async function deriveKeys(secret, salt, iterations = DEFAULT_ITERATIONS) {
  const base = await subtle().importKey("raw", enc.encode(String(secret).normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  const master = await subtle().deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations }, base, 256);
  const hk = await subtle().importKey("raw", master, "HKDF", false, ["deriveBits", "deriveKey"]);
  const info = (s) => ({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: enc.encode(s) });
  const auth = await subtle().deriveBits(info("hazref-auth-v1"), hk, 256);
  const wrap = await subtle().deriveKey(info("hazref-wrap-v1"), hk, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { auth: b64(auth), wrap };
}

async function seal(key, bytes, aad) {
  const iv = randomBytes(12);
  const params = { name: "AES-GCM", iv, ...(aad ? { additionalData: enc.encode(aad) } : {}) };
  const ct = await subtle().encrypt(params, key, bytes);
  return `${b64(iv)}.${b64(ct)}`;
}

async function open(key, sealed, aad) {
  const [iv, ct] = String(sealed).split(".");
  if (!iv || !ct) throw new Error("bad ciphertext");
  const params = { name: "AES-GCM", iv: unb64(iv), ...(aad ? { additionalData: enc.encode(aad) } : {}) };
  return new Uint8Array(await subtle().decrypt(params, key, unb64(ct)));
}

const importDataKey = (raw) => subtle().importKey("raw", raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);

/** A new random data key: { raw (base64, kept on this device), key (CryptoKey) }. */
export async function newDataKey() {
  const raw = randomBytes(32);
  return { raw: b64(raw), key: await importDataKey(raw) };
}

export const dataKeyFromRaw = (raw) => importDataKey(unb64(raw));

export const wrapDataKey = (wrapKey, raw) => seal(wrapKey, unb64(raw), "hazref-data-key");

/** The data key (base64) from its wrapped form; throws if the wrap key is wrong. */
export const unwrapDataKey = async (wrapKey, wrapped) => b64(await open(wrapKey, wrapped, "hazref-data-key"));

/** Encrypts one synced item. The item's key is bound in, so ciphertext can't be moved to another key. */
export const encryptItem = (dataKey, itemKey, value) => seal(dataKey, enc.encode(JSON.stringify(value)), itemKey);

export const decryptItem = async (dataKey, itemKey, sealed) => JSON.parse(dec.decode(await open(dataKey, sealed, itemKey)));

// ---------- recovery code ----------

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32: no I, L, O, U

/** 32 characters (160 bits) in groups of 4: "7QK2-..." */
export function newRecoveryCode() {
  const bytes = randomBytes(20);
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out.match(/.{4}/g).join("-");
}

/** The code as typed: case, spaces and dashes ignored; O→0 and I/L→1, as Crockford base32 allows. */
export const normalizeRecoveryCode = (code) =>
  String(code || "")
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");

export const isRecoveryCode = (code) => new RegExp(`^[${ALPHABET}]{32}$`).test(normalizeRecoveryCode(code));
