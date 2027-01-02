create or replace function ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function mk(wid uuid, auto boolean, ago interval) returns uuid language plpgsql as $$ declare i uuid; begin
  insert into routes(worker_id, company_id, task_id, started_at, device) values (wid, (select company_id from admins limit 1), (select id from tasks limit 1), now() - ago - interval '3 hours', 'd') returning id into i;
  update workers set active_route_id = i where id = wid; update routes set paused_at = now() - ago, auto_paused = auto where id = i; update pause_log set at = paused_from where route_id = i; return i; end $$;
do $$ declare w workers; r routes; i uuid; j jsonb; u uuid := gen_random_uuid(); pt jsonb; begin
  insert into admins(user_id, company_id, role, display_name) values (u, gen_random_uuid(), 'admin', 'Chef'); insert into tasks(title) values ('T'); insert into workers(name, company_id) select 'W', company_id from admins returning * into w;
  perform set_config('t.uid', u::text, false);
  -- pressed by hand, closed by the admin, "Weiter" after 104 minutes
  i := mk(w.id, false, '104 minutes'); perform lead_end_paused(i); select * into r from routes where id = i;
  perform ok(r.ended_reason = 'manual' and r.break_s = 0, 'closed at the beginning of the pause');
  perform ok(route_pauses(array[i])#>>'{closed,0,by}' = 'Chef', 'it is recorded who closed it');
  perform resume_route(w.token, i, now()); select * into r from routes where id = i;
  perform ok(r.ended_at is null and r.ended_reason is null and r.paused_at is null and r.break_s between 6239 and 6241, 'shift goes on, the pause is taken off: ' || r.break_s);
  perform ok((select active_route_id from workers where id = w.id) = i, 'active shift again');
  j := route_pauses(array[i]); perform ok(jsonb_array_length(j->'pauses') = 1 and j#>>'{pauses,0,how}' = 'button', 'one pause in the list, pressed by hand');
  pt := jsonb_build_array(jsonb_build_object('t', now(), 'lat', 50, 'lng', 12, 'acc', 5));
  perform ok(push_points2(w.token, i, pt)->>'state' = 'ok', 'track is taken');
  update routes set ended_at = now(), ended_reason = 'user' where id = i;
  -- forgotten shift: automatic pause 5 h ago, the phone goes on by itself on the way home
  delete from routes; i := mk(w.id, true, '5 hours'); perform lead_end_paused(i); perform resume_route(w.token, i, now()); select * into r from routes where id = i;
  perform ok(r.ended_at is not null and r.break_s = 0, 'forgotten shift stays closed');
  j := push_points2(w.token, i, pt); perform ok(j->>'state' = 'closed' and (j->>'n')::int = 1, 'phone is told, point kept');
  delete from routes; i := mk(w.id, true, '40 minutes'); perform lead_end_paused(i); perform resume_route(w.token, i, now());
  perform ok((select ended_at is null from routes where id = i), 'short automatic pause goes on');
  -- another shift runs already
  delete from routes; i := mk(w.id, false, '30 minutes'); perform lead_end_paused(i); insert into routes(worker_id, started_at) values (w.id, now() - interval '5 minutes'); perform resume_route(w.token, i, now());
  perform ok((select ended_at is not null from routes where id = i), 'never two shifts at once');
  -- an ordinary pause and a shift ended by the worker as before
  delete from routes; i := mk(w.id, false, '10 minutes'); perform resume_route(w.token, i, now()); perform ok((select break_s between 599 and 601 and ended_at is null from routes where id = i), 'ordinary pause unchanged');
  update routes set ended_at = now() - interval '1 minute', ended_reason = 'user' where id = i; perform resume_route(w.token, i, now()); perform ok((select ended_at is not null from routes where id = i), 'Feierabend stays Feierabend');
end $$;
