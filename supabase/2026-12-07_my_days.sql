-- Worker app › Profil › "Meine Arbeit" (07.12.2026): a distributor sees his own working days – when, where, which order,
-- km and working time – the same rows the admin sees under Mitarbeiter › Arbeitstage. Only his own routes, by token.
-- No planned hours (the admin's estimate stays hidden, 14.11.2026) and no names of who corrected the time.

create or replace function public.my_days(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare w workers;
begin
  w := _worker(p_token);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'worker_id', r.worker_id, 'task_id', r.task_id, 'plan_id', r.plan_id,
      'started_at', r.started_at, 'ended_at', r.ended_at, 'distance_m', r.distance_m,
      'break_s', r.break_s, 'adj_s', r.adj_s, 'together_s', r.together_s, 'paused_at', r.paused_at,
      'place', r.place, 'task_title', coalesce(t.title, r.task_title), 'track_deleted_at', r.track_deleted_at,
      'task_done', t.status = 'done',
      'adj', (select jsonb_agg(jsonb_build_object('minutes', a.minutes, 'at', a.created_at) order by a.created_at)
              from time_adjustments a where a.route_id = r.id)
    ) order by r.started_at desc)
    from (select * from routes where worker_id = w.id order by started_at desc limit 400) r
    left join tasks t on t.id = r.task_id), '[]'::jsonb);
end $$;

-- GPS points of own working days (for the map of one day); thinned to at most ~3000 points per call
create or replace function public.my_day_points(p_token uuid, p_routes uuid[])
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare w workers; n int;
begin
  w := _worker(p_token);
  if coalesce(array_length(p_routes, 1), 0) > 10 then raise exception 'too_many'; end if;
  select count(*) into n from route_points p join routes r on r.id = p.route_id where r.worker_id = w.id and r.id = any(p_routes);
  return coalesce((select jsonb_agg(jsonb_build_array(round(x.lat::numeric, 6), round(x.lng::numeric, 6), x.t) order by x.t)
    from (select p.lat, p.lng, p.t, row_number() over (order by p.t) k
          from route_points p join routes r on r.id = p.route_id
          where r.worker_id = w.id and r.id = any(p_routes)) x
    where n <= 3000 or x.k % ceil(n / 3000.0)::int = 0), '[]'::jsonb);
end $$;

revoke all on function public.my_days(uuid) from public;
revoke all on function public.my_day_points(uuid, uuid[]) from public;
grant execute on function public.my_days(uuid) to anon, authenticated;
grant execute on function public.my_day_points(uuid, uuid[]) to anon, authenticated;
