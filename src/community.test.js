// Shared declarations, Help questions (with the Resend email) and the Admin routes of the account
// service (accounts-worker/src/handler.js), on an in-memory SQLite database.
import fs from "fs";
import path from "path";
import { SCHEMA, handle } from "../accounts-worker/src/handler";
import { createAccount, deleteAccount } from "./utils/account";
import { materialsOf, shareableDecl } from "./utils/sharedDeclarations";

const ADMIN_MAIL = "owner@example.test";
let SQL;
let db;
let sent;
let env;
const clock = 1_800_000_000_000;

beforeAll(async () => {
  SQL = await require("sql.js")({ wasmBinary: fs.readFileSync(path.join(__dirname, "..", "node_modules/sql.js/dist/sql-wasm.wasm")) });
});
beforeEach(() => {
  db = new SQL.Database();
  SCHEMA.forEach((s) => db.run(s));
  sent = [];
  env = {
    PEPPER: "test-pepper-0123456789abcdef",
    ADMIN_USERNAMES: "boss",
    RESEND_API_KEY: "re_test",
    HELP_EMAIL_TO: ADMIN_MAIL,
    fetch: async (url, init) => {
      sent.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return { ok: true };
    },
  };
});

const exec = async (sql, args = []) => {
  const st = db.prepare(sql);
  st.bind(args);
  const rows = [];
  while (st.step()) rows.push(st.getAsObject());
  st.free();
  return rows;
};

const BASE = "https://accounts.example";
const fetchImpl = async (url, init = {}) => {
  const out = await handle(
    { method: init.method || "GET", url, authorization: init.headers?.Authorization, ip: init.ip || "203.0.113.9", body: init.body ? JSON.parse(init.body) : null },
    exec,
    env,
    clock
  );
  return { ok: out.status < 400, status: out.status, json: async () => out.body };
};
const opts = { base: BASE, fetchImpl, iterations: 100000 };

/** A signed-in client: as(session)(method, path, body) → { status, body } */
const as = (session) => async (method, p, body, extra = {}) => {
  const res = await fetchImpl(`${BASE}${p}`, {
    method,
    headers: session ? { Authorization: `Bearer ${session.token}` } : {},
    body: body ? JSON.stringify(body) : undefined,
    ...extra,
  });
  return { status: res.status, body: await res.json() };
};

const decl = (consignee, extra = {}) => ({ consignee, shipper: "65 LRS\nLajes Field", signatory: "SSgt Snuffy", signatoryTitle: "Packer", lines: [{ id: 0 }], ...extra });
const share = (u, sourceId, name, more = {}) =>
  u("PUT", "/shared", { sourceId, name, reg: "afman", decl: decl("DOVER AFB"), materials: ["UN1203 Gasoline, 3, II"], ...more });

test("sharing: private until the account is public, searchable by others, without the signer", async () => {
  const alice = as((await createAccount("alice", "correct horse battery", opts)).session);
  const bob = as((await createAccount("bob", "correct horse battery", opts)).session);

  expect((await alice("GET", "/me")).body).toMatchObject({ public: false, shared: 0, admin: false });
  const refused = await share(alice, "d1", "Mission fuel");
  expect(refused.status).toBe(409);
  expect(refused.body.code).toBe("private");

  expect((await alice("POST", "/profile", { public: true })).body).toEqual({ public: true });
  const made = await share(alice, "d1", "Mission fuel");
  expect(made.status).toBe(201);
  // sharing it again updates the same entry
  expect((await share(alice, "d1", "Mission fuel v2")).body.id).toBe(made.body.id);
  expect((await alice("GET", "/shared/mine")).body.shared).toEqual([{ id: made.body.id, sourceId: "d1", updatedAt: clock }]);

  // bob finds it by material, station, name or username
  for (const q of ["un1203", "gasoline dover", "v2", "alice", "lajes"]) {
    const r = await bob("GET", `/shared?q=${encodeURIComponent(q)}`);
    expect(r.body.results.map((x) => x.name)).toEqual(["Mission fuel v2"]);
  }
  expect((await bob("GET", "/shared?q=diesel")).body.results).toEqual([]);
  expect((await bob("GET", "/shared?reg=cfr")).body.results).toEqual([]);
  expect((await bob("GET", "/shared?q=100%25")).body.results).toEqual([]); // % is matched literally

  const one = (await bob("GET", `/shared/one?id=${made.body.id}`)).body;
  expect(one).toMatchObject({ username: "alice", reg: "afman", materials: ["UN1203 Gasoline, 3, II"] });
  expect(one.decl.consignee).toBe("DOVER AFB");
  expect(one.decl.signatory).toBeUndefined(); // stripped by the server even if sent
  expect(one.decl.signatoryTitle).toBeUndefined();

  // signed out: nothing
  expect((await as(null)("GET", "/shared")).status).toBe(401);

  // alice goes private: hidden from bob, but still hers
  await alice("POST", "/profile", { public: false });
  expect((await bob("GET", "/shared")).body.results).toEqual([]);
  expect((await bob("GET", `/shared/one?id=${made.body.id}`)).status).toBe(404);
  expect((await alice("GET", `/shared/one?id=${made.body.id}`)).status).toBe(200);
  await alice("POST", "/profile", { public: true });
  expect((await bob("GET", "/shared")).body.results).toHaveLength(1);

  // stop sharing
  await alice("DELETE", "/shared", { sourceId: "d1" });
  expect((await bob("GET", "/shared")).body.results).toEqual([]);
});

test("shared declarations are validated", async () => {
  const u = as((await createAccount("carol", "correct horse battery", opts)).session);
  await u("POST", "/profile", { public: true });
  expect((await share(u, "../x", "Bad id")).status).toBe(400);
  expect((await share(u, "d2", "Bad reg", { reg: "imdg" })).status).toBe(400);
  expect((await share(u, "d2", "No lines", { decl: { consignee: "x" } })).status).toBe(400);
  expect((await share(u, "d2", "Huge", { decl: decl("x", { notes: "x".repeat(250 * 1024) }) })).status).toBe(413);
  expect((await share(u, "d2", "   ")).status).toBe(400);
  expect((await u("POST", "/profile", { public: "yes" })).status).toBe(400);
});

test("help questions are saved, emailed to the admin with Resend, and answered in the Admin inbox", async () => {
  const session = (await createAccount("dave", "correct horse battery", opts)).session;
  const dave = as(session);
  const anon = as(null);

  const q1 = await anon("POST", "/help", { message: "How do I print?", contact: "asker@example.test", page: "https://site/#/declaration" });
  expect(q1.status).toBe(201);
  expect(sent).toHaveLength(1);
  expect(sent[0].url).toBe("https://api.resend.com/emails");
  expect(sent[0].headers.Authorization).toBe("Bearer re_test");
  expect(sent[0].body).toMatchObject({ to: [ADMIN_MAIL], reply_to: "asker@example.test", from: "HazRef Help <onboarding@resend.dev>" });
  expect(sent[0].body.subject).toBe("HazRef question: How do I print?");
  expect(sent[0].body.text).toContain("Someone not signed in asked:");

  await dave("POST", "/help", { message: "Is UN3480 allowed on pax aircraft?", contact: "not an email" });
  expect(sent[1].body.reply_to).toBeUndefined();
  expect(sent[1].body.text).toContain("HazRef user dave asked:");
  expect((await anon("POST", "/help", { message: "   " })).status).toBe(400);

  // the admin address never comes back to anyone
  for (const r of [await dave("GET", "/help"), await dave("GET", "/me")]) expect(JSON.stringify(r.body)).not.toContain(ADMIN_MAIL);

  // only the admin can see the inbox
  expect((await dave("GET", "/admin/help")).status).toBe(403);
  const boss = as((await createAccount("boss", "correct horse battery", opts)).session);
  expect((await boss("GET", "/me")).body.admin).toBe(true);
  const inbox = (await boss("GET", "/admin/help")).body.messages;
  expect(inbox.map((m) => [m.username, m.contact, m.emailed])).toEqual([
    ["", "asker@example.test", true],
    ["dave", "not an email", true],
  ]);

  const daves = inbox.find((m) => m.username === "dave");
  await boss("POST", "/admin/help", { id: daves.id, reply: "Not as cargo in pax aircraft; see PI 965.", status: "closed" });
  expect((await dave("GET", "/help")).body.messages[0]).toMatchObject({ reply: "Not as cargo in pax aircraft; see PI 965.", status: "closed" });
  expect((await boss("GET", "/admin/help")).body.messages).toHaveLength(1);
  expect((await boss("GET", "/admin/help?status=all")).body.messages).toHaveLength(2);
  await boss("DELETE", "/admin/help", { id: daves.id });
  expect((await boss("GET", "/admin/help?status=all")).body.messages).toHaveLength(1);

  const overview = (await boss("GET", "/admin/overview")).body;
  expect(overview).toMatchObject({ accounts: 2, openQuestions: 1, emailOn: true });
  expect((await boss("GET", "/admin/accounts?q=dav")).body.accounts.map((a) => a.username)).toEqual(["dave"]);

  // deleting the account keeps its questions, without the link to it
  await deleteAccount(session, "correct horse battery", opts);
  expect(await exec("SELECT user_id FROM help")).toEqual([{ user_id: null }]);
});

test("help still works without email set up, and is rate limited", async () => {
  delete env.RESEND_API_KEY;
  const anon = as(null);
  for (let i = 0; i < 5; i++) expect((await anon("POST", "/help", { message: `Question ${i}` })).status).toBe(201);
  expect(sent).toEqual([]);
  expect((await anon("POST", "/help", { message: "One more" })).status).toBe(429);
  expect((await anon("POST", "/help", { message: "From elsewhere" }, { ip: "198.51.100.1" })).status).toBe(201);
  expect(await exec("SELECT COUNT(*) AS n FROM help WHERE emailed = 0")).toEqual([{ n: 6 }]);
});

test("a failing email doesn't lose the question", async () => {
  env.fetch = async () => {
    throw new Error("network down");
  };
  expect((await as(null)("POST", "/help", { message: "Still saved?" })).status).toBe(201);
  expect(await exec("SELECT message, emailed FROM help")).toEqual([{ message: "Still saved?", emailed: 0 }]);
});

test("the admin can remove someone's shared declaration", async () => {
  const erin = as((await createAccount("erin", "correct horse battery", opts)).session);
  await erin("POST", "/profile", { public: true });
  const { id } = (await share(erin, "x1", "Something wrong")).body;
  const boss = as((await createAccount("boss", "correct horse battery", opts)).session);
  expect((await erin("DELETE", "/admin/shared", { id })).status).toBe(403);
  expect((await boss("GET", "/shared")).body.results).toHaveLength(1);
  await boss("DELETE", "/admin/shared", { id });
  expect((await boss("GET", "/shared")).body.results).toEqual([]);
});

test("the shared copy: no signer, and a material summary", () => {
  const d = decl("DOVER");
  expect(shareableDecl(d)).not.toHaveProperty("signatory");
  expect(d.signatory).toBe("SSgt Snuffy"); // the original is untouched
  const items = [{ un: "UN1203", name: "Gasoline", hazardClass: "3", pg: "II" }];
  expect(materialsOf({ lines: [{ id: 0 }, { id: 0, psn: "Motor spirit" }, { id: 9 }] }, items)).toEqual(["UN1203 Gasoline, 3, II", "UN1203 Motor spirit, 3, II"]);
});

describe("forum", () => {
  test("anyone can read and search; signed-in users ask and answer; admin answers are marked", async () => {
    const pat = as((await createAccount("pat", "correct horse battery", opts)).session);
    const sam = as((await createAccount("sam", "correct horse battery", opts)).session);
    const boss = as((await createAccount("boss", "correct horse battery", opts)).session);
    const anon = as(null);

    expect((await anon("POST", "/forum", { title: "Hi", body: "Signed out" })).status).toBe(401);
    const { id } = (await pat("POST", "/forum", { title: "Dry ice in an overpack?", body: "How do I mark an overpack\nwith dry ice?", anonymous: true })).body;
    const named = (await sam("POST", "/forum", { title: "Paint by highway", body: "Limited quantity paint, any placards?" })).body.id;

    // reading needs no account; anonymous askers aren't named, even to the admin
    let list = (await anon("GET", "/forum")).body.posts;
    expect(list.map((p) => [p.title, p.author])).toEqual([
      ["Paint by highway", "sam"],
      ["Dry ice in an overpack?", ""],
    ]);
    expect(JSON.stringify((await boss("GET", `/forum/post?id=${id}`)).body)).not.toContain("pat");

    await sam("POST", "/forum/answer", { postId: id, body: "UN1845, net weight of dry ice on the overpack.", anonymous: true });
    await boss("POST", "/forum/answer", { postId: id, body: "Yes, and mark OVERPACK.", anonymous: true }); // admins can't be anonymous
    const thread = (await anon("GET", `/forum/post?id=${id}`)).body;
    expect(thread.answers.map((a) => [a.author, a.admin, a.canDelete])).toEqual([
      ["boss", true, false], // admin answers first
      ["", false, false],
    ]);
    expect(thread.post).toMatchObject({ answers: 2, adminAnswered: true, author: "", anonymous: true });

    // search covers titles, details and answers
    expect((await anon("GET", "/forum?q=un1845")).body.posts.map((p) => p.id)).toEqual([id]);
    expect((await anon("GET", "/forum?q=placards")).body.posts.map((p) => p.id)).toEqual([named]);
    expect((await anon("GET", "/forum?filter=admin")).body.posts.map((p) => p.id)).toEqual([id]);
    expect((await anon("GET", "/forum?filter=open")).body.posts.map((p) => p.id)).toEqual([named]);
    expect((await anon("GET", "/forum?filter=nope")).status).toBe(400);

    // only the author or an admin can delete
    expect((await sam("GET", `/forum/post?id=${id}`)).body.answers[1].canDelete).toBe(true);
    expect((await pat("DELETE", "/forum", { id: named })).status).toBe(403);
    const adminAnswer = thread.answers[0].id;
    expect((await sam("DELETE", "/forum/answer", { id: adminAnswer })).status).toBe(403);
    await boss("DELETE", "/forum/answer", { id: adminAnswer });
    expect((await anon("GET", `/forum/post?id=${id}`)).body.post).toMatchObject({ answers: 1, adminAnswered: false });
    await boss("DELETE", "/forum", { id: named });
    expect((await anon("GET", `/forum/post?id=${named}`)).status).toBe(404);
    expect(await exec("SELECT COUNT(*) AS n FROM forum_answers WHERE post_id = ?", [named])).toEqual([{ n: 0 }]);
  });

  test("the admin can post a private Help question and its answer to the forum, anonymously", async () => {
    const session = (await createAccount("quiet", "correct horse battery", opts)).session;
    await as(session)("POST", "/help", { message: "Is my unit allowed to ship X?", contact: "quiet@example.test" });
    const boss = as((await createAccount("boss", "correct horse battery", opts)).session);
    const [q] = (await boss("GET", "/admin/help")).body.messages;
    expect((await as(session)("POST", "/admin/help/publish", { id: q.id, title: "t", question: "q", answer: "a" })).status).toBe(403);
    const { postId } = (await boss("POST", "/admin/help/publish", { id: q.id, title: "Can a unit ship X?", question: "Is a unit allowed to ship X?", answer: "Yes, if..." })).body;
    const thread = (await as(null)("GET", `/forum/post?id=${postId}`)).body;
    expect(thread.post).toMatchObject({ title: "Can a unit ship X?", author: "", adminAnswered: true });
    expect(JSON.stringify(thread)).not.toMatch(/quiet/);
    // the asker also sees the answer in Help, and the question is closed
    expect((await as(session)("GET", "/help")).body.messages[0]).toMatchObject({ reply: "Yes, if...", status: "closed" });
  });

  test("forum posts outlive a deleted account, without its name", async () => {
    const session = (await createAccount("leaver", "correct horse battery", opts)).session;
    const { id } = (await as(session)("POST", "/forum", { title: "Question", body: "Body" })).body;
    await as(session)("POST", "/forum/answer", { postId: id, body: "Self answer" });
    await deleteAccount(session, "correct horse battery", opts);
    const thread = (await as(null)("GET", `/forum/post?id=${id}`)).body;
    expect([thread.post.author, thread.answers[0].author]).toEqual(["", ""]);
  });
});
