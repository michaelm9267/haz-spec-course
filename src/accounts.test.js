// Accounts end to end: the browser code (encryption, sign-in, sync) against the real account
// service handler (accounts-worker/) on an in-memory SQLite database.
import fs from "fs";
import path from "path";
import { SCHEMA, handle } from "../accounts-worker/src/handler";
import { changePassword, createAccount, deleteAccount, recoverAccount, signIn } from "./utils/account";
import { dataKeyFromRaw, decryptItem, encryptItem, isRecoveryCode, newDataKey, newRecoveryCode, normalizeRecoveryCode } from "./utils/accountCrypto";
import { emptySyncState, hashText, hasLocalChanges, syncOnce } from "./utils/accountSync";
import { keepDraftCopy, listSaved } from "./utils/savedDeclarations";

const ROOT = path.join(__dirname, "..");
const ENV = { PEPPER: "test-pepper-0123456789abcdef" };
const FAST = 100000; // the server's minimum; real accounts use 600,000
let SQL;
let db;
let clock = 1_800_000_000_000;

beforeAll(async () => {
  SQL = await require("sql.js")({ wasmBinary: fs.readFileSync(path.join(ROOT, "node_modules/sql.js/dist/sql-wasm.wasm")) });
});
beforeEach(() => {
  db = new SQL.Database();
  SCHEMA.forEach((s) => db.run(s));
});

const exec = async (sql, args = []) => {
  const st = db.prepare(sql);
  st.bind(args);
  const rows = [];
  while (st.step()) rows.push(st.getAsObject());
  st.free();
  return rows;
};

/** fetch() for the account service, answered by the handler. */
const fetchImpl = async (url, init = {}) => {
  const out = await handle(
    { method: init.method || "GET", url, authorization: init.headers?.Authorization, ip: "203.0.113.9", body: init.body ? JSON.parse(init.body) : null },
    exec,
    ENV,
    clock
  );
  return { ok: out.status < 400, status: out.status, json: async () => out.body };
};
const opts = { base: "https://accounts.example", fetchImpl, iterations: FAST };
const api = (s) => ({
  getItems: (since) => fetchImpl(`${opts.base}/items?since=${since}`, { headers: { Authorization: `Bearer ${s.token}` } }).then((r) => r.json()),
  putItems: (items) =>
    fetchImpl(`${opts.base}/items`, { method: "PUT", headers: { Authorization: `Bearer ${s.token}` }, body: JSON.stringify({ items }) }).then((r) => r.json()),
});

/** A Storage stand-in: one per "device". */
class MemStorage {
  constructor(init = {}) {
    this.m = new Map(Object.entries(init));
  }
  get length() {
    return this.m.size;
  }
  key(i) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
}

const device = (session, storage) => {
  let state = emptySyncState();
  return {
    storage,
    sync: async () => {
      const res = await syncOnce({ storage, api: api(session), dataKey: await dataKeyFromRaw(session.dataKey), state, keepCopy: (k, v) => keepDraftCopy(k, v, storage, clock), now: clock });
      state = res.state;
      return res;
    },
    state: () => state,
  };
};

const draft = (consignee, lines = 1) => JSON.stringify({ consignee, lines: Array.from({ length: lines }, (_, i) => ({ id: i })) });

describe("encryption", () => {
  test("items round-trip, and are bound to their key", async () => {
    const { key } = await newDataKey();
    const sealed = await encryptItem(key, "hazref.homeShipper", { v: "65 LRS", t: 1 });
    expect(sealed).not.toContain("65 LRS");
    expect(await decryptItem(key, "hazref.homeShipper", sealed)).toEqual({ v: "65 LRS", t: 1 });
    await expect(decryptItem(key, "hazref.dodaac.recent", sealed)).rejects.toThrow();
  });

  test("recovery codes: 32 characters, typed forgivingly", () => {
    const code = newRecoveryCode();
    expect(code).toMatch(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
    expect(isRecoveryCode(code.toLowerCase().replace(/-/g, " "))).toBe(true);
    expect(normalizeRecoveryCode("oil-1")).toBe("0111");
    expect(isRecoveryCode("1234")).toBe(false);
  });
});

describe("account service", () => {
  test("sign up, sign in, wrong password, and the server never sees the password", async () => {
    const { session, recoveryCode } = await createAccount("Airman.Snuffy", "correct horse battery", opts);
    expect(session.username).toBe("airman.snuffy");
    expect(isRecoveryCode(recoveryCode)).toBe(true);
    const stored = JSON.stringify(await exec("SELECT * FROM users"));
    expect(stored).not.toContain("correct horse battery");
    expect(stored).not.toContain(session.dataKey);

    const again = await signIn("airman.snuffy", "correct horse battery", opts);
    expect(again.dataKey).toBe(session.dataKey);
    await expect(signIn("airman.snuffy", "wrong password!!", opts)).rejects.toThrow("Wrong username or password.");
    await expect(signIn("nobody.here", "whatever password", opts)).rejects.toThrow("Wrong username or password.");
    await expect(createAccount("airman.snuffy", "another password", opts)).rejects.toThrow("taken");
  });

  test("prelogin doesn't reveal whether a username exists", async () => {
    await createAccount("real.user", "correct horse battery", opts);
    const pre = async (u) => (await fetchImpl(`${opts.base}/prelogin`, { method: "POST", body: JSON.stringify({ username: u }) })).json();
    const fake1 = await pre("ghost.user");
    expect(await pre("ghost.user")).toEqual(fake1); // stable
    expect(Object.keys(fake1).sort()).toEqual(Object.keys(await pre("real.user")).sort());
  });

  test("too many wrong passwords are slowed down", async () => {
    await createAccount("target", "correct horse battery", opts);
    for (let i = 0; i < 10; i++) await expect(signIn("target", `wrong password ${i}`, opts)).rejects.toThrow("Wrong");
    await expect(signIn("target", "correct horse battery", opts)).rejects.toThrow("Too many attempts");
    clock += 16 * 60000;
    await expect(signIn("target", "correct horse battery", opts)).resolves.toBeTruthy();
  });

  test("change password, recover with the code, delete the account", async () => {
    const { session, recoveryCode } = await createAccount("tsgt.jones", "first password!", opts);
    const changed = await changePassword(session, "first password!", "second password!", opts);
    // the old session is signed out everywhere
    expect((await api(session).getItems(0)).error).toMatch(/session/);
    expect((await api(changed).getItems(0)).items).toEqual([]);
    await expect(signIn("tsgt.jones", "first password!", opts)).rejects.toThrow();

    await expect(recoverAccount("tsgt.jones", "0000-0000-0000-0000-0000-0000-0000-0000", "third password!", opts)).rejects.toThrow("recovery code");
    const recovered = await recoverAccount("tsgt.jones", recoveryCode.toLowerCase(), "third password!", opts);
    expect(recovered.dataKey).toBe(session.dataKey); // same data key: synced data still readable
    expect((await signIn("tsgt.jones", "third password!", opts)).dataKey).toBe(session.dataKey);

    await expect(deleteAccount(recovered, "wrong password!", opts)).rejects.toThrow();
    await deleteAccount(recovered, "third password!", opts);
    expect(await exec("SELECT * FROM users")).toEqual([]);
    await expect(signIn("tsgt.jones", "third password!", opts)).rejects.toThrow();
  });

  test("bad input and unknown routes", async () => {
    const res = await fetchImpl(`${opts.base}/signup`, { method: "POST", body: JSON.stringify({ username: "x" }) });
    expect(res.status).toBe(400);
    expect((await fetchImpl(`${opts.base}/nope`)).status).toBe(404);
    expect((await fetchImpl(`${opts.base}/login`)).status).toBe(405);
    expect((await fetchImpl(`${opts.base}/me`)).status).toBe(401);
  });
});

describe("sync between two devices", () => {
  test("changes, deletions and saved declarations follow the account; only ciphertext is stored", async () => {
    const { session } = await createAccount("sync.user", "correct horse battery", opts);
    const phone = device(session, new MemStorage({ "hazref.homeShipper": '{"shipper":"65 LRS"}', "hazref.settings": '{"textSize":"large"}' }));
    await phone.sync();
    const laptop = device(await signIn("sync.user", "correct horse battery", opts), new MemStorage());
    const res = await laptop.sync();
    expect(res.changed).toEqual(["hazref.homeShipper"]);
    expect(laptop.storage.getItem("hazref.homeShipper")).toBe('{"shipper":"65 LRS"}');
    expect(laptop.storage.getItem("hazref.settings")).toBeNull(); // display settings stay per device
    expect(JSON.stringify(await exec("SELECT data FROM items"))).not.toContain("65 LRS");

    laptop.storage.setItem("hazref.saved.decl.abc", JSON.stringify({ id: "abc", name: "TCN 123", reg: "afman", savedAt: 1, decl: { lines: [] } }));
    expect(hasLocalChanges(laptop.storage, laptop.state())).toBe(true);
    await laptop.sync();
    expect(hasLocalChanges(laptop.storage, laptop.state())).toBe(false);
    await phone.sync();
    expect(listSaved(phone.storage).map((d) => d.name)).toEqual(["TCN 123"]);

    phone.storage.removeItem("hazref.saved.decl.abc");
    await phone.sync();
    await laptop.sync();
    expect(laptop.storage.getItem("hazref.saved.decl.abc")).toBeNull();
  });

  test("the same draft edited on both devices: newer wins, the other is kept in My declarations", async () => {
    const { session } = await createAccount("conflict.user", "correct horse battery", opts);
    const a = device(session, new MemStorage({ "hazref.declaration.afman": draft("OLD") }));
    await a.sync();
    const b = device(await signIn("conflict.user", "correct horse battery", opts), new MemStorage());
    await b.sync();

    a.storage.setItem("hazref.declaration.afman", draft("FROM A", 2));
    clock += 1000;
    await a.sync(); // A's edit uploads first...
    clock += 1000;
    b.storage.setItem("hazref.declaration.afman", draft("FROM B", 3));
    clock += 1000;
    await b.sync(); // ...B's later edit wins
    await a.sync();
    expect(JSON.parse(a.storage.getItem("hazref.declaration.afman")).consignee).toBe("FROM B");
    expect(JSON.parse(b.storage.getItem("hazref.declaration.afman")).consignee).toBe("FROM B");
  });

  test("signing in on a device with its own draft keeps that draft as a saved declaration", async () => {
    const { session } = await createAccount("merge.user", "correct horse battery", opts);
    const a = device(session, new MemStorage({ "hazref.declaration.cfr": draft("ACCOUNT COPY") }));
    await a.sync();
    const b = device(await signIn("merge.user", "correct horse battery", opts), new MemStorage({ "hazref.declaration.cfr": draft("THIS DEVICE", 2) }));
    const res = await b.sync();
    expect(res.kept).toEqual(["hazref.declaration.cfr"]);
    expect(JSON.parse(b.storage.getItem("hazref.declaration.cfr")).consignee).toBe("ACCOUNT COPY");
    const kept = listSaved(b.storage);
    expect(kept).toHaveLength(1);
    expect(kept[0].decl.consignee).toBe("THIS DEVICE");
    expect(kept[0].name).toMatch(/^Draft kept from this device/);
    // and the kept copy syncs back to the first device
    await b.sync();
    await a.sync();
    expect(listSaved(a.storage)).toHaveLength(1);
  });

  test("a stale upload is refused instead of overwriting", async () => {
    const { session } = await createAccount("race.user", "correct horse battery", opts);
    const dk = await dataKeyFromRaw(session.dataKey);
    const put = async (base, v) => (await api(session).putItems([{ key: "hazref.homeShipper", base, data: await encryptItem(dk, "hazref.homeShipper", { v, t: 1 }) }])).results[0];
    const first = await put(0, "one");
    expect(first.ok).toBe(true);
    const stale = await put(0, "two");
    expect(stale.conflict).toBe(true);
    expect(stale.current.seq).toBe(first.seq);
    expect((await put(first.seq, "three")).ok).toBe(true);
  });

  test("hashText tells values apart", () => {
    expect(hashText(null)).not.toBe(hashText(""));
    expect(hashText("a")).not.toBe(hashText("b"));
    expect(hashText("same")).toBe(hashText("same"));
  });
});
