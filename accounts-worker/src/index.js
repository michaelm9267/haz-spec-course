// HazRef accounts: a Cloudflare Worker in front of a Turso database. Optional sign-in, so people can
// sync their drafts, saved declarations and home station between devices. Everything synced is
// encrypted in the browser first (src/utils/accountCrypto.js); this service stores ciphertext.
// Declarations a user chooses to share, and Help questions, are the readable exceptions.
//
// Settings (accounts-worker/wrangler.toml and secrets):
//   TURSO_DATABASE_URL  secret  libsql://<db>-<org>.turso.io   (its own database, not the DoDAAC one)
//   TURSO_AUTH_TOKEN    secret  a read-write token for that database
//   PEPPER              secret  a long random string (openssl rand -base64 32); never change it
//   ALLOWED_ORIGINS     var     the site's origins, comma-separated
//   ADMIN_USERNAMES     secret  who can open the Admin page (scripts/accounts/admin-setup.sh)
//   RESEND_API_KEY, HELP_EMAIL_TO  secrets  email Help questions to the admin (optional)

import { createClient } from "@libsql/client/web";
import { SCHEMA, corsHeaders, handle } from "./handler.js";

let client;
let ready;
const db = (env) => (client ||= createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN }));

const execFor = (env) => async (sql, args = []) => {
  const rs = await db(env).execute({ sql, args });
  return rs.rows.map((r) => Object.fromEntries(rs.columns.map((c, i) => [c, typeof r[i] === "bigint" ? Number(r[i]) : r[i]])));
};

// tables are created on first use (CREATE ... IF NOT EXISTS), once per Worker instance
const init = (env) => (ready ||= db(env).batch(SCHEMA, "write").catch((e) => {
  ready = null;
  throw e;
}));

const MAX_BODY = 2 * 1024 * 1024;

const worker = {
  async fetch(request, env) {
    const cors = corsHeaders(request.headers.get("Origin"), env.ALLOWED_ORIGINS);
    const json = (status, body) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors } });
    if (request.method === "OPTIONS") return new Response(null, { status: cors["Access-Control-Allow-Origin"] ? 204 : 403, headers: cors });
    // browsers on other sites get no answer they can read; scripts without an Origin still need a token
    if (request.headers.get("Origin") && !cors["Access-Control-Allow-Origin"]) return json(403, { error: "Origin not allowed." });

    let body = null;
    if (request.method === "POST" || request.method === "PUT" || request.method === "DELETE") {
      const text = await request.text();
      if (text.length > MAX_BODY) return json(413, { error: "Too large." });
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          return json(400, { error: "Invalid JSON." });
        }
      }
    }
    try {
      await init(env);
      const out = await handle(
        {
          method: request.method,
          url: request.url,
          authorization: request.headers.get("Authorization"),
          ip: request.headers.get("CF-Connecting-IP"),
          body,
        },
        execFor(env),
        env
      );
      return json(out.status, out.body);
    } catch (e) {
      console.error(e);
      return json(500, { error: "The account service had a problem. Try again." });
    }
  },
};

export default worker;
