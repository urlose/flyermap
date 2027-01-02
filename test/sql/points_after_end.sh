#!/usr/bin/env bash
# No kilometres after the end of a shift (02.01.2027) – synthetic Postgres, no production. Needs PGHOST/PGUSER… of an empty server.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=points_after_end_test
psql -qd postgres -c "drop database if exists $DB" -c "create database $DB"
Q="psql -qAt -v ON_ERROR_STOP=1 -d $DB"
psql -qAt -d postgres -c "do \$\$ declare x text; begin foreach x in array array['anon','authenticated','service_role'] loop if not exists(select 1 from pg_roles where rolname=x) then execute 'create role '||x; end if; end loop; end \$\$"
$Q -f test/sql/fixtures/late_track_schema.sql -c "alter table routes add column last30_m float8" -c "drop function push_points(uuid,uuid,jsonb)"
$Q -f test/sql/fixtures/push_points_live.sql
$Q -f supabase/2026-12-27_late_track_pause.sql
$Q -f supabase/2027-01-02_points_after_end.sql
$Q -f test/sql/points_after_end_test.sql
echo "== rollback =="; $Q -f supabase/rollback/2027-01-02_points_after_end.down.sql
test "$($Q -c "select count(*) from pg_proc where proname='push_points' and prosrc like '%after the end%'")" = 0; echo ok
psql -qd postgres -c "drop database $DB"
