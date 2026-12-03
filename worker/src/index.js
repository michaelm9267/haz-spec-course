// HazRef DoDAAC service: a Cloudflare Worker that answers the app's DoDAAC searches from the Turso
// database, so the browser doesn't download the whole file. Read-only: the Turso token should be
// a read-only token, and the only SQL run is the app's own queries (src/utils/dodaacQueries.js).
//
// Settings (worker/wrangler.toml and secrets):
//   TURSO_DATABASE_URL  secret  libsql://<db>-<org>.turso.io
//   TURSO_AUTH_TOKEN    secret  a read-only database token
//   ALLOWED_ORIGINS     var     the site's origins, comma-separated
//   CACHE_SECONDS       var     how long answers are cached at the edge (default 3600)

import { createClient } from "@libsql/client/web";
import { toPositional } from "../../src/utils/dodaacQueries.js";
import points from "../../src/data-file/dodaac-zip-points.json";
import { answer, corsHeaders } from "./handler.js";

let client;
const db = (env) => (client ||= createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN }));

/** Run one of the app's queries on Turso: named parameters become positional, rows plain objects. */
const execFor = (env) => async (sql, params) => {
  const { sql: text, args } = toPositional(sql, params);
  const rs = await db(env).execute({ sql: text, args });
  return rs.rows.map((r) => Object.fromEntries(rs.columns.map((c, i) => [c, typeof r[i] === "bigint" ? Number(r[i]) : r[i]])));
};

const json = (status, body, headers) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request.headers.get("Origin"), env.ALLOWED_ORIGINS);
    if (request.method === "OPTIONS") return new Response(null, { status: cors["Access-Control-Allow-Origin"] ? 204 : 403, headers: cors });

    // the same question gets the cached answer (per URL), so Turso sees each one about once an hour
    const cache = caches.default;
    const key = new Request(new URL(request.url).toString(), { method: "GET" });
    if (request.method === "GET") {
      const hit = await cache.match(key);
      if (hit) {
        const res = new Response(hit.body, hit);
        Object.entries(cors).forEach(([k, v]) => res.headers.set(k, v));
        return res;
      }
    }

    let out;
    try {
      out = await answer(request.method, request.url, execFor(env), points);
    } catch (e) {
      console.error(e);
      return json(500, { error: "The DoDAAC database didn't answer." }, cors);
    }
    const seconds = Number(env.CACHE_SECONDS) || 3600;
    const res = json(out.status, out.body, { ...cors, "Cache-Control": out.status === 200 ? `public, max-age=${seconds}` : "no-store" });
    if (out.status === 200) {
      const stored = json(200, out.body, { "Cache-Control": `public, max-age=${seconds}` });
      ctx.waitUntil(cache.put(key, stored));
    }
    return res;
  },
};
