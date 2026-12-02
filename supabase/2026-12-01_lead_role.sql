-- Role "Teamleiter" (lead, 01.12.2026, Asad): an admin account that sees everything like an admin, but changes only
-- through the functions below, and only in "his" orders. An order becomes his when he puts a distributor on a route
-- (tasks.lead_id). In his orders he may: assign distributors (any of the firm), approve or send back dates after the deadline,
-- end a shift that stayed on pause, close / reopen checkpoints, answer help reports. No creating, deleting or changing of
-- orders and routes (the table rules keep writing for full admins, my_company_rw()). Every action goes into lead_log.
-- Rollback: supabase/rollback/2026-12-01_lead_role.down.sql
begin;

-- 1. data
alter table public.admins drop constraint if exists admins_role_chk;
alter table public.admins add constraint admins_role_chk check (role in ('admin', 'coordinator', 'lead'));
alter table public.admin_phone_invites drop constraint if exists admin_phone_invites_role_chk;
alter table public.admin_phone_invites add constraint admin_phone_invites_role_chk check (role in ('admin', 'coordinator', 'lead'));
alter table public.tasks add column if not exists lead_id uuid references auth.users(id) on delete set null;
alter table public.tasks add column if not exists lead_at timestamptz;

create table if not exists public.lead_log (
  id bigserial primary key,
  company_id uuid not null,
  task_id uuid references public.tasks(id) on delete cascade,
  user_id uuid not null,
  action text not null,
  info jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
create index if not exists lead_log_task_idx on public.lead_log (task_id, at desc);
create index if not exists lead_log_user_idx on public.lead_log (user_id, at desc);
alter table public.lead_log enable row level security;
drop policy if exists lead_log_read on public.lead_log;
create policy lead_log_read on public.lead_log for select to authenticated using (company_id = (select public.my_company()));
revoke insert, update, delete on public.lead_log from anon, authenticated;

-- 2. helpers
-- the order, when the caller may act in it: full admins always (own firm), leads only in their orders (or, when claim, in a free one)
create or replace function public._lead_task(p_task uuid, p_claim boolean default false)
returns public.tasks language plpgsql security definer set search_path to 'public' as $f$
declare co uuid := public.my_company(); r text := public.my_role(); tk tasks;
begin
  if co is null or r not in ('admin', 'lead') then raise exception 'not_allowed'; end if;
  select * into tk from tasks where id = p_task for update;
  if tk.id is null or tk.company_id is distinct from co then raise exception 'not_found'; end if;
  if r = 'lead' then
    if tk.lead_id is not null and tk.lead_id <> auth.uid() then raise exception 'other_lead'; end if;
    if tk.lead_id is null and not p_claim then raise exception 'not_your_task'; end if;
  end if;
  return tk;
end $f$;

create or replace function public._lead_log(p_task uuid, p_action text, p_info jsonb)
returns void language plpgsql security definer set search_path to 'public' as $f$
begin
  if public.my_role() = 'lead' then
    insert into lead_log(company_id, task_id, user_id, action, info) values (public.my_company(), p_task, auth.uid(), p_action, coalesce(p_info, '{}'::jsonb));
  end if;
end $f$;

-- 3. assign a distributor to a route (or take him off: p_worker null). Free, declined, offered or accepted routes; not while a
-- shift on that route is running. A lead's first assignment makes the order his.
create or replace function public.lead_assign_plan(p_plan uuid, p_worker uuid, p_days_left integer default null, p_title text default null, p_body text default null)
returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare p task_plans; tk tasks; prev uuid; wname text; pname text;
begin
  select * into p from task_plans where id = p_plan for update;
  if p.id is null then raise exception 'not_found'; end if;
  tk := public._lead_task(p.task_id, p_worker is not null);
  if tk.status <> 'open' or tk.merged_into is not null then raise exception 'task_not_open'; end if;
  if p_worker is not null and not exists(select 1 from workers where id = p_worker and company_id = tk.company_id) then raise exception 'worker_not_found'; end if;
  if exists(select 1 from routes where plan_id = p_plan and ended_at is null) then raise exception 'plan_running'; end if;
  if p.worker_id is not distinct from p_worker and p.status <> 'declined' then return p_plan; end if;
  prev := p.worker_id;
  update task_plans set worker_id = p_worker, status = 'offered', work_dates = '[]', accepted_at = null, committed_terms = null,
    days_left = case when p_days_left between 1 and 60 then p_days_left end
  where id = p_plan;
  if prev is not null and prev is distinct from p_worker and not exists(select 1 from task_plans where task_id = p.task_id and worker_id = prev) then
    delete from task_workers where task_id = p.task_id and worker_id = prev;
  end if;
  if p_worker is not null then
    insert into task_workers(task_id, worker_id) values (p.task_id, p_worker) on conflict do nothing;
    insert into notifications(worker_id, kind, title, body, task_id, plan_id)
      values (p_worker, 'assigned', coalesce(nullif(left(btrim(coalesce(p_title, '')), 200), ''), 'Neuer Auftrag: ' || tk.title), nullif(left(btrim(coalesce(p_body, '')), 1000), ''), p.task_id, p_plan);
  end if;
  if public.my_role() = 'lead' and tk.lead_id is null then update tasks set lead_id = auth.uid(), lead_at = now() where id = tk.id; end if;
  select name into wname from workers where id = p_worker; select name into pname from workers where id = prev;
  perform public._lead_log(p.task_id, case when p_worker is null then 'unassign' else 'assign' end,
    jsonb_build_object('plan', p.idx + 1, 'worker', wname, 'prev', pname));
  return p_plan;
end $f$;

-- 4. dates after the deadline: approve, or send the route back to the distributor to pick other dates
create or replace function public.lead_late(p_plan uuid, p_ok boolean, p_title text default null, p_body text default null)
returns void language plpgsql security definer set search_path to 'public' as $f$
declare p task_plans; tk tasks;
begin
  select * into p from task_plans where id = p_plan for update;
  if p.id is null then raise exception 'not_found'; end if;
  tk := public._lead_task(p.task_id);
  if p_ok then update task_plans set late_ok = true where id = p_plan;
  else
    update task_plans set status = 'offered', work_dates = '[]', accepted_at = null where id = p_plan;
    if p.worker_id is not null then
      insert into notifications(worker_id, kind, title, body, task_id, plan_id)
        values (p.worker_id, 'assigned', coalesce(nullif(left(btrim(coalesce(p_title, '')), 200), ''), 'Bitte andere Tage wählen: ' || tk.title), nullif(left(btrim(coalesce(p_body, '')), 1000), ''), p.task_id, p_plan);
    end if;
  end if;
  perform public._lead_log(p.task_id, case when p_ok then 'late_ok' else 'late_no' end,
    jsonb_build_object('plan', p.idx + 1, 'worker', (select name from workers where id = p.worker_id), 'dates', p.work_dates));
end $f$;

-- 5. a shift that stayed on pause: ended at the moment the pause began (the idle time is not counted)
create or replace function public.lead_end_paused(p_route uuid)
returns void language plpgsql security definer set search_path to 'public' as $f$
declare r routes; tk tasks; tid uuid;
begin
  select * into r from routes where id = p_route for update;
  if r.id is null then raise exception 'not_found'; end if;
  tid := coalesce(r.task_id, (select task_id from task_plans where id = r.plan_id));
  if tid is null then raise exception 'no_task'; end if;
  tk := public._lead_task(tid);
  if r.ended_at is not null then raise exception 'already_ended'; end if;
  if r.paused_at is null then raise exception 'not_paused'; end if;
  update routes set ended_at = paused_at, ended_reason = 'manual', paused_at = null, auto_paused = false where id = p_route;
  update workers set active_route_id = null where id = r.worker_id and active_route_id = p_route;
  perform public._lead_log(tid, 'end_paused', jsonb_build_object('worker', (select name from workers where id = r.worker_id),
    'started', r.started_at, 'ended', r.paused_at, 'break_s', r.break_s));
end $f$;

-- 6. checkpoints: close (entries "Erledigt" with the zone of the checkpoint) or open again (only "Erledigt" entries, by their time stamp).
-- Removing checkpoints (fewer flyers) stays with the full admins.
create or replace function public.lead_cp(p_plan uuid, p_add jsonb default '[]'::jsonb, p_open_at jsonb default '[]'::jsonb, p_cp text default null)
returns void language plpgsql security definer set search_path to 'public' as $f$
declare p task_plans; tk tasks; who text; add_ jsonb := '[]'::jsonb; x jsonb; sk jsonb; n_open int := 0;
begin
  select * into p from task_plans where id = p_plan for update;
  if p.id is null then raise exception 'not_found'; end if;
  tk := public._lead_task(p.task_id);
  who := case when public.my_role() = 'lead' then 'Teamleiter: ' || coalesce((select display_name from admins where user_id = auth.uid()), '') else 'Admin' end;
  if jsonb_typeof(p_add) = 'array' then
    if jsonb_array_length(p_add) > 20 then raise exception 'too_many'; end if;
    for x in select * from jsonb_array_elements(p_add) loop
      if jsonb_typeof(x->'pts') <> 'array' or jsonb_array_length(x->'pts') < 2 or jsonb_array_length(x->'pts') > 3000 then raise exception 'bad_entry'; end if;
      add_ := add_ || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('at', now(), 'by', who, 'why', 'Erledigt', 'cp', left(coalesce(x->>'cp', p_cp, ''), 20),
        'pts', x->'pts', 'seg', case when jsonb_typeof(x->'seg') = 'array' then x->'seg' end, 'pl', case when jsonb_typeof(x->'pl') = 'number' then x->'pl' end)));
    end loop;
  end if;
  sk := coalesce(nullif(p.skipped::jsonb, 'null'), '[]'::jsonb);
  if jsonb_typeof(p_open_at) = 'array' and jsonb_array_length(p_open_at) > 0 then
    select count(*) into n_open from jsonb_array_elements(sk) e(v) where e.v->>'why' = 'Erledigt' and not coalesce((e.v->>'removed')::boolean, false) and p_open_at ? (e.v->>'at');
    sk := coalesce((select jsonb_agg(e.v order by i) from jsonb_array_elements(sk) with ordinality e(v, i)
      where not (e.v->>'why' = 'Erledigt' and not coalesce((e.v->>'removed')::boolean, false) and p_open_at ? (e.v->>'at'))), '[]'::jsonb);
  end if;
  update task_plans set skipped = sk || add_ where id = p_plan;
  if jsonb_array_length(add_) > 0 then perform public._lead_log(p.task_id, 'cp_close', jsonb_build_object('plan', p.idx + 1, 'cp', coalesce(p_cp, add_->0->>'cp'), 'pieces', jsonb_array_length(add_))); end if;
  if n_open > 0 then perform public._lead_log(p.task_id, 'cp_open', jsonb_build_object('plan', p.idx + 1, 'cp', p_cp, 'pieces', n_open)); end if;
end $f$;

-- 7. help reports: a lead answers only the reports of his orders
create or replace function public.help_resolve(p_id uuid, p_answer text, p_title text default null::text)
returns void language plpgsql security definer set search_path to 'public' as $f$
declare h help_requests; co uuid := public.my_company();
begin
  if co is null then raise exception 'not_admin'; end if;
  select * into h from help_requests where id = p_id and company_id = co;
  if not found then raise exception 'not_found'; end if;
  if public.my_role() = 'lead' and not exists(select 1 from tasks where id = h.task_id and lead_id = auth.uid()) then raise exception 'not_your_task'; end if;
  update help_requests set status = 'done', answer = nullif(trim(coalesce(p_answer, '')), ''), answered_at = now(), answered_by = auth.uid() where id = p_id;
  if nullif(trim(coalesce(p_answer, '')), '') is not null then
    begin
      insert into notifications(worker_id, kind, title, body, task_id, plan_id) values (h.worker_id, 'help', coalesce(p_title, 'Antwort auf deine Meldung'), trim(p_answer), h.task_id, h.plan_id);
    exception when others then null;
    end;
  end if;
  perform public._lead_log(h.task_id, 'help', jsonb_build_object('worker', (select name from workers where id = h.worker_id), 'answer', left(coalesce(p_answer, ''), 300)));
end $f$;

-- 8. the coordinator's assignment stays for coordinators and admins; leads use lead_assign_plan (claim + log)
create or replace function public.coord_assign_plan(p_plan uuid, p_worker uuid, p_days_left integer default null, p_title text default null, p_body text default null)
returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare co uuid := public.my_company(); p task_plans; tk tasks; prev uuid;
begin
  if co is null then raise exception 'not_admin'; end if;
  if public.my_role() = 'lead' then return public.lead_assign_plan(p_plan, p_worker, p_days_left, p_title, p_body); end if;
  select * into p from task_plans where id = p_plan for update;
  select * into tk from tasks where id = p.task_id;
  if p.id is null or tk.company_id is distinct from co then raise exception 'not_found'; end if;
  if tk.status <> 'open' or tk.merged_into is not null then raise exception 'task_not_open'; end if;
  if p.worker_id is not null and p.status <> 'declined' then raise exception 'plan_not_free'; end if;
  if not exists(select 1 from workers where id = p_worker and company_id = co) then raise exception 'worker_not_found'; end if;
  prev := p.worker_id;
  update task_plans set worker_id = p_worker, status = 'offered', work_dates = '[]', accepted_at = null, committed_terms = null,
    days_left = case when p_days_left between 1 and 60 then p_days_left end
  where id = p_plan;
  if prev is not null and prev <> p_worker and not exists(select 1 from task_plans where task_id = p.task_id and worker_id = prev) then
    delete from task_workers where task_id = p.task_id and worker_id = prev;
  end if;
  insert into task_workers(task_id, worker_id) values (p.task_id, p_worker) on conflict do nothing;
  insert into notifications(worker_id, kind, title, body, task_id, plan_id)
    values (p_worker, 'assigned', coalesce(nullif(left(btrim(coalesce(p_title, '')), 200), ''), 'Neuer Auftrag: ' || tk.title), nullif(left(btrim(coalesce(p_body, '')), 1000), ''), p.task_id, p_plan);
  return p_plan;
end $f$;

-- 9. roles: full admins set "lead" too; the last full admin stays
create or replace function public.set_admin_role(p_user uuid, p_role text, p_name text default null)
returns void language plpgsql security definer set search_path to 'public' as $f$
declare co uuid := public.my_company_rw();
begin
  if co is null then raise exception 'not_admin'; end if;
  if p_role not in ('admin', 'coordinator', 'lead') then raise exception 'bad_role'; end if;
  if not exists(select 1 from admins where user_id = p_user and company_id = co) then raise exception 'not_found'; end if;
  if p_role <> 'admin' and not exists(select 1 from admins where company_id = co and role = 'admin' and user_id <> p_user) then raise exception 'last_admin'; end if;
  update admins set role = p_role, display_name = coalesce(nullif(left(btrim(coalesce(p_name, '')), 60), ''), display_name) where user_id = p_user and company_id = co;
end $f$;

revoke all on function public._lead_task(uuid, boolean) from public, anon, authenticated;
revoke all on function public._lead_log(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.lead_assign_plan(uuid, uuid, integer, text, text) from public, anon;
revoke all on function public.lead_late(uuid, boolean, text, text) from public, anon;
revoke all on function public.lead_end_paused(uuid) from public, anon;
revoke all on function public.lead_cp(uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.lead_assign_plan(uuid, uuid, integer, text, text), public.lead_late(uuid, boolean, text, text),
  public.lead_end_paused(uuid), public.lead_cp(uuid, jsonb, jsonb, text) to authenticated;

commit;
