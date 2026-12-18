#!/usr/bin/env bash
# Run the account service on this computer, for `npm start` (no Cloudflare or Turso account needed).
#
#   scripts/accounts/dev.sh        then, in another terminal: npm start
#
# Starts a local Turso (libSQL) database, kept in accounts-worker/.dev-db/, and the Worker at
# http://127.0.0.1:8787. The app finds it through .env.development.local
# (REACT_APP_ACCOUNT_API=http://127.0.0.1:8787). Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "$0")/../../accounts-worker"
[ -d node_modules ] || npm install
[ -f .dev.vars ] || { echo "accounts-worker/.dev.vars is missing (TURSO_DATABASE_URL=http://127.0.0.1:8080, TURSO_AUTH_TOKEN=local, PEPPER=<random>)" >&2; exit 1; }
mkdir -p .dev-db
turso dev --db-file .dev-db/accounts.db --port 8080 &
DB_PID=$!
trap 'kill $DB_PID 2>/dev/null' EXIT
sleep 1
npx wrangler dev --port 8787 --ip 127.0.0.1
