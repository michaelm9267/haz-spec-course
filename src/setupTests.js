/* global globalThis */
// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';

// Web Crypto and text encoding, which browsers have but this test DOM (jsdom) lacks: the account
// encryption (src/utils/accountCrypto.js) uses them.
{
  const { webcrypto } = require("crypto");
  const util = require("util");
  if (!globalThis.crypto || !globalThis.crypto.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  if (typeof globalThis.TextEncoder === "undefined") globalThis.TextEncoder = util.TextEncoder;
  if (typeof globalThis.TextDecoder === "undefined") globalThis.TextDecoder = util.TextDecoder;
}

// Static files from public/ for code that fetches them (the 49 CFR section pages). Tests that
// need other responses replace global.fetch themselves.
const staticFetch = async (url) => {
  const fs = require("fs");
  const path = require("path");
  const rel = decodeURIComponent(String(url).replace(/^https?:\/\/[^/]+/, "").replace(/^\//, "").split("?")[0]);
  const file = path.resolve(__dirname, "..", "public", rel);
  if (!file.startsWith(path.resolve(__dirname, "..", "public")) || !fs.existsSync(file)) return { ok: false, status: 404, json: async () => null };
  const body = fs.readFileSync(file);
  return { ok: true, status: 200, json: async () => JSON.parse(body.toString("utf8")), text: async () => body.toString("utf8"), arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) };
};
if (!global.fetch) global.fetch = staticFetch;
window.__STATIC_FETCH__ = staticFetch;

// The full 49 CFR database for library searches, read with sql.js's Node build.
window.__CFR_DB_LOADER__ = async () => {
  const fs = require("fs");
  const path = require("path");
  const root = path.resolve(__dirname, "..");
  const SQL = await require("sql.js")({ wasmBinary: fs.readFileSync(path.join(root, "node_modules/sql.js/dist/sql-wasm.wasm")) });
  return new SQL.Database(fs.readFileSync(path.join(root, "public/data/49CFR.sqlite")));
};

// The AFMAN 24-604 database for library searches.
window.__AFMAN_DB_LOADER__ = async () => {
  const fs = require("fs");
  const path = require("path");
  const root = path.resolve(__dirname, "..");
  const SQL = await require("sql.js")({ wasmBinary: fs.readFileSync(path.join(root, "node_modules/sql.js/dist/sql-wasm.wasm")) });
  return new SQL.Database(fs.readFileSync(path.join(root, "public/data/AFMAN24-604.sqlite")));
};
