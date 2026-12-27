-- 27.12.2026: false automatic pauses (Yaroslav, Eisfeld: 6 pauses in 2 days while he was walking).
-- Android held back the uploads for ~11 minutes; auto_pause_still took the silence as standing. The first late batch had only
-- 10 points (~50 m), just under the 50 m rule of push_points2, so the pause stayed and the phone threw the rest of its track away.
-- 1) push_points2: late points (recorded > 3 min ago) with 3 or more steps inside the first 10 minutes cancel an AUTOMATIC pause.
-- 2) settle_late_pauses: once the whole late track is there, real stops in it (10 min or more within 50 m) are taken off again,
--    so a real break is not paid only because the upload was late. Runs in the cron job after auto_pause_still.
-- Rollback: supabase/rollback/2026-12-27_late_track_pause.down.sql

CREATE OR REPLACE FUNCTION public.push_points2(p_token uuid, p_route_id uuid, p_points jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w workers; r routes; v_n int; v_near text; v_last record; v_far double precision; v_move_t timestamptz; v_steps int := 0;
begin
  w := _worker(p_token);
  select * into r from routes where id = p_route_id and worker_id = w.id;
  if not found then raise exception 'route_not_found'; end if;
  if r.ended_reason = 'taken' then return jsonb_build_object('state', 'taken'); end if;
  if r.paused_at is not null then
    select lat, lng, t into v_last from route_points where route_id = r.id order by t desc limit 1;
    if v_last.t is not null then
      select max(haversine_m(v_last.lat, v_last.lng, (e->>'lat')::float8, (e->>'lng')::float8)) into v_far
      from jsonb_array_elements(p_points) e
      where (e->>'t')::timestamptz > v_last.t and coalesce((e->>'acc')::real, 0) <= 60;
      select min((e->>'t')::timestamptz) into v_move_t
      from jsonb_array_elements(p_points) e
      where (e->>'t')::timestamptz > v_last.t and coalesce((e->>'acc')::real, 0) <= 60
        and haversine_m(v_last.lat, v_last.lng, (e->>'lat')::float8, (e->>'lng')::float8) > 50;
      -- the phone records a point only after a step of 5 m: late points = the server did not see the movement in time
      if r.auto_paused then
        select count(*) into v_steps
        from jsonb_array_elements(p_points) e
        where (e->>'t')::timestamptz > v_last.t and coalesce((e->>'acc')::real, 0) <= 35
          and (e->>'t')::timestamptz < r.paused_at + interval '10 minutes'
          and (e->>'t')::timestamptz < now() - interval '3 minutes';
      end if;
    end if;
    if coalesce(v_far, 0) > 300 or (v_move_t is not null and v_move_t < r.paused_at + interval '10 minutes') or v_steps >= 3 then
      insert into pause_log(route_id, worker_id, kind, source, paused_from, break_old, break_new, added_s, auto_paused, info)
      values (r.id, r.worker_id, 'auto_pause_cancelled', '/rpc/push_points2', r.paused_at, r.break_s, r.break_s, 0, r.auto_paused,
              jsonb_build_object('far_m', round(coalesce(v_far, 0)::numeric), 'last_t', v_last.t, 'move_t', v_move_t, 'n', jsonb_array_length(p_points),
                                 'manual', not r.auto_paused, 'late_steps', v_steps, 'settle', v_steps >= 3));
      update routes set paused_at = null, auto_paused = false, resumed_at = greatest(coalesce(resumed_at, started_at), v_last.t)
        where id = r.id and paused_at is not null;
    else
      insert into pause_log(route_id, worker_id, kind, source, paused_from, auto_paused, info)
      select r.id, r.worker_id, 'points_rejected', '/rpc/push_points2', r.paused_at, r.auto_paused,
             jsonb_build_object('n', jsonb_array_length(p_points), 'first_t', min((e->>'t')::timestamptz), 'last_t', max((e->>'t')::timestamptz))
      from jsonb_array_elements(p_points) e having count(*) > 0;
      return jsonb_build_object('state', 'paused', 'paused_at', r.paused_at);
    end if;
  end if;
  v_n := push_points(p_token, p_route_id, p_points);
  select split_part(w2.name, ' ', 1) into v_near
  from routes r2 join workers w2 on w2.id = r2.worker_id
  where r2.ended_at is null and r2.paused_at is null and r2.worker_id <> w.id and w2.company_id = w.company_id
    and _near_count(r.id, r2.id, now()) >= 2
  limit 1;
  return jsonb_build_object('state', 'ok', 'n', v_n, 'near', v_near);
end $function$;

CREATE OR REPLACE FUNCTION public.settle_late_pauses()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l record; p record; a record; v_end timestamptz; v_in timestamptz; v_stop int; v_n int := 0;
begin
  -- 2 minutes after the cancelled pause the phone has sent the rest of its track
  for l in select pl.id, pl.route_id, pl.at, pl.paused_from, r.ended_at from pause_log pl join routes r on r.id = pl.route_id
           where pl.kind = 'auto_pause_cancelled' and (pl.info->>'settle')::boolean
             and pl.at < now() - interval '2 minutes' and pl.at > now() - interval '1 day' order by pl.id loop
    -- a pause that began in between counts by itself: never twice
    select least(l.at, coalesce(l.ended_at, l.at), coalesce(min(x.paused_from), l.at)) into v_end from pause_log x
      where x.route_id = l.route_id and x.id > l.id and x.kind in ('pause', 'auto_pause_server');
    a := null; v_in := null; v_stop := 0;
    for p in select t, lat, lng from route_points where route_id = l.route_id and t >= l.paused_from and t <= v_end order by t loop
      if a is null then a := p; v_in := p.t;
      elsif haversine_m(a.lat, a.lng, p.lat, p.lng) <= 50 then v_in := p.t;
      else
        if v_in - a.t >= interval '10 minutes' then v_stop := v_stop + extract(epoch from v_in - a.t)::int; end if;
        a := p; v_in := p.t;
      end if;
    end loop;
    if a is not null and v_in - a.t >= interval '10 minutes' then v_stop := v_stop + extract(epoch from v_in - a.t)::int; end if;
    update pause_log set info = info || jsonb_build_object('settle', false, 'stop_s', v_stop) where id = l.id;
    if v_stop > 0 then update routes set break_s = coalesce(break_s, 0) + v_stop where id = l.route_id; end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;
revoke all on function public.settle_late_pauses() from public, anon, authenticated;
grant execute on function public.settle_late_pauses() to service_role;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('auto-pause-still', '*/2 * * * *', 'select public.auto_pause_still(); select public.settle_late_pauses()');
  end if;
end $$;
