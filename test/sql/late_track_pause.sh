#!/usr/bin/env bash
# Late GPS track and automatic pauses (27.12.2026) – synthetic Postgres, no production. Needs PGHOST/PGUSER… of an empty server.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=late_track_test
psql -qd postgres -c "drop database if exists $DB" -c "create database $DB"
Q="psql -qAt -v ON_ERROR_STOP=1 -d $DB"
psql -qAt -d postgres -c "do \$\$ declare x text; begin foreach x in array array['anon','authenticated','service_role'] loop if not exists(select 1 from pg_roles where rolname=x) then execute 'create role '||x; end if; end loop; end \$\$"
$Q -f test/sql/fixtures/late_track_schema.sql
$Q -f supabase/2026-12-27_late_track_pause.sql
$Q -f test/sql/late_track_pause_test.sql
echo "== rollback =="; $Q -f supabase/rollback/2026-12-27_late_track_pause.down.sql; echo ok
psql -qd postgres -c "drop database $DB"
