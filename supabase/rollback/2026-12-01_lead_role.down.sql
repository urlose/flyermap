-- Rollback of 2026-12-01_lead_role.sql: team leads become coordinators, functions and log go, the old help_resolve and
-- coord_assign_plan come back (from 2026-11-17_coordinator_role.sql and the production definition of help_resolve).
begin;
update public.admins set role = 'coordinator' where role = 'lead';
update public.admin_phone_invites set role = 'coordinator' where role = 'lead';
drop function if exists public.lead_assign_plan(uuid, uuid, integer, text, text);
drop function if exists public.lead_late(uuid, boolean, text, text);
drop function if exists public.lead_end_paused(uuid);
drop function if exists public.lead_cp(uuid, jsonb, jsonb, text);
drop function if exists public._lead_log(uuid, text, jsonb);
drop function if exists public._lead_task(uuid, boolean);
drop table if exists public.lead_log;
alter table public.tasks drop column if exists lead_at;
alter table public.tasks drop column if exists lead_id;
alter table public.admins drop constraint if exists admins_role_chk;
alter table public.admins add constraint admins_role_chk check (role in ('admin', 'coordinator'));
alter table public.admin_phone_invites drop constraint if exists admin_phone_invites_role_chk;
alter table public.admin_phone_invites add constraint admin_phone_invites_role_chk check (role in ('admin', 'coordinator'));
create or replace function public.help_resolve(p_id uuid, p_answer text, p_title text default null::text)
returns void language plpgsql security definer set search_path to 'public' as $f$
declare h help_requests; co uuid := public.my_company();
begin
  if co is null then raise exception 'not_admin'; end if;
  select * into h from help_requests where id = p_id and company_id = co;
  if not found then raise exception 'not_found'; end if;
  update help_requests set status = 'done', answer = nullif(trim(coalesce(p_answer, '')), ''), answered_at = now(), answered_by = auth.uid() where id = p_id;
  if nullif(trim(coalesce(p_answer, '')), '') is not null then
    begin
      insert into notifications(worker_id, kind, title, body, task_id, plan_id) values (h.worker_id, 'help', coalesce(p_title, 'Antwort auf deine Meldung'), trim(p_answer), h.task_id, h.plan_id);
    exception when others then null;
    end;
  end if;
end $f$;
-- coord_assign_plan and set_admin_role: run sections 2 (set_admin_role, coord_assign_plan) of 2026-11-17_coordinator_role.sql again
commit;
