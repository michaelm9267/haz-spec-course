#!/usr/bin/env bash
# One-time setup of the optional account service (accounts-worker/) on Cloudflare and Turso.
#
#   scripts/accounts/setup.sh
#
# Creates the Turso database "hazref-accounts" (if it doesn't exist), a read-write token for it,
# stores the URL, the token and a random PEPPER as the Worker's secrets (PEPPER only if it isn't set
# already: changing it locks everyone out), and deploys the Worker. Then put the address it prints
# in .env.production as REACT_APP_ACCOUNT_API and run `npm run deploy`.
#
# Needs: the Turso CLI, signed in (turso auth login), and Wrangler signed in to Cloudflare
# (cd accounts-worker && npm install && npx wrangler login).
set -euo pipefail
cd "$(dirname "$0")/../../accounts-worker"

DB=hazref-accounts
command -v turso >/dev/null || { echo "Install the Turso CLI first: brew install tursodatabase/tap/turso" >&2; exit 1; }
[ -d node_modules ] || npm install

if turso db show "$DB" >/dev/null 2>&1; then
  echo "Turso database $DB already exists."
else
  echo "Creating Turso database $DB …"
  turso db create "$DB"
fi
URL=$(turso db show "$DB" --url)
TOKEN=$(turso db tokens create "$DB")

printf '%s' "$URL" | npx wrangler secret put TURSO_DATABASE_URL
printf '%s' "$TOKEN" | npx wrangler secret put TURSO_AUTH_TOKEN
if npx wrangler secret list 2>/dev/null | grep -q '"PEPPER"'; then
  echo "PEPPER is already set; leaving it unchanged."
else
  openssl rand -base64 32 | tr -d '\n' | npx wrangler secret put PEPPER
fi

npx wrangler deploy
echo
echo "Done. Put the workers.dev address above in .env.production:"
echo "  REACT_APP_ACCOUNT_API=https://hazref-accounts.<your-subdomain>.workers.dev"
echo "then run: npm run deploy"
