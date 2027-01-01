#!/usr/bin/env bash
# Copies all rows from one FinDiary database into another that has the same tables
# and no rows. The source is only read. Any failure leaves the target empty.
set -euo pipefail

fail() { echo "::error::$1"; exit 1; }

: "${SOURCE_DATABASE_URL:?is not set}" "${TARGET_DATABASE_URL:?is not set}"
# Prisma's own options after "?" are not understood by the PostgreSQL tools
source_url="${SOURCE_DATABASE_URL%%\?*}"
target_url="${TARGET_DATABASE_URL%%\?*}"
[ "$source_url" != "$target_url" ] || fail "Both addresses are the same database."

tables_sql="SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY 1"

# Prints "table count" for every table
counts() {
  local url="$1" table
  psql "$url" -v ON_ERROR_STOP=1 -Atc "$tables_sql" | while read -r table; do
    echo "$table $(psql "$url" -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM public.\"$table\"" < /dev/null)"
  done
}

echo "Checking both databases"
before=$(counts "$source_url")
[ -n "$before" ] || fail "The source has no tables."
empty=$(counts "$target_url")
[ -n "$empty" ] || fail "The target has no tables yet."
if echo "$empty" | grep -qv ' 0$'; then
  fail "The target already has data, so nothing was copied. Use an empty database."
fi

dump=$(mktemp)
trap 'rm -f "$dump"' EXIT
echo "Reading the source"
pg_dump "$source_url" --data-only --schema=public --exclude-table='public._prisma_migrations' \
  --no-owner --no-privileges --format=custom --file="$dump"
echo "Writing to the target"
pg_restore --dbname="$target_url" --data-only --no-owner --no-privileges \
  --single-transaction --exit-on-error "$dump"

after=$(counts "$target_url")
# Tables that exist only in a newer target are empty, so they don't count as differences
if [ "$(echo "$before" | grep -v ' 0$' || true)" != "$(echo "$after" | grep -v ' 0$' || true)" ]; then
  fail "The row counts differ. Someone may have been using the app. Don't switch over yet."
fi
echo "Copied $(echo "$after" | awk '{ rows += $2 } END { print rows }') rows. Every table matches."
