-- run together with supabase/2026-12-01_lead_role.sql inside ONE transaction that is rolled back (the final RAISE does it):
-- the results come back as the error message. Uses existing ids of the production firm, changes nothing.
do $t$
declare asad uuid := 'b63e940b-a9e5-466e-969b-1f9db49603a8'; cem uuid := '3f7b7503-445e-4058-a8bd-b519dfb5a640';
  tid uuid := '3ecb40fd-3071-49a2-a2c7-853559ba389e'; p0 uuid := 'd0f96b74-7c7a-4cbf-8790-bb88ca7b98cd'; p1 uuid := '526d7367-19d4-46b2-b3f3-a6f1e55bf173';
  w1 uuid := '0f567cf7-0553-45f6-8b98-c7673f47e334'; hid uuid := '9cceb379-bfcb-463e-a01f-c7310f824f5b';
  res text := ''; ok int := 0; bad int := 0; rid uuid; n int; e text;
  procedure_ok text;
begin
  -- Asad as lead, Cem stays admin
  update admins set role = 'lead', display_name = 'Test-Leiter' where user_id = asad;
  perform set_config('request.jwt.claims', json_build_object('sub', asad, 'role', 'authenticated')::text, true);
  -- 1 not his order yet: late / cp refused
  begin perform public.lead_late(p0, true); res := res || 'FAIL late before claim; '; bad := bad + 1;
  exception when others then if sqlerrm = 'not_your_task' then ok := ok + 1; else res := res || 'FAIL1 ' || sqlerrm || '; '; bad := bad + 1; end if; end;
  -- 2 assign -> claims the order, notification, log
  perform public.lead_assign_plan(p0, w1, null, 'T', 'B');
  if (select lead_id from tasks where id = tid) = asad then ok := ok + 1; else res := res || 'FAIL claim; '; bad := bad + 1; end if;
  if (select worker_id from task_plans where id = p0) = w1 and exists(select 1 from task_workers where task_id = tid and worker_id = w1) then ok := ok + 1; else res := res || 'FAIL assign; '; bad := bad + 1; end if;
  if exists(select 1 from notifications where worker_id = w1 and plan_id = p0 and created_at > now() - interval '1 minute') then ok := ok + 1; else res := res || 'FAIL notif; '; bad := bad + 1; end if;
  if (select count(*) from lead_log where task_id = tid and action = 'assign') = 1 then ok := ok + 1; else res := res || 'FAIL log; '; bad := bad + 1; end if;
  -- 3 late ok + cp close/open
  perform public.lead_late(p0, true);
  if (select late_ok from task_plans where id = p0) then ok := ok + 1; else res := res || 'FAIL late; '; bad := bad + 1; end if;
  n := coalesce(jsonb_array_length(nullif((select skipped::jsonb from task_plans where id = p0), 'null')), 0);
  perform public.lead_cp(p0, '[{"pts":[[49.4,11.8],[49.401,11.801]],"seg":[1,2],"pl":5,"removed":true,"why":"Entfernt"}]'::jsonb, '[]'::jsonb, '1.3');
  if (select jsonb_array_length(skipped::jsonb) from task_plans where id = p0) = n + 1
     and (select (skipped::jsonb->-1->>'why') = 'Erledigt' and (skipped::jsonb->-1->'removed') is null and (skipped::jsonb->-1->>'by') = 'Teamleiter: Test-Leiter' from task_plans where id = p0)
  then ok := ok + 1; else res := res || 'FAIL cp add: ' || (select skipped::jsonb->-1 from task_plans where id = p0)::text || '; '; bad := bad + 1; end if;
  perform public.lead_cp(p0, '[]'::jsonb, jsonb_build_array((select skipped::jsonb->-1->>'at' from task_plans where id = p0)), '1.3');
  if coalesce(jsonb_array_length(nullif((select skipped::jsonb from task_plans where id = p0), 'null')), 0) = n then ok := ok + 1; else res := res || 'FAIL cp open; '; bad := bad + 1; end if;
  -- 4 a paused shift on his order is ended at the pause
  insert into routes(worker_id, task_id, plan_id, started_at, paused_at, company_id, break_s) select w1, tid, p0, now() - interval '5 hours', now() - interval '1 hour', company_id, 600 from tasks where id = tid returning id into rid;
  update workers set active_route_id = rid where id = w1;
  perform public.lead_end_paused(rid);
  if (select ended_at = paused_at or (ended_at is not null and paused_at is null) from routes where id = rid) and (select ended_at from routes where id = rid) < now() - interval '50 minutes'
     and (select active_route_id from workers where id = w1) is null then ok := ok + 1; else res := res || 'FAIL end_paused; '; bad := bad + 1; end if;
  -- 5 running shift: no reassignment
  insert into routes(worker_id, task_id, plan_id, started_at, company_id) select w1, tid, p0, now(), company_id from tasks where id = tid;
  begin perform public.lead_assign_plan(p0, null); res := res || 'FAIL running; '; bad := bad + 1;
  exception when others then if sqlerrm = 'plan_running' then ok := ok + 1; else res := res || 'FAIL5 ' || sqlerrm || '; '; bad := bad + 1; end if; end;
  -- 6 help of another order: refused
  begin perform public.help_resolve(hid, 'x'); res := res || 'FAIL help; '; bad := bad + 1;
  exception when others then if sqlerrm = 'not_your_task' then ok := ok + 1; else res := res || 'FAIL6 ' || sqlerrm || '; '; bad := bad + 1; end if; end;
  -- 7 a second lead: other_lead
  update admins set role = 'lead' where user_id = cem;
  perform set_config('request.jwt.claims', json_build_object('sub', cem, 'role', 'authenticated')::text, true);
  begin perform public.lead_assign_plan(p1, w1); res := res || 'FAIL other lead; '; bad := bad + 1;
  exception when others then if sqlerrm = 'other_lead' then ok := ok + 1; else res := res || 'FAIL7 ' || sqlerrm || '; '; bad := bad + 1; end if; end;
  update admins set role = 'admin' where user_id = cem;
  -- 8 an admin may act in any order (no log)
  perform public.lead_assign_plan(p1, w1);
  if (select worker_id from task_plans where id = p1) = w1 and (select count(*) from lead_log where task_id = tid) = 5 then ok := ok + 1; else res := res || 'FAIL admin: log ' || (select count(*) from lead_log where task_id = tid) || '; '; bad := bad + 1; end if;
  -- 9 table rules: as lead, a direct change of an order / route is not possible
  perform set_config('request.jwt.claims', json_build_object('sub', asad, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update tasks set title = 'hack' where id = tid; get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; else res := res || 'FAIL rls tasks; '; bad := bad + 1; end if;
  update task_plans set mailboxes = 1 where id = p0; get diagnostics n = row_count;
  if n = 0 then ok := ok + 1; else res := res || 'FAIL rls plans; '; bad := bad + 1; end if;
  if (select count(*) from tasks where id = tid) = 1 then ok := ok + 1; else res := res || 'FAIL read; '; bad := bad + 1; end if;
  if (select count(*) from lead_log where task_id = tid) = 5 then ok := ok + 1; else res := res || 'FAIL log read; '; bad := bad + 1; end if;
  begin insert into lead_log(company_id, user_id, action) values (gen_random_uuid(), asad, 'x'); res := res || 'FAIL log insert; '; bad := bad + 1;
  exception when others then ok := ok + 1; end;
  reset role;
  raise exception 'RESULT ok=% bad=% %', ok, bad, res;
end $t$;
