// The DoDAAC service (worker/) and the app's remote mode, run against the real database with sql.js.
import fs from "fs";
import path from "path";
import { answer, corsHeaders } from "../worker/src/handler";
import { queryFor, runSync, sqljsExec, toPositional } from "./utils/dodaacQueries";
import points from "./data-file/dodaac-zip-points.json";

const ROOT = path.join(__dirname, "..");
let db;
beforeAll(async () => {
  const SQL = await require("sql.js")({ wasmBinary: fs.readFileSync(path.join(ROOT, "node_modules/sql.js/dist/sql-wasm.wasm")) });
  db = new SQL.Database(new Uint8Array(fs.readFileSync(path.join(ROOT, "public/data/DODAACs.sqlite"))));
});
const ask = (pathAndQuery) => answer("GET", `https://dodaac.example${pathAndQuery}`, sqljsExec(db), points);

test("named parameters become positional for Turso", () => {
  expect(toPositional("a = :x OR b LIKE :y OR c = :x", { ":x": 1, ":y": "z%" })).toEqual({ sql: "a = ? OR b LIKE ? OR c = ?", args: [1, "z%", 1] });
  expect(toPositional("a = ?", [5])).toEqual({ sql: "a = ?", args: [5] });
  expect(() => toPositional("a = :missing", {})).toThrow(/missing/);
});

test("the service answers the app's queries exactly as the local copy does", async () => {
  for (const [op, args] of [
    ["lookup", { code: "FA5030" }],
    ["page", { q: "FB", page: "2" }],
    ["page", { q: "state:AK unit:*LRS*" }],
    ["inZip", { zip: "99506", limit: "200" }],
    ["nearby", { lat: "61.25", lon: "-149.8", limit: "20" }],
    ["popular", { limit: "8" }],
  ]) {
    const r = await ask(`/${op}?${new URLSearchParams(args)}`);
    expect(r.status).toBe(200);
    expect(r.body.result).toEqual(runSync(db, queryFor(op, args, points)));
  }
  const page = (await ask("/page?q=FB")).body.result;
  expect(page).toMatchObject({ page: 1, size: 50, from: 1, to: 50 });
  expect(page.total).toBeGreaterThan(1000);
  expect((await ask("/health")).body).toEqual({ ok: true });
});

test("the service refuses anything else", async () => {
  expect((await ask("/drop_table")).status).toBe(404);
  expect((await ask(`/page?q=${"x".repeat(200)}`)).status).toBe(400);
  expect((await ask("/search?q=FB&limit=100000")).status).toBe(400);
  expect((await ask("/lookup?code=x'--")).status).toBe(400);
  expect((await ask("/nearby?lat=999&lon=0")).status).toBe(400);
  expect((await ask("/inZip?zip=abc")).status).toBe(400);
  expect((await ask("/page?a=1&b=2&c=3&d=4&e=5&f=6&g=7")).status).toBe(400);
  expect((await answer("POST", "https://dodaac.example/page?q=FB", sqljsExec(db), points)).status).toBe(405);
});

test("CORS only for the site's own origins", () => {
  const allowed = "https://michaelm9267.github.io,http://localhost:3000";
  expect(corsHeaders("https://michaelm9267.github.io", allowed)["Access-Control-Allow-Origin"]).toBe("https://michaelm9267.github.io");
  expect(corsHeaders("https://evil.example", allowed)).toEqual({});
  expect(corsHeaders(null, allowed)).toEqual({});
});

test("with REACT_APP_DODAAC_API set, the app asks the service instead of downloading the file", async () => {
  const saved = process.env.REACT_APP_DODAAC_API;
  process.env.REACT_APP_DODAAC_API = "https://dodaac.example/";
  try {
    let source;
    let local;
    jest.isolateModules(() => {
      source = require("./utils/dodaacSource");
      local = require("./utils/dodaac");
    });
    expect(source.remoteDodaacs).toBe(true);
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      const u = new URL(url);
      const r = await ask(`${u.pathname}${u.search}`);
      return { ok: r.status === 200, status: r.status, json: async () => r.body };
    };
    const page = await source.queryDodaacs("page", { q: "FB20#9", page: 1 }, { fetchImpl });
    expect(calls[0]).toBe("https://dodaac.example/page?q=FB20%239&page=1");
    expect(page.rows.map((a) => a.dodaac)).toContain("FB2029");
    // the same question again comes from memory
    await source.queryDodaacs("page", { q: "FB20#9", page: 1 }, { fetchImpl });
    expect(calls).toHaveLength(1);
    await expect(source.queryDodaacs("lookup", { code: "nope" }, { fetchImpl })).rejects.toThrow(/answered 400/);
    expect(source.dodaacServiceDown()).toBe(false);
    // the service down (or offline): the local file answers instead, from then on
    await local.loadDodaacDb({
      initSqlJs: () => require("sql.js")({ wasmBinary: fs.readFileSync(path.join(ROOT, "node_modules/sql.js/dist/sql-wasm.wasm")) }),
      fetchImpl: async () => {
        const buf = fs.readFileSync(path.join(ROOT, "public/data/DODAACs.sqlite"));
        return { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
      },
    });
    const down = async () => ({ ok: false, status: 503, json: async () => ({}) });
    const found = await source.queryDodaacs("lookup", { code: "FA5030" }, { fetchImpl: down });
    expect(found[0].dodaac).toBe("FA5030");
    expect(source.dodaacServiceDown()).toBe(true);
  } finally {
    if (saved === undefined) delete process.env.REACT_APP_DODAAC_API;
    else process.env.REACT_APP_DODAAC_API = saved;
  }
});

test("the search index (the service's copy) gives the same answers, reading only matching records", () => {
  // a slice of the real database, with and without scripts/dodaac/search_index.sql applied
  const SQL = db.constructor;
  const slice = () => {
    const d = new SQL(db.export());
    d.run("DELETE FROM dodaacs WHERE NOT (ORGN_ZIP LIKE '99%' OR DODAAC_ID LIKE 'FB2%' OR DODAAC_ID LIKE 'WC%' OR ORGN_CITY LIKE 'HILL%')");
    return d;
  };
  const plain = slice();
  const indexed = slice();
  indexed.exec(fs.readFileSync(path.join(ROOT, "scripts/dodaac/search_index.sql"), "utf8"));
  const queries = ["FB", "hill afb", "773 LRS", "995", "fa50", "50%", "zz", "FB20##", "dodaac:WC*", "state:AK unit:*LRS*", '"773 LRS" JBER', "65 LRS | 18 LRS", "-state:AK FB", "^FB", "zip:995*", "WC??"];
  for (const q of queries) {
    for (const op of ["page", "count"]) {
      expect([q, runSync(indexed, queryFor(op, { q }, points, { indexed: true }))]).toEqual([q, runSync(plain, queryFor(op, { q }, points))]);
    }
  }
  expect(runSync(indexed, queryFor("popular", { limit: "8" }, points, { indexed: true }))).toEqual(runSync(plain, queryFor("popular", { limit: "8" }, points)));
  // narrowed: "hill afb" looks at a few records, not the whole table
  const seen = [];
  const gen = queryFor("count", { q: "hill afb" }, points, { indexed: true });
  let step = gen.next();
  while (!step.done) {
    seen.push(step.value.sql);
    step = gen.next(runSync(indexed, (function* one(v) { return yield v; })(step.value)));
  }
  expect(seen.join(" ")).toMatch(/dodaac_grams/);
  // and a database without the index is searched as before, even when asked to use one
  expect(runSync(plain, queryFor("page", { q: "hill afb" }, points, { indexed: true }))).toEqual(runSync(plain, queryFor("page", { q: "hill afb" }, points)));
  plain.close();
  indexed.close();
});

test("two letters search DoDAAC and ZIP codes only; names from the third letter", () => {
  const two = runSync(db, queryFor("page", { q: "fb" }, points));
  expect(two.total).toBeGreaterThan(0);
  two.rows.forEach((a) => expect(a.dodaac.startsWith("FB") || a.zip.toUpperCase().startsWith("FB")).toBe(true));
  // "AFB" is in many unit and base names, but only from three letters on
  const three = runSync(db, queryFor("page", { q: "afb" }, points));
  expect(three.rows.some((a) => !a.dodaac.startsWith("AFB"))).toBe(true);
  expect(runSync(db, queryFor("page", { q: "99" }, points)).rows.every((a) => a.dodaac.startsWith("99") || a.zip.startsWith("99"))).toBe(true);
});
