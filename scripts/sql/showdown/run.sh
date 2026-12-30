#!/usr/bin/env bash
# Tests the Showdown SQL against a throwaway Postgres. Never touches Supabase.
#
#   bash scripts/sql/showdown/run.sh 237          one migration
#   bash scripts/sql/showdown/run.sh 237 238      the second on top of the first
#
# For each number: N_before.sql (rows that were there first), the migration, N_test.sql.
# Then the last one's N_undo.sql: its undo steps, and a week that still settles after them.
# Needs Postgres 17 or later on this machine: brew install postgresql@18
set -euo pipefail
export LC_ALL=C   # without one, Postgres refuses to start on a Mac

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
migrations="$here/../../../lib/migrations"
[ $# -gt 0 ] || { echo "usage: run.sh <migration number>..." >&2; exit 2; }

bin="${PG_BIN:-}"
if [ -z "$bin" ]; then
  for d in /opt/homebrew/opt/postgresql@{18,17}/bin /usr/local/opt/postgresql@{18,17}/bin /usr/lib/postgresql/{18,17}/bin; do
    if [ -x "$d/initdb" ]; then bin="$d"; break; fi
  done
fi
[ -n "$bin" ] || { echo "No Postgres 17 or 18 found. Set PG_BIN to its bin folder." >&2; exit 2; }

work="$(mktemp -d "${TMPDIR:-/tmp}/showdown-sql.XXXXXX")"
stop() { "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"; }
trap stop EXIT

# Homebrew leaves Postgres without its own files when pgvector got to the folder first. Postgres finds them
# by where its program sits, so give it a copy that sits next to them. Nothing in Homebrew is changed.
if [ ! -f "$("$bin/pg_config" --sharedir)/postgres.bki" ]; then
  cellar="$("$bin/pg_config" --bindir)"; cellar="${cellar%/bin}"
  prefix="${cellar%%/Cellar/*}"
  copy="$work/pg${cellar#"$prefix"}"
  mkdir -p "$copy" "$work/pg/share" "$work/pg/lib"
  cp -R "$cellar/bin" "$copy/bin"
  ln -s "$cellar/share/postgresql" "$work/pg/share/$(basename "$("$bin/pg_config" --sharedir)")"
  ln -s "$cellar/lib/postgresql" "$work/pg/lib/$(basename "$("$bin/pg_config" --pkglibdir)")"
  bin="$copy/bin"
fi

"$bin/initdb" -D "$work/data" -U postgres -A trust --no-sync --locale=C -E UTF8 >"$work/initdb.log"
"$bin/pg_ctl" -D "$work/data" -w -l "$work/server.log" \
  -o "-c listen_addresses='' -c unix_socket_directories='$work' -c fsync=off -c timezone=UTC" start >/dev/null || { cat "$work/server.log" >&2; exit 1; }

export PGHOST="$work" PGUSER=postgres PGDATABASE=postgres PGOPTIONS="-c client_min_messages=notice"
sql() {
  "$bin/psql" -qX -v ON_ERROR_STOP=1 -v VERBOSITY=terse "$@" 2>&1 | sed -E 's/^psql:[^ ]+ (NOTICE|WARNING):  //'
}
export PSQL="$bin/psql"

# A function exactly as the newest migration that defines it has it.
fn() {
  awk -v start="^CREATE OR REPLACE FUNCTION public\\\\.$2\\\\(" \
    '$0 ~ start {on=1} on {print} on && /^\$fn\$;/ {done=1; exit} END {exit !done}' "$migrations"/"$1"_*.sql
}

sql -f "$here/base.sql"
{
  fn 121 league_finalize_ranks
  fn 124 league_matchweek_series
  fn 225 league_trophy_first_week
  fn 225 league_trophy_target
  fn 134 league_score_duels
  fn 224 league_entry_form
  fn 225 league_trophies_won
  fn 164 league_showdown_first_matchweek_for
  fn 165 league_showdown_plays_matchweek
  fn 165 league_showdown_first_matchweek
  fn 164 league_duel_reveals_at
  fn 164 league_duel_is_revealed
  echo "REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;"
  echo "GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;"
} >"$work/functions.sql"
sql -f "$work/functions.sql"
export OLD_FUNCTIONS="$work/functions.sql"
{ fn 237 league_score_duels; fn 237 league_entry_form; fn 237 league_trophies_won; } >"$work/functions_237.sql"
export FUNCTIONS_237="$work/functions_237.sql"
# Who can see a duel, as production has it.
{
  echo "ALTER TABLE league_duels ENABLE ROW LEVEL SECURITY;"
  awk '/^CREATE POLICY "Members see duels once they are drawn"/ {on=1} on {print} on && /;$/ {exit}' "$migrations"/164_*.sql
  echo "GRANT EXECUTE ON FUNCTION league_duel_is_revealed(uuid, integer) TO anon, authenticated;"
} >"$work/policy.sql"
sql -f "$work/policy.sql"

for n in "$@"; do
  file="$(find "$migrations" -name "${n}_*.sql")"
  export MIGRATION="$file"
  if [ -f "$here/${n}_before.sql" ]; then sql -f "$here/${n}_before.sql"; fi
  if [ -n "$file" ]; then sql -f "$file"; else echo "(there is no migration $n yet)"; fi
  sql -f "$here/${n}_test.sql"
done
if [ -f "$here/${n}_undo.sql" ]; then sql -f "$here/${n}_undo.sql"; fi
echo "PASS $*"
