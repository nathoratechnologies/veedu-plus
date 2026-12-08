#!/usr/bin/env bash
# Runs migrations + RLS tests on a throwaway Postgres database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres ./supabase/tests/run_local.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
DB=veedu_test
psql -q -v ON_ERROR_STOP=1 -c "drop database if exists $DB" -c "create database $DB"
run() { psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$1"; }
run "$DIR/tests/00_local_stubs.sql"
for f in "$DIR"/migrations/*.sql; do run "$f"; done
run "$DIR/tests/99_grants_local.sql"
run "$DIR/tests/rls_test.sql"
