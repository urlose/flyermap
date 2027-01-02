-- removes the collected statistics as well
do $$ begin if exists (select 1 from pg_namespace where nspname = 'cron') then perform cron.unschedule('shift-stats'); end if; end $$;
drop function if exists public.collect_shift_stats(int);
drop function if exists public._shift_stats_task(uuid);
drop table if exists public.shift_stats;
