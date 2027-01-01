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
//
// Sharing (signed in). Shared declarations are the one thing stored readable, because their owner
// chose to show them to other HazRef users; they're listed only while the owner's profile is public.
//   POST   /profile          { public }                           → { public }
//   GET    /shared?q=&reg=&offset=                                → { results: [...], more }
//   GET    /shared/one?id=                                        → { ...entry, decl }
//   GET    /shared/mine                                           → { shared: [{ id, sourceId, updatedAt }] }
//   PUT    /shared           { sourceId, name, reg, decl, materials } → { id }
//   DELETE /shared           { sourceId }                         → { ok }
//
// Help (signed in or not): questions are saved for the admin and emailed with Resend when
// RESEND_API_KEY and HELP_EMAIL_TO are set (the address is a secret and never sent to browsers).
//   POST   /help             { message, contact?, page? }         → 201 { id }
//   GET    /help             (signed in)                          → { messages }
//
// Forum: anyone can read and search; asking and answering need an account (and can be anonymous).
// Answers by an admin are marked as such.
//   GET    /forum?q=&filter=all|answered|admin|open&offset=          → { posts, more }
//   GET    /forum/post?id=                                         → { post, answers }
//   POST   /forum            { title, body, anonymous }            → 201 { id }
//   POST   /forum/answer     { postId, body, anonymous }           → 201 { id }
//   DELETE /forum { id } · DELETE /forum/answer { id }  (the author or an admin)
//
// Admin (signed in as a username listed in ADMIN_USERNAMES):
//   GET    /admin/overview | /admin/accounts?q= | /admin/help?status=
//   POST   /admin/help       { id, reply?, status? }              → { ok }
//   DELETE /admin/help       { id }  ·  DELETE /admin/shared { id } → { ok }
//   POST   /admin/help/publish { id, title, question, answer }   → { postId }  (to the forum, anonymous)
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
  // public = 1: this account's shared declarations are listed for other users
  `CREATE TABLE IF NOT EXISTS profiles (
    user_id INTEGER PRIMARY KEY,
    public INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS shared (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    source_id TEXT NOT NULL,
    name TEXT NOT NULL,
    reg TEXT NOT NULL,
    data TEXT NOT NULL,
    materials TEXT NOT NULL,
    lines INTEGER NOT NULL,
    search TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (user_id, source_id)
  )`,
  `CREATE INDEX IF NOT EXISTS shared_updated ON shared (updated_at)`,
  `CREATE TABLE IF NOT EXISTS help (
    id INTEGER PRIMARY KEY,
    user_id INTEGER,
    username TEXT,
    contact TEXT,
    message TEXT NOT NULL,
    page TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    reply TEXT,
    replied_at INTEGER,
    emailed INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS help_user ON help (user_id)`,
  `CREATE TABLE IF NOT EXISTS forum_posts (
    id INTEGER PRIMARY KEY,
    user_id INTEGER,
    username TEXT,
    anonymous INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    search TEXT NOT NULL,
    answers INTEGER NOT NULL DEFAULT 0,
    admin_answered INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    active_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS forum_active ON forum_posts (active_at)`,
  `CREATE TABLE IF NOT EXISTS forum_answers (
    id INTEGER PRIMARY KEY,
    post_id INTEGER NOT NULL,
    user_id INTEGER,
    username TEXT,
    anonymous INTEGER NOT NULL DEFAULT 0,
    is_admin INTEGER NOT NULL DEFAULT 0,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS forum_answers_post ON forum_answers (post_id)`,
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
  shared: 200, // shared declarations per account
  sharedBytes: 200 * 1024, // one shared declaration
  pageSize: 30,
  helpPerHour: 5, // per address
  postsPerHour: 10, // forum questions per account
  answersPerHour: 30,
};

export const REG_NAMES = { afman: "AFMAN 24-604", cfr: "49 CFR", iata: "IATA DGR" };
// left out of a shared copy: the person who signs it
const PERSONAL_FIELDS = ["signatory", "signatoryTitle"];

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
async function failed(ctx, keys, minutes = LIMITS.windowMinutes) {
  const reset = ctx.now + minutes * 60000;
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

/** The signed-in user if there's a valid token, else null (for routes that work either way). */
async function maybeSignedIn(ctx) {
  if (!ctx.req.authorization) return null;
  try {
    return await signedIn(ctx);
  } catch {
    return null;
  }
}

const adminNames = (env) =>
  String(env.ADMIN_USERNAMES || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
const isAdmin = (env, username) => adminNames(env).includes(username);

async function admin(ctx) {
  const s = await signedIn(ctx);
  if (!isAdmin(ctx.env, s.username)) throw new HttpError(403, "That's only for the HazRef admin.");
  return s;
}

const isPublic = async (ctx, userId) => Boolean((await one(ctx.exec, "SELECT public FROM profiles WHERE user_id = ?", [userId]))?.public);

/** Text to show or store: trimmed, control characters removed (newlines kept when `lines`). */
const cleanText = (v, name, max, { lines = false, optional = false } = {}) => {
  if (v === undefined || v === null || v === "") {
    if (optional) return "";
    throw bad(`invalid ${name}`);
  }
  if (typeof v !== "string") throw bad(`invalid ${name}`);
  // eslint-disable-next-line no-control-regex
  const t = v.replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, "").trim();
  if ((!t && !optional) || t.length > max) throw bad(`invalid ${name}`);
  return t;
};

/** LIKE conditions for each search word, all required. */
function searchTerms(q, column = "s.search") {
  const words = String(q || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .map((w) => w.slice(0, 40));
  return {
    sql: words.map(() => ` AND ${column} LIKE ? ESCAPE '\\'`).join(""),
    args: words.map((w) => `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`),
  };
}

const sharedRow = (r) => ({
  id: r.id,
  username: r.username,
  name: r.name,
  reg: r.reg,
  materials: JSON.parse(r.materials),
  lines: r.lines,
  updatedAt: r.updated_at,
});

const forumAuthor = (r) => (r.anonymous ? "" : r.username || "");
const forumPost = (r) => ({
  id: r.id,
  title: r.title,
  body: r.body,
  author: forumAuthor(r),
  anonymous: Boolean(r.anonymous),
  answers: r.answers,
  adminAnswered: Boolean(r.admin_answered),
  createdAt: r.created_at,
  activeAt: r.active_at,
});

/** Recounts a post's answers (after one is added or deleted). */
async function recount(ctx, postId) {
  await ctx.exec(
    `UPDATE forum_posts SET
       answers = (SELECT COUNT(*) FROM forum_answers WHERE post_id = ?),
       admin_answered = EXISTS (SELECT 1 FROM forum_answers WHERE post_id = ? AND is_admin = 1)
     WHERE id = ?`,
    [postId, postId, postId]
  );
}

async function addPost(ctx, user, { title, body, anonymous }) {
  const rows = await ctx.exec(
    "INSERT INTO forum_posts (user_id, username, anonymous, title, body, search, created_at, active_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
    [user ? user.id : null, user ? user.username : null, anonymous ? 1 : 0, title, body, `${title} ${body}`.toLowerCase(), ctx.now, ctx.now]
  );
  return rows[0].id;
}

async function addAnswer(ctx, user, postId, body, anonymous) {
  const admin = isAdmin(ctx.env, user.username);
  const rows = await ctx.exec(
    "INSERT INTO forum_answers (post_id, user_id, username, anonymous, is_admin, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
    [postId, user.id, user.username, anonymous && !admin ? 1 : 0, admin ? 1 : 0, body, ctx.now]
  );
  await ctx.exec("UPDATE forum_posts SET active_at = ?, search = search || ? WHERE id = ?", [ctx.now, ` ${body.toLowerCase()}`.slice(0, 4000), postId]);
  await recount(ctx, postId);
  return rows[0].id;
}

const forumText = (b) => ({
  title: cleanText(b.title, "title", 150),
  body: cleanText(b.body, "body", 6000, { lines: true }),
});

/** Emails a help question to the admin with Resend; false if it isn't set up or failed. */
async function emailHelp(ctx, msg) {
  const { RESEND_API_KEY, HELP_EMAIL_TO } = ctx.env;
  if (!RESEND_API_KEY || !HELP_EMAIL_TO) return false;
  const from = ctx.env.HELP_EMAIL_FROM || "HazRef Help <onboarding@resend.dev>";
  const who = msg.username ? `HazRef user ${msg.username}` : "Someone not signed in";
  const text = [
    `${who} asked:`,
    "",
    msg.message,
    "",
    "---",
    `Reply to: ${msg.contact || (msg.username ? "(no contact given; reply in the HazRef Admin page and they'll see it when signed in)" : "(no contact given)")}`,
    msg.page ? `Page: ${msg.page}` : "",
    `Question #${msg.id}. Read and answer it on the Admin page in HazRef.`,
  ].join("\n");
  const replyTo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(msg.contact || "") ? { reply_to: msg.contact } : {};
  try {
    const res = await (ctx.env.fetch || globalThis.fetch)("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: HELP_EMAIL_TO.split(",").map((s) => s.trim()).filter(Boolean),
        subject: `HazRef question: ${msg.message.replace(/\s+/g, " ").slice(0, 70)}`,
        text,
        ...replyTo,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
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
    const shared = await one(ctx.exec, "SELECT COUNT(*) AS n FROM shared WHERE user_id = ?", [s.id]);
    return {
      status: 200,
      body: {
        username: s.username,
        createdAt: s.created_at,
        items: t.n,
        bytes: t.bytes,
        public: await isPublic(ctx, s.id),
        shared: shared.n,
        admin: isAdmin(ctx.env, s.username),
      },
    };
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
    await ctx.exec("DELETE FROM shared WHERE user_id = ?", [u.id]);
    await ctx.exec("DELETE FROM profiles WHERE user_id = ?", [u.id]);
    await ctx.exec("UPDATE help SET user_id = NULL WHERE user_id = ?", [u.id]);
    // forum posts stay, so answers others rely on aren't lost; they're no longer linked to the account
    await ctx.exec("UPDATE forum_posts SET user_id = NULL, anonymous = 1 WHERE user_id = ?", [u.id]);
    await ctx.exec("UPDATE forum_answers SET user_id = NULL, anonymous = 1 WHERE user_id = ? AND is_admin = 0", [u.id]);
    await ctx.exec("UPDATE forum_answers SET user_id = NULL WHERE user_id = ?", [u.id]);
    await ctx.exec("DELETE FROM sessions WHERE user_id = ?", [u.id]);
    await ctx.exec("DELETE FROM users WHERE id = ?", [u.id]);
    return { status: 200, body: { ok: true } };
  },

  // ---------- sharing ----------

  "POST /profile": async (ctx) => {
    const s = await signedIn(ctx);
    if (typeof ctx.body.public !== "boolean") throw bad("invalid public");
    await ctx.exec(
      "INSERT INTO profiles (user_id, public, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET public = excluded.public, updated_at = excluded.updated_at",
      [s.id, ctx.body.public ? 1 : 0, ctx.now]
    );
    return { status: 200, body: { public: ctx.body.public } };
  },

  "GET /shared": async (ctx) => {
    await signedIn(ctx);
    const p = new URL(ctx.req.url).searchParams;
    const offset = Number(p.get("offset") || 0);
    if (!Number.isInteger(offset) || offset < 0 || offset > 10000) throw bad("invalid offset");
    const reg = p.get("reg") || "";
    if (reg && !REG_NAMES[reg]) throw bad("invalid reg");
    const terms = searchTerms(p.get("q"));
    const rows = await ctx.exec(
      `SELECT s.id, u.username, s.name, s.reg, s.materials, s.lines, s.updated_at
       FROM shared s JOIN users u ON u.id = s.user_id JOIN profiles p ON p.user_id = s.user_id AND p.public = 1
       WHERE 1 = 1${reg ? " AND s.reg = ?" : ""}${terms.sql}
       ORDER BY s.updated_at DESC LIMIT ? OFFSET ?`,
      [...(reg ? [reg] : []), ...terms.args, LIMITS.pageSize + 1, offset]
    );
    return { status: 200, body: { results: rows.slice(0, LIMITS.pageSize).map(sharedRow), more: rows.length > LIMITS.pageSize } };
  },

  "GET /shared/one": async (ctx) => {
    const s = await signedIn(ctx);
    const id = str(new URL(ctx.req.url).searchParams.get("id"), "id", /^[A-Za-z0-9_-]{8,40}$/, 40);
    const r = await one(
      ctx.exec,
      "SELECT s.*, u.username, COALESCE(p.public, 0) AS public FROM shared s JOIN users u ON u.id = s.user_id LEFT JOIN profiles p ON p.user_id = s.user_id WHERE s.id = ?",
      [id]
    );
    if (!r || (!r.public && r.user_id !== s.id && !isAdmin(ctx.env, s.username))) throw new HttpError(404, "That shared declaration isn't available any more.");
    return { status: 200, body: { ...sharedRow(r), decl: JSON.parse(r.data) } };
  },

  "GET /shared/mine": async (ctx) => {
    const s = await signedIn(ctx);
    const rows = await ctx.exec("SELECT id, source_id, updated_at FROM shared WHERE user_id = ? ORDER BY updated_at DESC", [s.id]);
    return { status: 200, body: { shared: rows.map((r) => ({ id: r.id, sourceId: r.source_id, updatedAt: r.updated_at })) } };
  },

  "PUT /shared": async (ctx) => {
    const s = await signedIn(ctx);
    const b = ctx.body;
    if (!(await isPublic(ctx, s.id))) throw new HttpError(409, "Your account is private. Make it public to share declarations.", { code: "private" });
    const sourceId = str(b.sourceId, "sourceId", /^[A-Za-z0-9_-]{1,40}$/, 40);
    const name = cleanText(b.name, "name", 120);
    const reg = str(b.reg, "reg", /^(afman|cfr|iata)$/, 8);
    if (!b.decl || typeof b.decl !== "object" || !Array.isArray(b.decl.lines)) throw bad("invalid decl");
    const decl = { ...b.decl };
    PERSONAL_FIELDS.forEach((k) => delete decl[k]);
    const data = JSON.stringify(decl);
    if (data.length > LIMITS.sharedBytes) throw new HttpError(413, "That declaration is too large to share.");
    if (!Array.isArray(b.materials) || b.materials.length > 100) throw bad("invalid materials");
    const materials = b.materials.map((m) => cleanText(m, "materials", 200));
    const search = [name, s.username, reg, REG_NAMES[reg], ...materials, decl.consignee, decl.shipper, decl.destination, decl.departure, decl.tcn, decl.reference]
      .filter((v) => typeof v === "string")
      .join(" ")
      .toLowerCase()
      .slice(0, 20000);
    const existing = await one(ctx.exec, "SELECT id FROM shared WHERE user_id = ? AND source_id = ?", [s.id, sourceId]);
    if (existing) {
      await ctx.exec("UPDATE shared SET name = ?, reg = ?, data = ?, materials = ?, lines = ?, search = ?, updated_at = ? WHERE id = ?", [
        name,
        reg,
        data,
        JSON.stringify(materials),
        decl.lines.length,
        search,
        ctx.now,
        existing.id,
      ]);
      return { status: 200, body: { id: existing.id } };
    }
    const count = await one(ctx.exec, "SELECT COUNT(*) AS n FROM shared WHERE user_id = ?", [s.id]);
    if (count.n >= LIMITS.shared) throw new HttpError(409, `You can share up to ${LIMITS.shared} declarations. Stop sharing some first.`);
    const id = randomB64(12).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    await ctx.exec(
      "INSERT INTO shared (id, user_id, source_id, name, reg, data, materials, lines, search, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, s.id, sourceId, name, reg, data, JSON.stringify(materials), decl.lines.length, search, ctx.now, ctx.now]
    );
    return { status: 201, body: { id } };
  },

  "DELETE /shared": async (ctx) => {
    const s = await signedIn(ctx);
    const sourceId = str(ctx.body.sourceId, "sourceId", /^[A-Za-z0-9_-]{1,40}$/, 40);
    await ctx.exec("DELETE FROM shared WHERE user_id = ? AND source_id = ?", [s.id, sourceId]);
    return { status: 200, body: { ok: true } };
  },

  // ---------- help ----------

  "POST /help": async (ctx) => {
    const s = await maybeSignedIn(ctx);
    const message = cleanText(ctx.body.message, "message", 4000, { lines: true });
    const contact = cleanText(ctx.body.contact, "contact", 200, { optional: true });
    const page = cleanText(ctx.body.page, "page", 300, { optional: true });
    const keys = [[`help:ip:${ctx.req.ip || "?"}`, LIMITS.helpPerHour], ...(s ? [[`help:u:${s.id}`, LIMITS.helpPerHour]] : [])];
    await limited(ctx, keys).catch((e) => {
      throw e.status === 429 ? new HttpError(429, "You've sent several questions in the last hour. Try again later.") : e;
    });
    await failed(ctx, keys, 60);
    const rows = await ctx.exec("INSERT INTO help (user_id, username, contact, message, page, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id", [
      s ? s.id : null,
      s ? s.username : null,
      contact || null,
      message,
      page || null,
      ctx.now,
    ]);
    const id = rows[0].id;
    if (await emailHelp(ctx, { id, username: s?.username, contact, message, page })) await ctx.exec("UPDATE help SET emailed = 1 WHERE id = ?", [id]);
    return { status: 201, body: { id } };
  },

  "GET /help": async (ctx) => {
    const s = await signedIn(ctx);
    const rows = await ctx.exec("SELECT id, message, status, reply, replied_at, created_at FROM help WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", [s.id]);
    return {
      status: 200,
      body: { messages: rows.map((r) => ({ id: r.id, message: r.message, status: r.status, reply: r.reply || "", repliedAt: r.replied_at, createdAt: r.created_at })) },
    };
  },

  // ---------- forum ----------

  "GET /forum": async (ctx) => {
    const p = new URL(ctx.req.url).searchParams;
    const offset = Number(p.get("offset") || 0);
    if (!Number.isInteger(offset) || offset < 0 || offset > 10000) throw bad("invalid offset");
    const filter = p.get("filter") || "all";
    const where = { all: "", answered: " AND answers > 0", admin: " AND admin_answered = 1", open: " AND answers = 0" }[filter];
    if (where === undefined) throw bad("invalid filter");
    const terms = searchTerms(p.get("q"), "search");
    const rows = await ctx.exec(`SELECT * FROM forum_posts WHERE 1 = 1${where}${terms.sql} ORDER BY active_at DESC LIMIT ? OFFSET ?`, [
      ...terms.args,
      LIMITS.pageSize + 1,
      offset,
    ]);
    return { status: 200, body: { posts: rows.slice(0, LIMITS.pageSize).map(forumPost), more: rows.length > LIMITS.pageSize } };
  },

  "GET /forum/post": async (ctx) => {
    const id = Number(new URL(ctx.req.url).searchParams.get("id"));
    if (!Number.isInteger(id) || id < 1) throw bad("invalid id");
    const post = await one(ctx.exec, "SELECT * FROM forum_posts WHERE id = ?", [id]);
    if (!post) throw new HttpError(404, "That question was deleted.");
    const me = await maybeSignedIn(ctx);
    const admin = me && isAdmin(ctx.env, me.username);
    const answers = await ctx.exec("SELECT * FROM forum_answers WHERE post_id = ? ORDER BY is_admin DESC, created_at", [id]);
    return {
      status: 200,
      body: {
        post: { ...forumPost(post), mine: Boolean(me && post.user_id === me.id), canDelete: Boolean(me && (post.user_id === me.id || admin)) },
        answers: answers.map((a) => ({
          id: a.id,
          body: a.body,
          author: forumAuthor(a),
          anonymous: Boolean(a.anonymous),
          admin: Boolean(a.is_admin),
          createdAt: a.created_at,
          canDelete: Boolean(me && (a.user_id === me.id || admin)),
        })),
      },
    };
  },

  "POST /forum": async (ctx) => {
    const s = await signedIn(ctx);
    const text = forumText(ctx.body);
    const keys = [[`forum:post:${s.id}`, LIMITS.postsPerHour]];
    await limited(ctx, keys).catch((e) => {
      throw e.status === 429 ? new HttpError(429, "You've asked several questions in the last hour. Try again later.") : e;
    });
    await failed(ctx, keys, 60);
    return { status: 201, body: { id: await addPost(ctx, s, { ...text, anonymous: Boolean(ctx.body.anonymous) }) } };
  },

  "POST /forum/answer": async (ctx) => {
    const s = await signedIn(ctx);
    const postId = ctx.body.postId;
    if (!Number.isInteger(postId)) throw bad("invalid postId");
    const body = cleanText(ctx.body.body, "body", 6000, { lines: true });
    if (!(await one(ctx.exec, "SELECT id FROM forum_posts WHERE id = ?", [postId]))) throw new HttpError(404, "That question was deleted.");
    const keys = [[`forum:answer:${s.id}`, LIMITS.answersPerHour]];
    await limited(ctx, keys).catch((e) => {
      throw e.status === 429 ? new HttpError(429, "You've answered a lot in the last hour. Try again later.") : e;
    });
    await failed(ctx, keys, 60);
    return { status: 201, body: { id: await addAnswer(ctx, s, postId, body, Boolean(ctx.body.anonymous)) } };
  },

  "DELETE /forum": async (ctx) => {
    const s = await signedIn(ctx);
    const post = await one(ctx.exec, "SELECT id, user_id FROM forum_posts WHERE id = ?", [ctx.body.id ?? null]);
    if (!post) return { status: 200, body: { ok: true } };
    if (post.user_id !== s.id && !isAdmin(ctx.env, s.username)) throw new HttpError(403, "You can only delete your own questions.");
    await ctx.exec("DELETE FROM forum_answers WHERE post_id = ?", [post.id]);
    await ctx.exec("DELETE FROM forum_posts WHERE id = ?", [post.id]);
    return { status: 200, body: { ok: true } };
  },

  "DELETE /forum/answer": async (ctx) => {
    const s = await signedIn(ctx);
    const a = await one(ctx.exec, "SELECT id, post_id, user_id FROM forum_answers WHERE id = ?", [ctx.body.id ?? null]);
    if (!a) return { status: 200, body: { ok: true } };
    if (a.user_id !== s.id && !isAdmin(ctx.env, s.username)) throw new HttpError(403, "You can only delete your own answers.");
    await ctx.exec("DELETE FROM forum_answers WHERE id = ?", [a.id]);
    await recount(ctx, a.post_id);
    return { status: 200, body: { ok: true } };
  },

  // ---------- admin ----------

  "POST /admin/help/publish": async (ctx) => {
    const s = await admin(ctx);
    const b = ctx.body;
    if (!Number.isInteger(b.id)) throw bad("invalid id");
    const title = cleanText(b.title, "title", 150);
    const question = cleanText(b.question, "question", 6000, { lines: true });
    const answer = cleanText(b.answer, "answer", 6000, { lines: true });
    // posted anonymously: the asker chose to ask privately
    const postId = await addPost(ctx, null, { title, body: question, anonymous: true });
    await addAnswer(ctx, s, postId, answer, false);
    await ctx.exec("UPDATE help SET status = 'closed', reply = COALESCE(reply, ?), replied_at = COALESCE(replied_at, ?) WHERE id = ?", [answer, ctx.now, b.id]);
    return { status: 200, body: { postId } };
  },

  "GET /admin/overview": async (ctx) => {
    await admin(ctx);
    const n = async (sql, args = []) => (await one(ctx.exec, sql, args)).n;
    const week = ctx.now - 7 * 86400000;
    return {
      status: 200,
      body: {
        accounts: await n("SELECT COUNT(*) AS n FROM users"),
        newThisWeek: await n("SELECT COUNT(*) AS n FROM users WHERE created_at > ?", [week]),
        activeThisWeek: await n("SELECT COUNT(DISTINCT user_id) AS n FROM items WHERE updated_at > ?", [week]),
        publicAccounts: await n("SELECT COUNT(*) AS n FROM profiles WHERE public = 1"),
        shared: await n("SELECT COUNT(*) AS n FROM shared s JOIN profiles p ON p.user_id = s.user_id AND p.public = 1"),
        openQuestions: await n("SELECT COUNT(*) AS n FROM help WHERE status = 'open'"),
        forumPosts: await n("SELECT COUNT(*) AS n FROM forum_posts"),
        forumUnanswered: await n("SELECT COUNT(*) AS n FROM forum_posts WHERE answers = 0"),
        storedBytes: await n("SELECT COALESCE(SUM(bytes), 0) AS n FROM items WHERE data IS NOT NULL"),
        emailOn: Boolean(ctx.env.RESEND_API_KEY && ctx.env.HELP_EMAIL_TO),
      },
    };
  },

  "GET /admin/accounts": async (ctx) => {
    await admin(ctx);
    const q = String(new URL(ctx.req.url).searchParams.get("q") || "").trim().toLowerCase().slice(0, 32);
    const rows = await ctx.exec(
      `SELECT u.username, u.created_at, COALESCE(p.public, 0) AS public,
         (SELECT COUNT(*) FROM items i WHERE i.user_id = u.id AND i.data IS NOT NULL) AS items,
         (SELECT COALESCE(SUM(bytes), 0) FROM items i WHERE i.user_id = u.id AND i.data IS NOT NULL) AS bytes,
         (SELECT MAX(updated_at) FROM items i WHERE i.user_id = u.id) AS last_sync,
         (SELECT COUNT(*) FROM shared s WHERE s.user_id = u.id) AS shared
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
       ${q ? "WHERE u.username LIKE ? ESCAPE '\\'" : ""}
       ORDER BY u.created_at DESC LIMIT 200`,
      q ? [`%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`] : []
    );
    return {
      status: 200,
      body: {
        accounts: rows.map((r) => ({
          username: r.username,
          createdAt: r.created_at,
          public: Boolean(r.public),
          items: r.items,
          bytes: r.bytes,
          lastSync: r.last_sync,
          shared: r.shared,
        })),
      },
    };
  },

  "GET /admin/help": async (ctx) => {
    await admin(ctx);
    const status = new URL(ctx.req.url).searchParams.get("status") || "open";
    if (!["open", "closed", "all"].includes(status)) throw bad("invalid status");
    const rows = await ctx.exec(
      `SELECT id, username, contact, message, page, status, reply, replied_at, emailed, created_at FROM help${status === "all" ? "" : " WHERE status = ?"} ORDER BY created_at DESC LIMIT 200`,
      status === "all" ? [] : [status]
    );
    return {
      status: 200,
      body: {
        messages: rows.map((r) => ({
          id: r.id,
          username: r.username || "",
          contact: r.contact || "",
          message: r.message,
          page: r.page || "",
          status: r.status,
          reply: r.reply || "",
          repliedAt: r.replied_at,
          emailed: Boolean(r.emailed),
          createdAt: r.created_at,
        })),
      },
    };
  },

  "POST /admin/help": async (ctx) => {
    await admin(ctx);
    const id = ctx.body.id;
    if (!Number.isInteger(id)) throw bad("invalid id");
    const row = await one(ctx.exec, "SELECT id FROM help WHERE id = ?", [id]);
    if (!row) throw new HttpError(404, "That question was deleted.");
    if (ctx.body.reply !== undefined) {
      const reply = cleanText(ctx.body.reply, "reply", 4000, { lines: true, optional: true });
      await ctx.exec("UPDATE help SET reply = ?, replied_at = ? WHERE id = ?", [reply || null, reply ? ctx.now : null, id]);
    }
    if (ctx.body.status !== undefined) {
      if (!["open", "closed"].includes(ctx.body.status)) throw bad("invalid status");
      await ctx.exec("UPDATE help SET status = ? WHERE id = ?", [ctx.body.status, id]);
    }
    return { status: 200, body: { ok: true } };
  },

  "DELETE /admin/help": async (ctx) => {
    await admin(ctx);
    if (!Number.isInteger(ctx.body.id)) throw bad("invalid id");
    await ctx.exec("DELETE FROM help WHERE id = ?", [ctx.body.id]);
    return { status: 200, body: { ok: true } };
  },

  "DELETE /admin/shared": async (ctx) => {
    await admin(ctx);
    const id = str(ctx.body.id, "id", /^[A-Za-z0-9_-]{8,40}$/, 40);
    await ctx.exec("DELETE FROM shared WHERE id = ?", [id]);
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
