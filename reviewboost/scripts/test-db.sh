#!/usr/bin/env bash
# Runs supabase/tests/database.test.sql against a THROWAWAY database on a local
# Postgres 15+ server (not your Supabase project). The database is created and
# dropped automatically. Connection settings come from the usual PG* variables:
#
#   PGHOST=localhost PGUSER=postgres npm run test:db
set -euo pipefail
cd "$(dirname "$0")/.."

DB="reviewboost_test_$$"
psql -v ON_ERROR_STOP=1 -qc "create database $DB"
trap 'psql -qc "drop database if exists $DB" >/dev/null 2>&1 || true' EXIT

psql -d "$DB" -v ON_ERROR_STOP=1 -q -f supabase/tests/supabase_stub.sql >/dev/null 2>&1
for migration in supabase/migrations/*.sql; do
  psql -d "$DB" -v ON_ERROR_STOP=1 -q -f "$migration"
done
psql -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/database.test.sql 2>&1 | sed -n 's/.*NOTICE:  //p; /ALL TESTS PASSED/p'
