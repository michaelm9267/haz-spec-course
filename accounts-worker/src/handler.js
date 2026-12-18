/* global globalThis */
// HazRef accounts: request handling, kept free of Cloudflare and Turso specifics so it can be
// tested with a local SQLite database (src/accountsWorker.test.js).
//
// The server never sees a password or any readable data. Clients send an "auth" key derived from
// the password (src/utils/accountCrypto.js); the server stores an HMAC of it. Synced items arrive
// already encrypted and are stored as opaque text.
//
//   POST   /prelogin         { username }                         → { salt, iterations, rcSalt }
//   POST   /signup           { username, salt, iterations, auth, wrappedKey, rcSalt, rcAuth, rcWrappedKey } → 201 { token }
//   POST   /login            { username, auth }                   → { token, wrappedKey }
//   POST   /logout           (signed in)                          → { ok }
//   GET    /me               (signed in)                          → { username, createdAt, items, bytes }
//   GET    /items?since=N    (signed in)                          → { items: [{ key, seq, data|null }], cursor }
//   PUT    /items            (signed in) { items: [{ key, data|null, base }] } → { results, cursor }
//   POST   /password         (signed in) { auth, salt, iterations, newAuth, wrappedKey } → { token }
//   POST   /recover/begin    { username, rcAuth }                 → { rcWrappedKey }
//   POST   /recover/finish   { username, rcAuth, salt, iterations, auth, wrappedKey } → { token }
//   DELETE /account          (signed in) { auth }                 → { ok }
//   GET    /health                                                → { ok }
// "Signed in" means an "Authorization: Bearer <token>" header. Each item's `seq` is a per-account
// counter: PUT with `base` (the seq the client last saw, 0 for a new key) is refused with a
// conflict when the item changed since, so two devices can't silently overwrite each other.

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    iterations INTEGER NOT NULL,
    verifier TEXT NOT NULL,
    vsalt TEXT NOT NULL,
    wrapped_key TEXT NOT NULL,
    rc_salt TEXT NOT NULL,
    rc_verifier TEXT NOT NULL,
    rc_vsalt TEXT NOT NULL,
    rc_wrapped_key TEXT NOT NULL,
    seq INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS items (
    user_id INTEGER NOT NULL,
    key TEXT NOT NULL,
    seq INTEGER NOT NULL,
    data TEXT,
    bytes INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, key)
  )`,
  `CREATE INDEX IF NOT EXISTS items_seq ON items (user_id, seq)`,
  `CREATE TABLE IF NOT EXISTS attempts (
    k TEXT PRIMARY KEY,
    n INTEGER NOT NULL,
    reset_at INTEGER NOT NULL
  )`,
];

export const LIMITS = {
  itemBytes: 512 * 1024, // one encrypted item
  accountBytes: 20 * 1024 * 1024,
  items: 1000,
  batch: 100,
  sessionDays: 60,
  failures: 10, // per username per window
  ipFailures: 50,
  windowMinutes: 15,
};

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const ITEM_KEY = /^hazref\.[A-Za-z0-9._-]{1,120}$/;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const SEALED = /^[A-Za-z0-9+/]+={0,2}\.[A-Za-z0-9+/]+={0,2}$/;

const enc = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const randomB64 = (n) => b64(globalThis.crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (s) => hex(await subtle().digest("SHA-256", enc.encode(s)));
async function hmac(keyText, message) {
  const key = await subtle().importKey("raw", enc.encode(keyText), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await subtle().sign("HMAC", key, enc.encode(message)));
}
/** What's stored for an auth key: HMAC(pepper + per-user salt, auth). */
const verifierFor = async (pepper, vsalt, auth) => hex(await hmac(`${pepper}:${vsalt}`, auth));
function sameText(a, b) {
  const x = String(a);
  const y = String(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}

class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
const bad = (message) => new HttpError(400, message);

const str = (v, name, test, max = 4096) => {
  if (typeof v !== "string" || !v || v.length > max || (test && !test.test(v))) throw bad(`invalid ${name}`);
  return v;
};
const normUser = (u) => str(typeof u === "string" ? u.trim().toLowerCase() : u, "username", USERNAME, 32);
const iterationsOf = (n) => {
  if (!Number.isInteger(n) || n < 100000 || n > 10000000) throw bad("invalid iterations");
  return n;
};

/** CORS headers for an allowed origin (exact match against the comma-separated list), else none. */
export function corsHeaders(origin, allowed) {
  const list = String(allowed || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!origin || !list.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/**
 * Answer one request. req: { method, url, authorization, ip, body (parsed JSON or null) };
 * exec(sql, args) → rows (plain objects); env: { PEPPER }; now: ms. → { status, body }.
 */
export async function handle(req, exec, env, now = Date.now()) {
  if (!env.PEPPER || env.PEPPER.length < 16) return { status: 500, body: { error: "The account service isn't configured." } };
  const ctx = { req, exec, env, now, body: req.body || {} };
  try {
    const route = `${req.method} ${new URL(req.url).pathname.replace(/\/+$/, "") || "/"}`;
    const fn = ROUTES[route];
    if (!fn) {
      const known = Object.keys(ROUTES).some((r) => r.split(" ")[1] === route.split(" ")[1]);
      return { status: known ? 405 : 404, body: { error: known ? "Method not allowed." : "Not found." } };
    }
    return await fn(ctx);
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message, ...(e.extra || {}) } };
    throw e;
  }
}

// ---------- helpers that use the database ----------

const one = async (exec, sql, args) => (await exec(sql, args))[0] || null;

async function limited(ctx, keys) {
  for (const [k, max] of keys) {
    const row = await one(ctx.exec, "SELECT n, reset_at FROM attempts WHERE k = ?", [k]);
    if (row && row.reset_at > ctx.now && row.n >= max) throw new HttpError(429, "Too many attempts. Try again in a few minutes.");
  }
}
async function failed(ctx, keys) {
  const reset = ctx.now + LIMITS.windowMinutes * 60000;
  for (const [k] of keys) {
    await ctx.exec(
      "INSERT INTO attempts (k, n, reset_at) VALUES (?, 1, ?) ON CONFLICT (k) DO UPDATE SET n = CASE WHEN attempts.reset_at > ? THEN attempts.n + 1 ELSE 1 END, reset_at = CASE WHEN attempts.reset_at > ? THEN attempts.reset_at ELSE ? END",
      [k, reset, ctx.now, ctx.now, reset]
    );
  }
}
const attemptKeys = (ctx, username, kind = "auth") => [
  [`${kind}:u:${username}`, LIMITS.failures],
  [`${kind}:ip:${ctx.req.ip || "?"}`, LIMITS.ipFailures],
];

async function newSession(ctx, userId) {
  const token = randomB64(32);
  await ctx.exec("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?", [userId, ctx.now]);
  await ctx.exec("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)", [
    await sha256(token),
    userId,
    ctx.now,
    ctx.now + LIMITS.sessionDays * 86400000,
  ]);
  return token;
}

async function signedIn(ctx) {
  const m = /^Bearer ([A-Za-z0-9+/=]{20,100})$/.exec(ctx.req.authorization || "");
  if (!m) throw new HttpError(401, "Sign in first.");
  const hash = await sha256(m[1]);
  const row = await one(
    ctx.exec,
    "SELECT u.id, u.username, u.created_at, u.seq, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
    [hash]
  );
  if (!row || row.expires_at < ctx.now) throw new HttpError(401, "Your session has ended. Sign in again.");
  // sliding expiry, written at most once a day
  const fresh = ctx.now + LIMITS.sessionDays * 86400000;
  if (fresh - row.expires_at > 86400000) await ctx.exec("UPDATE sessions SET expires_at = ? WHERE token_hash = ?", [fresh, hash]);
  return { ...row, tokenHash: hash };
}

/** Checks the password's auth key for a user row; counts failures. */
async function checkAuth(ctx, user, auth, username) {
  const keys = attemptKeys(ctx, username);
  await limited(ctx, keys);
  const ok = user && sameText(await verifierFor(ctx.env.PEPPER, user.vsalt, auth), user.verifier);
  if (!ok) {
    await failed(ctx, keys);
    throw new HttpError(401, "Wrong username or password.");
  }
  await ctx.exec("DELETE FROM attempts WHERE k = ?", [keys[0][0]]);
}

/** A stable made-up salt for usernames that don't exist, so /prelogin doesn't reveal who has an account. */
const fakeSalt = async (pepper, what, username) => b64((await hmac(pepper, `${what}:${username}`)).slice(0, 16));

const userByName = (ctx, username) => one(ctx.exec, "SELECT * FROM users WHERE username = ?", [username]);

// ---------- routes ----------

const ROUTES = {
  "GET /health": async () => ({ status: 200, body: { ok: true } }),

  "POST /prelogin": async (ctx) => {
    const username = normUser(ctx.body.username);
    const u = await userByName(ctx, username);
    return {
      status: 200,
      body: u
        ? { salt: u.salt, iterations: u.iterations, rcSalt: u.rc_salt }
        : { salt: await fakeSalt(ctx.env.PEPPER, "salt", username), iterations: 600000, rcSalt: await fakeSalt(ctx.env.PEPPER, "rc", username) },
    };
  },

  "POST /signup": async (ctx) => {
    const b = ctx.body;
    const username = normUser(b.username);
    const ipKey = [[`signup:ip:${ctx.req.ip || "?"}`, 20]];
    await limited(ctx, ipKey);
    const fields = {
      salt: str(b.salt, "salt", B64, 64),
      iterations: iterationsOf(b.iterations),
      auth: str(b.auth, "auth", B64, 64),
      wrappedKey: str(b.wrappedKey, "wrappedKey", SEALED, 256),
      rcSalt: str(b.rcSalt, "rcSalt", B64, 64),
      rcAuth: str(b.rcAuth, "rcAuth", B64, 64),
      rcWrappedKey: str(b.rcWrappedKey, "rcWrappedKey", SEALED, 256),
    };
    if (await userByName(ctx, username)) throw new HttpError(409, "That username is taken.");
    const vsalt = randomB64(16);
    const rcVsalt = randomB64(16);
    const rows = await ctx.exec(
      `INSERT INTO users (username, salt, iterations, verifier, vsalt, wrapped_key, rc_salt, rc_verifier, rc_vsalt, rc_wrapped_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (username) DO NOTHING RETURNING id`,
      [
        username,
        fields.salt,
        fields.iterations,
        await verifierFor(ctx.env.PEPPER, vsalt, fields.auth),
        vsalt,
        fields.wrappedKey,
        fields.rcSalt,
        await verifierFor(ctx.env.PEPPER, rcVsalt, fields.rcAuth),
        rcVsalt,
        fields.rcWrappedKey,
        ctx.now,
      ]
    );
    if (!rows[0]) throw new HttpError(409, "That username is taken.");
    await failed(ctx, ipKey); // counts sign-ups per address, to slow down mass account creation
    return { status: 201, body: { token: await newSession(ctx, rows[0].id), username } };
  },

  "POST /login": async (ctx) => {
    const username = normUser(ctx.body.username);
    const auth = str(ctx.body.auth, "auth", B64, 64);
    const u = await userByName(ctx, username);
    await checkAuth(ctx, u, auth, username);
    return { status: 200, body: { token: await newSession(ctx, u.id), wrappedKey: u.wrapped_key, username } };
  },

  "POST /logout": async (ctx) => {
    const s = await signedIn(ctx);
    await ctx.exec("DELETE FROM sessions WHERE token_hash = ?", [s.tokenHash]);
    return { status: 200, body: { ok: true } };
  },

  "GET /me": async (ctx) => {
    const s = await signedIn(ctx);
    const t = await one(ctx.exec, "SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS bytes FROM items WHERE user_id = ? AND data IS NOT NULL", [s.id]);
    return { status: 200, body: { username: s.username, createdAt: s.created_at, items: t.n, bytes: t.bytes } };
  },

  "GET /items": async (ctx) => {
    const s = await signedIn(ctx);
    const since = Number(new URL(ctx.req.url).searchParams.get("since") || 0);
    if (!Number.isInteger(since) || since < 0) throw bad("invalid since");
    const rows = await ctx.exec("SELECT key, seq, data FROM items WHERE user_id = ? AND seq > ? ORDER BY seq", [s.id, since]);
    return { status: 200, body: { items: rows.map((r) => ({ key: r.key, seq: r.seq, data: r.data ?? null })), cursor: s.seq } };
  },

  "PUT /items": async (ctx) => {
    const s = await signedIn(ctx);
    const list = ctx.body.items;
    if (!Array.isArray(list) || list.length === 0 || list.length > LIMITS.batch) throw bad("invalid items");
    const changes = list.map((it) => {
      const key = str(it && it.key, "key", ITEM_KEY, 128);
      const data = it.data === null ? null : str(it.data, "data", SEALED, LIMITS.itemBytes);
      if (!Number.isInteger(it.base) || it.base < 0) throw bad("invalid base");
      return { key, data, base: it.base };
    });
    const totals = await one(ctx.exec, "SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS bytes FROM items WHERE user_id = ? AND data IS NOT NULL", [s.id]);
    let bytes = totals.bytes;
    let count = totals.n;
    const results = [];
    let cursor = s.seq;
    for (const c of changes) {
      const cur = await one(ctx.exec, "SELECT seq, data, bytes FROM items WHERE user_id = ? AND key = ?", [s.id, c.key]);
      if ((cur ? cur.seq : 0) !== c.base) {
        results.push({ key: c.key, conflict: true, current: cur ? { seq: cur.seq, data: cur.data ?? null } : null });
        continue;
      }
      const size = c.data ? c.data.length : 0;
      const nextBytes = bytes - (cur && cur.data ? cur.bytes : 0) + size;
      const nextCount = count - (cur && cur.data ? 1 : 0) + (c.data ? 1 : 0);
      if (nextBytes > LIMITS.accountBytes || nextCount > LIMITS.items) {
        results.push({ key: c.key, error: "Account storage is full." });
        continue;
      }
      const seqRow = await one(ctx.exec, "UPDATE users SET seq = seq + 1 WHERE id = ? RETURNING seq", [s.id]);
      const seq = seqRow.seq;
      // the WHERE on seq makes the check-and-write atomic if two requests race
      const wrote = cur
        ? await ctx.exec("UPDATE items SET seq = ?, data = ?, bytes = ?, updated_at = ? WHERE user_id = ? AND key = ? AND seq = ? RETURNING seq", [
            seq,
            c.data,
            size,
            ctx.now,
            s.id,
            c.key,
            cur.seq,
          ])
        : await ctx.exec("INSERT INTO items (user_id, key, seq, data, bytes, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, key) DO NOTHING RETURNING seq", [
            s.id,
            c.key,
            seq,
            c.data,
            size,
            ctx.now,
          ]);
      cursor = seq;
      if (!wrote[0]) {
        const now = await one(ctx.exec, "SELECT seq, data FROM items WHERE user_id = ? AND key = ?", [s.id, c.key]);
        results.push({ key: c.key, conflict: true, current: now ? { seq: now.seq, data: now.data ?? null } : null });
        continue;
      }
      bytes = nextBytes;
      count = nextCount;
      results.push({ key: c.key, ok: true, seq });
    }
    return { status: 200, body: { results, cursor } };
  },

  "POST /password": async (ctx) => {
    const s = await signedIn(ctx);
    const b = ctx.body;
    const u = await userByName(ctx, s.username);
    await checkAuth(ctx, u, str(b.auth, "auth", B64, 64), s.username);
    const vsalt = randomB64(16);
    await ctx.exec("UPDATE users SET salt = ?, iterations = ?, verifier = ?, vsalt = ?, wrapped_key = ? WHERE id = ?", [
      str(b.salt, "salt", B64, 64),
      iterationsOf(b.iterations),
      await verifierFor(ctx.env.PEPPER, vsalt, str(b.newAuth, "newAuth", B64, 64)),
      vsalt,
      str(b.wrappedKey, "wrappedKey", SEALED, 256),
      u.id,
    ]);
    await ctx.exec("DELETE FROM sessions WHERE user_id = ?", [u.id]); // signs out every other device
    return { status: 200, body: { token: await newSession(ctx, u.id) } };
  },

  "POST /recover/begin": async (ctx) => {
    const username = normUser(ctx.body.username);
    const u = await recoveryCheck(ctx, username);
    return { status: 200, body: { rcWrappedKey: u.rc_wrapped_key } };
  },

  "POST /recover/finish": async (ctx) => {
    const b = ctx.body;
    const username = normUser(b.username);
    const u = await recoveryCheck(ctx, username);
    const vsalt = randomB64(16);
    await ctx.exec("UPDATE users SET salt = ?, iterations = ?, verifier = ?, vsalt = ?, wrapped_key = ? WHERE id = ?", [
      str(b.salt, "salt", B64, 64),
      iterationsOf(b.iterations),
      await verifierFor(ctx.env.PEPPER, vsalt, str(b.auth, "auth", B64, 64)),
      vsalt,
      str(b.wrappedKey, "wrappedKey", SEALED, 256),
      u.id,
    ]);
    await ctx.exec("DELETE FROM sessions WHERE user_id = ?", [u.id]);
    return { status: 200, body: { token: await newSession(ctx, u.id), username } };
  },

  "DELETE /account": async (ctx) => {
    const s = await signedIn(ctx);
    const u = await userByName(ctx, s.username);
    await checkAuth(ctx, u, str(ctx.body.auth, "auth", B64, 64), s.username);
    await ctx.exec("DELETE FROM items WHERE user_id = ?", [u.id]);
    await ctx.exec("DELETE FROM sessions WHERE user_id = ?", [u.id]);
    await ctx.exec("DELETE FROM users WHERE id = ?", [u.id]);
    return { status: 200, body: { ok: true } };
  },
};

async function recoveryCheck(ctx, username) {
  const rcAuth = str(ctx.body.rcAuth, "rcAuth", B64, 64);
  const keys = attemptKeys(ctx, username, "recover");
  await limited(ctx, keys);
  const u = await userByName(ctx, username);
  const ok = u && sameText(await verifierFor(ctx.env.PEPPER, u.rc_vsalt, rcAuth), u.rc_verifier);
  if (!ok) {
    await failed(ctx, keys);
    throw new HttpError(401, "Wrong username or recovery code.");
  }
  return u;
}
