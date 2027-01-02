create function ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pt(m int, km float8) returns jsonb language sql as $$ select jsonb_build_object('t', '2027-01-01 10:00+01'::timestamptz + make_interval(mins => m), 'lat', 49.0 + km / 111.195, 'lng', 11.9, 'acc', 5) $$;
do $$ declare w workers; r routes; n int; x jsonb; begin
  insert into workers(name) values ('T') returning * into w;
  insert into routes(worker_id, started_at) values (w.id, '2027-01-01 10:00+01') returning * into r;
  perform push_points(w.token, r.id, jsonb_build_array(pt(0, 0), pt(20, 1)));
  update routes set ended_at = '2027-01-01 11:00+01', ended_reason = 'user' where id = r.id;
  -- the rest of the shift arrives late, in one batch with points from an hour after its end, 34 km away
  n := push_points(w.token, r.id, jsonb_build_array(pt(40, 2), pt(60, 3), pt(122, 34), pt(123, 34.1)));
  select * into r from routes where id = r.id;
  perform ok(n = 2 and r.point_count = 4 and round(r.distance_m) = 3000, 'late points up to the end count, later ones do not: ' || round(r.distance_m) || ' m');
  perform ok((select last_seen from workers where id = w.id) = '2027-01-01 11:00+01', 'last position is from the shift');
  x := push_points2(w.token, r.id, jsonb_build_array(pt(130, 35)));
  perform ok(x->>'state' = 'ok' and x->>'n' = '0', 'the phone gets ok and empties its queue');
  -- replaced session comes back to life as before
  insert into routes(worker_id, started_at, ended_at, ended_reason) values (w.id, '2027-01-01 10:00+01', '2027-01-01 10:30+01', 'replaced') returning * into r;
  perform push_points(w.token, r.id, jsonb_build_array(pt(25, 0), pt(45, 1)));
  select * into r from routes where id = r.id; perform ok(r.ended_at is null and r.point_count = 2, 'replaced session goes on');
end $$;
