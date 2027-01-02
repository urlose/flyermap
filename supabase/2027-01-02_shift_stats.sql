-- 02.01.2027: permanent work statistics. One row per worker, order and working day (04:00–04:00), written by cron after the shift has ended.
-- Only sums, no positions: the GPS points go after 6 months (purge_old_data), these rows stay. Deleted together with the worker's account.
-- walk < 7 km/h, fast 7–14 km/h (bike, running), drive > 14 km/h (speed over one minute); a step longer than 90 s is a stop or a gap, not movement.
-- work_s = start to end without pauses. Manual corrections do not count, except those with "Pause" in the reason (time_adjustments), and at most
-- as much as was taken off as a pause (Asad, 02.01.2027).
-- boxes = mailboxes of the order with a walked point within 35 m, counted once, for the shift that came first. An estimate, not proof of delivery.
-- Rollback: supabase/rollback/2027-01-02_shift_stats.down.sql
create table if not exists public.shift_stats(
  id bigint generated always as identity primary key,
  worker_id uuid not null references public.workers(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  task_title text, work_day date not null, sessions int not null, started_at timestamptz, ended_at timestamptz,
  break_s int not null, pause_back_s int not null default 0, work_s int not null,
  walk_s int not null default 0, walk_m int not null default 0, fast_s int not null default 0, fast_m int not null default 0,
  drive_s int not null default 0, drive_m int not null default 0, stop_s int not null default 0,   -- stop_s = worked time without movement or GPS
  boxes int not null default 0, quota_m30 int, hours jsonb not null default '[]',   -- hours: [{h: hour of movement 0.., s, m, b}]
  fp text not null, computed_at timestamptz not null default now(),
  unique(worker_id, task_id, work_day));
create index if not exists shift_stats_company_day on public.shift_stats(company_id, work_day);
alter table public.shift_stats enable row level security;
revoke all on public.shift_stats from anon, authenticated;
grant select on public.shift_stats to authenticated;
drop policy if exists co_read on public.shift_stats;
create policy co_read on public.shift_stats for select to authenticated using (company_id = (select public.my_company()));

create or replace function public._shift_stats_task(p_task uuid) returns int
language plpgsql security definer set search_path to 'public' as $function$
declare v_n int;
begin
  drop table if exists _ss_r, _ss_p, _ss_b;
  create temp table _ss_r on commit drop as
    select r.*, ((r.started_at - interval '4 hours') at time zone 'Europe/Berlin')::date wd,
      greatest(0, least(coalesce(r.break_s, 0), coalesce((select sum(a.minutes) * 60 from time_adjustments a where a.route_id = r.id and a.reason ilike '%paus%'), 0)))::int pb
    from routes r
    where r.task_id = p_task and r.ended_at is not null and r.ended_reason is distinct from 'test';
  create temp table _ss_p on commit drop as
    with a as (select distinct on (r.worker_id, r.wd, rp.t) r.worker_id, r.wd, rp.t, rp.lat, rp.lng from _ss_r r join route_points rp on rp.route_id = r.id
               where coalesce(rp.acc, 0) <= 35 order by r.worker_id, r.wd, rp.t),
    b as (select *, coalesce(haversine_m(lag(lat) over w, lag(lng) over w, lat, lng), 0) d, coalesce(extract(epoch from t - lag(t) over w), 0)::float8 dt from a window w as (partition by worker_id, wd order by t)),
    c as (select *, case when dt <= 90 then dt else 0 end mdt, case when dt <= 90 and d <= 40 * greatest(dt, 1) then d else 0 end md from b),
    e as (select *, 3.6 * sum(md) over w / nullif(sum(mdt) over w, 0) v from c window w as (partition by worker_id, wd order by t range between interval '30 seconds' preceding and interval '30 seconds' following))
    select worker_id, wd, t, lat, lng, d, dt, md, mdt,
      case when dt > 90 then case when d > 300 and d / dt > 14 / 3.6 and d / dt < 45 then 'd' else 's' end when v >= 14 then 'd' when v >= 7 then 'f' else 'w' end k,
      (floor(sum(mdt) over (partition by worker_id, wd order by t) / 3600))::int h
    from e;
  analyze _ss_p;
  create temp table _ss_b on commit drop as
    with bx as (select row_number() over () i, (x->>0)::float8 la, (x->>1)::float8 lo, coalesce((x->>2)::float8, 1) n from task_plans p, jsonb_array_elements(p.boxes) x where p.task_id = p_task),
    g as materialized (select bx.*, floor(la / 0.0004)::int + dx gx, floor(lo / 0.0006)::int + dy gy from bx, generate_series(-1, 1) dx, generate_series(-1, 1) dy),
    pp as materialized (select distinct on (round(lat * 20000), round(lng * 12000)) worker_id, wd, h, t, lat, lng, floor(lat / 0.0004)::int gx, floor(lng / 0.0006)::int gy
      from _ss_p where k in ('w', 'f') order by round(lat * 20000), round(lng * 12000), t)   -- first visit per 5 m cell
    select distinct on (g.i) g.i, g.n, p.worker_id, p.wd, p.h from g join pp p on p.gx = g.gx and p.gy = g.gy
    where haversine_m(g.la, g.lo, p.lat, p.lng) <= 35 order by g.i, p.t;
  analyze _ss_b;
  insert into shift_stats as s (worker_id, company_id, task_id, task_title, work_day, sessions, started_at, ended_at, break_s, pause_back_s, work_s,
      walk_s, walk_m, fast_s, fast_m, drive_s, drive_m, stop_s, boxes, quota_m30, hours, fp, computed_at)
  select r.worker_id, w.company_id, p_task, tk.title, r.wd, r.n, r.st, r.en, r.br, r.pb, r.work,
      coalesce(m.ws, 0), coalesce(m.wm, 0), coalesce(m.fs, 0), coalesce(m.fm, 0), coalesce(m.ds, 0), coalesce(m.dm, 0),
      greatest(0, r.work - coalesce(m.ws + m.fs + m.ds, 0)), coalesce(b.n, 0), case when tk.no_quota then null else tk.quota_m30 end, coalesce(hh.j, '[]'), r.fp, now()
  from (select worker_id, wd, count(*) n, min(started_at) st, max(ended_at) en, sum(coalesce(break_s, 0))::int br, sum(pb)::int pb,
          sum(greatest(0, extract(epoch from ended_at - started_at) - coalesce(break_s, 0) + pb))::int work,
          bool_or(track_deleted_at is not null) gone,
          md5(string_agg(concat_ws(',', id, started_at, ended_at, break_s, adj_s, together_s, point_count), ';' order by id)) fp from _ss_r group by 1, 2) r
  join workers w on w.id = r.worker_id join tasks tk on tk.id = p_task
  left join (select worker_id, wd, coalesce(sum(mdt) filter (where k = 'w'), 0)::int ws, coalesce(sum(md) filter (where k = 'w'), 0)::int wm,
          coalesce(sum(mdt) filter (where k = 'f'), 0)::int fs, coalesce(sum(md) filter (where k = 'f'), 0)::int fm,
          coalesce(sum(dt) filter (where k = 'd'), 0)::int ds, coalesce(sum(d) filter (where k = 'd'), 0)::int dm from _ss_p group by 1, 2) m using (worker_id, wd)
  left join (select worker_id, wd, round(sum(n))::int n from _ss_b group by 1, 2) b using (worker_id, wd)
  left join (select worker_id, wd, jsonb_agg(jsonb_build_object('h', h, 's', s, 'm', dm, 'b', bn) order by h) j from
      (select p.worker_id, p.wd, p.h, sum(p.mdt) filter (where k in ('w', 'f'))::int s, sum(p.md) filter (where k in ('w', 'f'))::int dm,
         coalesce((select round(sum(q.n)) from _ss_b q where q.worker_id = p.worker_id and q.wd = p.wd and q.h = p.h), 0)::int bn from _ss_p p group by 1, 2, 3) z group by 1, 2) hh using (worker_id, wd)
  where not r.gone   -- track already deleted: the stored row stays as it is
  on conflict (worker_id, task_id, work_day) do update set task_title = excluded.task_title, sessions = excluded.sessions, started_at = excluded.started_at, ended_at = excluded.ended_at,
      break_s = excluded.break_s, pause_back_s = excluded.pause_back_s, work_s = excluded.work_s, walk_s = excluded.walk_s, walk_m = excluded.walk_m, fast_s = excluded.fast_s, fast_m = excluded.fast_m,
      drive_s = excluded.drive_s, drive_m = excluded.drive_m, stop_s = excluded.stop_s, boxes = excluded.boxes, quota_m30 = excluded.quota_m30, hours = excluded.hours, fp = excluded.fp, computed_at = now();
  get diagnostics v_n = row_count;
  -- a shift that was moved to another order
  delete from shift_stats s where s.task_id = p_task and not exists (select 1 from _ss_r r where r.worker_id = s.worker_id and r.wd = s.work_day);
  return v_n;
end $function$;

-- every 30 minutes: orders with a shift that ended more than 20 minutes ago and is new or was changed (correction, late points); 3 orders per run at most
create or replace function public.collect_shift_stats(p_max int default 3) returns int
language plpgsql security definer set search_path to 'public' as $function$
declare x record; v_n int := 0;
begin
  for x in
    select q.task_id from (
      select r.task_id, r.worker_id, ((r.started_at - interval '4 hours') at time zone 'Europe/Berlin')::date wd, max(r.ended_at) en, bool_or(r.track_deleted_at is not null) gone,
        md5(string_agg(concat_ws(',', r.id, r.started_at, r.ended_at, r.break_s, r.adj_s, r.together_s, r.point_count), ';' order by r.id)) fp
      from routes r where r.task_id is not null and r.ended_at is not null and r.ended_reason is distinct from 'test' group by 1, 2, 3) q
    left join shift_stats s on s.worker_id = q.worker_id and s.task_id = q.task_id and s.work_day = q.wd
    where not q.gone and q.en < now() - interval '20 minutes' and s.fp is distinct from q.fp
    group by q.task_id order by max(q.en) desc limit p_max
  loop v_n := v_n + _shift_stats_task(x.task_id); end loop;
  return v_n;
end $function$;
revoke all on function public._shift_stats_task(uuid), public.collect_shift_stats(int) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_namespace where nspname = 'cron') then
  perform cron.schedule('shift-stats', '11,41 * * * *', 'select public.collect_shift_stats()'); end if; end $$;
