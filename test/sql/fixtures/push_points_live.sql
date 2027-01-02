create or replace function public.push_points(p_token uuid, p_route_id uuid, p_points jsonb)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare w workers; r routes; p record; prev record; v_dist double precision := 0; v_n int := 0; v_seg double precision; v_sec double precision; v_other uuid;
begin
  w := _worker(p_token);
  select * into r from routes where id = p_route_id and worker_id = w.id;
  if not found then raise exception 'route_not_found'; end if;
  if r.paused_at is not null or r.ended_reason = 'taken' then return 0; end if;
  select lat, lng, t into prev from route_points where route_id = r.id order by t desc limit 1;
  for p in select (e->>'t')::timestamptz t, (e->>'lat')::float8 lat, (e->>'lng')::float8 lng, (e->>'acc')::real acc from jsonb_array_elements(p_points) e order by 1
  loop
    if p.acc is not null and p.acc > 60 then continue; end if;
    if prev.t is not null and p.t <= prev.t then continue; end if;
    if prev.lat is not null then
      v_seg := haversine_m(prev.lat, prev.lng, p.lat, p.lng); v_sec := extract(epoch from (p.t - prev.t));
      if v_sec > 0 and v_seg / v_sec <= 15 then v_dist := v_dist + v_seg; end if;   -- GPS jumps do not count
    end if;
    insert into route_points(route_id, t, lat, lng, acc) values (r.id, p.t, p.lat, p.lng, p.acc);
    prev := p; v_n := v_n + 1;
  end loop;
  if v_n > 0 then
    update routes set distance_m = distance_m + v_dist, point_count = point_count + v_n,
      last30_m = coalesce((select sum(x.seg) from (select haversine_m(lag(rp.lat) over (order by rp.t), lag(rp.lng) over (order by rp.t), rp.lat, rp.lng) seg, extract(epoch from (rp.t - lag(rp.t) over (order by rp.t))) sec from route_points rp where rp.route_id = r.id and rp.t > now() - interval '30 minutes') x where x.seg is not null and x.sec > 0 and x.seg / x.sec <= 15), 0)
      where id = r.id;
    -- this phone is still recording a route that another start had ended: it is the real one again
    if r.ended_at is not null and r.ended_reason = 'replaced' and prev.t > r.ended_at then
      v_other := w.active_route_id;
      if v_other is not null and v_other <> r.id then
        update routes set ended_at = now(), ended_reason = 'replaced',
          break_s = break_s + case when paused_at is not null then greatest(0, extract(epoch from (now() - paused_at))::int) else 0 end, paused_at = null
          where id = v_other and ended_at is null and not exists(select 1 from route_points q where q.route_id = v_other and q.t > now() - interval '2 minutes');
      end if;
      if v_other is null or v_other = r.id or exists(select 1 from routes where id = v_other and ended_at is not null) then
        update routes set ended_at = null, ended_reason = null where id = r.id;
        update workers set active_route_id = r.id where id = w.id;
        r.ended_at := null;
      end if;
    end if;
    if w.last_seen is null or prev.t > w.last_seen then update workers set last_lat = prev.lat, last_lng = prev.lng, last_seen = prev.t where id = w.id; end if;
  end if;
  return v_n;
end $function$;
