// The DoDAAC service's request handling, kept free of Cloudflare and Turso specifics so it can be
// tested with a local database (src/dodaacWorker.test.js).
//
//   GET /<query>?<args>   → 200 { result }      queries: see queryFor in src/utils/dodaacQueries.js
//   GET /health           → 200 { ok: true }
// Bad input → 400; anything else → 404 / 405. Only GET (and the CORS preflight) is answered.

import { queryFor, runAsync } from "../../src/utils/dodaacQueries.js";

export const QUERIES = ["lookup", "page", "search", "count", "popular", "inZip", "nearby"];

/** CORS headers for an allowed origin (exact match against the comma-separated list), else none. */
export function corsHeaders(origin, allowed) {
  const list = String(allowed || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!origin || !list.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/**
 * Answer one request: { status, body } for a method and URL. `exec(sql, params)` runs SQL on the
 * database; `points` are the ZIP locations (for "nearby").
 */
export async function answer(method, url, exec, points) {
  if (method !== "GET") return { status: 405, body: { error: "Only GET" } };
  const u = new URL(url);
  const op = u.pathname.replace(/^\/+|\/+$/g, "");
  if (op === "health") return { status: 200, body: { ok: true } };
  if (!QUERIES.includes(op)) return { status: 404, body: { error: "Unknown query" } };
  if ([...u.searchParams.keys()].length > 6) return { status: 400, body: { error: "Too many arguments" } };
  let gen;
  try {
    // the service's database has the search index (scripts/dodaac/search_index.sql)
    gen = queryFor(op, Object.fromEntries(u.searchParams), points, { indexed: true });
  } catch (e) {
    return { status: 400, body: { error: e.message } };
  }
  return { status: 200, body: { result: await runAsync(exec, gen) } };
}
