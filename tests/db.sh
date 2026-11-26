#!/usr/bin/env bash
# Rebuild a throwaway local Postgres database and apply all migrations.
set -euo pipefail
cd "$(dirname "$0")/.."
PG=/usr/lib/postgresql/16/bin; D=/tmp/pgdata
if ! su postgres -c "$PG/pg_ctl -D $D status" >/dev/null 2>&1; then
  rm -rf $D; su postgres -c "$PG/initdb -D $D -A trust >/dev/null"
  su postgres -c "$PG/pg_ctl -D $D -o '-p 5499 -k /tmp' -l /tmp/pg.log start >/dev/null"
fi
P="psql -h /tmp -p 5499 -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c 'drop database if exists game' -c 'create database game'
$P -d postgres -c 'drop role if exists anon' -c 'drop role if exists authenticated' -c 'drop role if exists service_role'
$P -d game -f tests/shim.sql >/dev/null
for f in supabase/migrations/*.sql; do echo "-- $f"; $P -d game -f "$f" >/dev/null; done
