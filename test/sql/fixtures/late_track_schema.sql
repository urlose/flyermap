create table workers(id uuid primary key default gen_random_uuid(), name text, token uuid default gen_random_uuid(), company_id uuid, active_route_id uuid, last_lat float8, last_lng float8, last_seen timestamptz);
create table routes(id uuid primary key default gen_random_uuid(), worker_id uuid, company_id uuid, started_at timestamptz, ended_at timestamptz, ended_reason text, paused_at timestamptz, resumed_at timestamptz,
  break_s int not null default 0, auto_paused boolean default false, device text, point_count int default 0, distance_m float8 default 0);
create table route_points(id bigserial primary key, route_id uuid, t timestamptz, lat float8, lng float8, acc real);
create table pause_log(id bigserial primary key, at timestamptz default clock_timestamp(), route_id uuid, worker_id uuid, kind text, source text, paused_from timestamptz, break_old int, break_new int, added_s int, auto_paused boolean, info jsonb);
create function haversine_m(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8 language sql immutable as $$
  select 6371000 * 2 * asin(sqrt(power(sin(radians(lat2-lat1)/2),2) + cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lng2-lng1)/2),2))) $$;
create function _worker(p uuid) returns workers language sql stable as $$ select * from workers where token = p $$;
create function _near_count(a uuid, b uuid, p timestamptz) returns int language sql stable as $$ select 0 $$;
-- the parts of the live push_points that matter here
create function push_points(p_token uuid, p_route_id uuid, p_points jsonb) returns int language plpgsql as $$ declare n int; begin
  insert into route_points(route_id, t, lat, lng, acc) select p_route_id, (e->>'t')::timestamptz, (e->>'lat')::float8, (e->>'lng')::float8, (e->>'acc')::real from jsonb_array_elements(p_points) e
    where (e->>'t')::timestamptz > coalesce((select max(t) from route_points where route_id = p_route_id), '-infinity');
  get diagnostics n = row_count; return n; end $$;
-- live version of 13.11.2026
create function auto_pause_still() returns int language plpgsql as $$
declare r record; v_n int := 0; v_last record; v_moved timestamptz;
begin
  for r in select * from routes where ended_at is null and paused_at is null and device is not null and started_at < now() - interval '10 minutes' loop
    select lat, lng, t into v_last from route_points where route_id = r.id order by t desc limit 1;
    if v_last.t is null then v_moved := r.started_at;
    else
      select max(t) into v_moved from route_points where route_id = r.id and haversine_m(lat, lng, v_last.lat, v_last.lng) > 50;
      v_moved := greatest(coalesce(v_moved, r.started_at), r.started_at);
    end if;
    v_moved := greatest(v_moved, coalesce(r.resumed_at, r.started_at));
    if v_moved < now() - interval '10 minutes' then
      update routes set paused_at = v_moved, auto_paused = true where id = r.id;
      insert into pause_log(route_id, worker_id, kind, paused_from) values (r.id, r.worker_id, 'auto_pause_server', v_moved);
      v_n := v_n + 1;
    end if;
  end loop; return v_n;
end $$;
