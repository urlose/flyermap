-- steps(from, to, m0): one point every 4 s, 5 m each, walking north; m0 = metres already walked
create function steps(a interval, b interval, m0 float8) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('t', g, 'lat', 50.0 + (m0 + 5 * (n - 1)) / 111195.0, 'lng', 10.9, 'acc', 4) order by g), '[]')
  from generate_series(now() - a, now() - b, interval '4 seconds') with ordinality x(g, n) $$;
create function batch(j jsonb, a int, b int) returns jsonb language sql as $$
  select jsonb_agg(e order by n) from jsonb_array_elements(j) with ordinality x(e, n) where n between a and b $$;
create function ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function mk() returns routes language plpgsql as $$ declare w uuid; r routes; begin
  insert into workers(name) values ('T') returning id into w;
  insert into routes(worker_id, device, started_at) values (w, 'd', now() - interval '60 minutes') returning * into r; return r; end $$;
create function tok(r routes) returns uuid language sql as $$ select token from workers where id = r.worker_id $$;
create function settle() returns void language sql as $$ update pause_log set at = at - interval '3 minutes' where kind = 'auto_pause_cancelled'; select settle_late_pauses(); $$;

do $$ declare r routes; q jsonb; x jsonb; begin
  -- 1. Yaroslav: walks all the time, uploads stop 12 min ago, then the first batch has 10 points
  r := mk(); perform push_points2(tok(r), r.id, steps('20 min', '12 min', 0)); perform auto_pause_still();
  select * into r from routes where id = r.id; perform ok(r.paused_at is not null and r.auto_paused, 'silence: automatic pause is set');
  q := steps('11 min 56 s', '0 min', 605);
  x := push_points2(tok(r), r.id, batch(q, 1, 10)); perform ok(x->>'state' = 'ok', 'late batch of 10 points (45 m) cancels the pause');
  perform push_points2(tok(r), r.id, batch(q, 11, 400)); perform auto_pause_still(); perform settle();
  select * into r from routes where id = r.id; perform ok(r.paused_at is null and r.break_s = 0, 'walked all the time: no break at all');

  -- 2. a real break of 25 min inside a late track is still taken off, once
  r := mk(); perform push_points2(tok(r), r.id, steps('40 min', '30 min', 0)); perform auto_pause_still();
  q := steps('29 min 56 s', '29 min', 755);
  perform push_points2(tok(r), r.id, q); perform push_points2(tok(r), r.id, steps('4 min', '0 min', 830));
  perform auto_pause_still(); perform settle(); perform settle();
  select * into r from routes where id = r.id; perform ok(r.paused_at is null and r.break_s between 1440 and 1620, 'real break of 25 min in the late track counts once: ' || r.break_s || ' s');

  -- 3. stood, nothing late, walks on now: the pause stays as before
  r := mk(); perform push_points2(tok(r), r.id, steps('30 min', '15 min', 0)); perform auto_pause_still();
  x := push_points2(tok(r), r.id, steps('8 s', '0 min', 1130)); perform ok(x->>'state' = 'paused', 'real standing: pause stays');

  -- 4. a pause by button is not cancelled by a few late steps
  r := mk(); perform push_points2(tok(r), r.id, steps('30 min', '15 min', 0)); update routes set paused_at = now() - interval '15 min', auto_paused = false where id = r.id;
  x := push_points2(tok(r), r.id, steps('14 min 56 s', '14 min 30 s', 1130)); perform ok(x->>'state' = 'paused', 'pause by button stays');

  -- 5. still standing after the late points: paused again, the time is not counted twice
  r := mk(); perform push_points2(tok(r), r.id, steps('30 min', '15 min', 0)); perform auto_pause_still();
  perform push_points2(tok(r), r.id, steps('14 min 56 s', '14 min 30 s', 1130)); perform auto_pause_still(); perform settle();
  select * into r from routes where id = r.id; perform ok(r.paused_at is not null and r.break_s = 0, 'still standing: paused again, nothing twice');
end $$;
