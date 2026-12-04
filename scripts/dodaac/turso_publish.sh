#!/usr/bin/env bash
# Publish public/data/DODAACs.sqlite to Turso and point the DoDAAC service (worker/) at it.
#
#   scripts/dodaac/turso_publish.sh            # first time, and after every DoDAAC update
#
# Each run creates a new database from the file (hazref-dodaac-YYYYMMDDHHMM), makes a read-only
# token for it, and stores the URL and token as the Worker's secrets, so the switch has no
# downtime. The previous database keeps working until you remove it:
#   turso db list          turso db destroy <old name>
#
# Needs: the Turso CLI, signed in (turso auth login), and Wrangler signed in to Cloudflare
# (cd worker && npx wrangler login). The Worker must have been deployed once (cd worker && npx wrangler deploy).
set -euo pipefail
cd "$(dirname "$0")/../.."

FILE=public/data/DODAACs.sqlite
NAME="hazref-dodaac-$(date +%Y%m%d%H%M)"

command -v turso >/dev/null || { echo "Install the Turso CLI first: brew install tursodatabase/tap/turso" >&2; exit 1; }
sqlite3 "$FILE" "PRAGMA integrity_check;" | grep -qx ok || { echo "$FILE failed SQLite's integrity check" >&2; exit 1; }

# Turso imports only a database in WAL mode (otherwise it creates an empty one). Import a copy, in
# WAL mode and with the search index added, and leave the app's file exactly as it is.
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cp "$FILE" "$TMP/dodaacs.db"
echo "Building the search index (scripts/dodaac/search_index.sql) …"
sqlite3 "$TMP/dodaacs.db" < scripts/dodaac/search_index.sql
sqlite3 "$TMP/dodaacs.db" "VACUUM; PRAGMA journal_mode=WAL; PRAGMA wal_checkpoint(TRUNCATE);" >/dev/null
ROWS=$(sqlite3 "$FILE" "SELECT count(*) FROM dodaacs;")

echo "Creating $NAME from $FILE ($ROWS rows) …"
turso db create "$NAME" --from-file "$TMP/dodaacs.db"
GOT=$(turso db shell "$NAME" "SELECT count(*) FROM dodaacs;" | tail -1 | tr -dc '0-9')
[ "$GOT" = "$ROWS" ] || { echo "$NAME has $GOT rows, not $ROWS; the import failed. Remove it: turso db destroy $NAME" >&2; exit 1; }
URL=$(turso db show "$NAME" --url)
TOKEN=$(turso db tokens create "$NAME" --read-only)

echo "Pointing the Worker at $URL …"
(cd worker && printf '%s' "$URL" | npx wrangler secret put TURSO_DATABASE_URL && printf '%s' "$TOKEN" | npx wrangler secret put TURSO_AUTH_TOKEN)

echo
echo "Done: the DoDAAC service now reads $NAME."
echo "Answers are cached at the edge for up to an hour (CACHE_SECONDS in worker/wrangler.toml)."
echo "Older databases (remove when you're happy with this one):"
turso db list | grep hazref-dodaac | grep -v "$NAME" || true
