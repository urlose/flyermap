create or replace function ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function fails(q text, msg text) returns void language plpgsql as $$ begin begin execute q; exception when others then perform ok(sqlerrm like '%' || msg || '%', 'refused: ' || msg); return; end; raise exception 'FAILED: % not refused', msg; end $$;
do $$ declare w workers; r routes; j jsonb; p bigint; p2 bigint; co uuid := gen_random_uuid(); u uuid := gen_random_uuid(); begin
  insert into workers(name, company_id) values ('T', co) returning * into w; insert into admins(user_id, company_id, role, email) values (u, co, 'admin', 'a@x');
  insert into routes(worker_id, company_id, started_at, ended_at, ended_reason, break_s) values (w.id, co, '2027-01-01 09:00+01', '2027-01-01 15:00+01', 'user', 1830) returning * into r;
  insert into pause_log(at, route_id, worker_id, kind, paused_from, added_s, auto_paused) values ('2027-01-01 10:00+01', r.id, w.id, 'pause', '2027-01-01 10:00+01', 0, false);
  perform pause_reason(w.token, r.id, '2027-01-01 10:00+01', 'food');
  insert into pause_log(at, route_id, worker_id, kind, paused_from, added_s, auto_paused) values ('2027-01-01 10:10:30+01', r.id, w.id, 'resume', '2027-01-01 10:00+01', 630, false) returning id into p;
  insert into pause_log(at, route_id, worker_id, kind, paused_from, added_s, auto_paused) values ('2027-01-01 12:11+01', r.id, w.id, 'auto_pause_server', '2027-01-01 12:00+01', 0, true), ('2027-01-01 12:20+01', r.id, w.id, 'resume', '2027-01-01 12:00+01', 1200, false);
  select max(id) into p2 from pause_log;
  perform fails('select route_pauses(array[]::uuid[])', 'not_admin');
  perform set_config('t.uid', u::text, false);
  j := route_pauses(array[r.id]);
  perform ok(jsonb_array_length(j->'pauses') = 2 and j#>>'{pauses,0,how}' = 'button' and j#>>'{pauses,0,why}' = 'food' and j#>>'{pauses,1,how}' = 'auto', 'list with kind and reason');
  perform fails(format('select admin_return_pause(%s, '''')', p), 'reason_required');
  perform admin_return_pause(p, 'hat gearbeitet'); select * into r from routes where id = r.id;
  perform ok(r.adj_s = 630 and r.break_s = 1830, 'given back to the second, recorded pause untouched');
  perform fails(format('select admin_return_pause(%s, ''nochmal'')', p), 'already_returned');
  j := route_pauses(array[r.id]); perform ok((j#>>'{pauses,0,back}')::boolean and j#>>'{pauses,0,by}' = 'a@x', 'shown as given back, by whom');
  perform admin_return_pause(p, 'doch Pause', true); select * into r from routes where id = r.id;
  perform ok(r.adj_s = 0 and not (route_pauses(array[r.id])#>>'{pauses,0,back}')::boolean, 'taken off again');
  -- 25 min were already given back by hand: only the rest can come back
  insert into time_adjustments(route_id, worker_id, minutes, reason) values (r.id, w.id, 25, 'falsche Pause');
  perform admin_return_pause(p2, 'hat gearbeitet'); perform ok((select adj_s from routes where id = r.id) = 330, 'never more than was taken off');
  perform fails(format('select admin_return_pause(%s, ''mehr'')', p), 'already_returned');
  update admins set role = 'coord'; perform fails(format('select admin_return_pause(%s, ''x x'', true)', p2), 'not_allowed');
  update admins set company_id = gen_random_uuid(), role = 'admin'; perform ok(jsonb_array_length(route_pauses(array[r.id])->'pauses') = 0, 'other company sees nothing');
end $$;
