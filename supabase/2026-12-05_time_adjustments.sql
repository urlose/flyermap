-- 05.12.2026: corrections of working time are made in the app only – who, when, how much, why.
-- The test entries made by hand in admin_manual_log are removed (Asad: "test is over").
delete from public.admin_manual_log;

create table if not exists public.time_adjustments (
  id bigserial primary key,
  route_id uuid not null references public.routes(id) on delete cascade,
  worker_id uuid not null,
  company_id uuid,
  minutes int not null check (minutes <> 0 and abs(minutes) <= 1440),
  reason text not null check (length(btrim(reason)) >= 3),
  by_user uuid,
  by_name text,
  created_at timestamptz not null default now()
);
create index if not exists time_adjustments_route_idx on public.time_adjustments(route_id);
create index if not exists time_adjustments_worker_idx on public.time_adjustments(worker_id, created_at desc);
alter table public.time_adjustments enable row level security;
drop policy if exists time_adjustments_read on public.time_adjustments;
create policy time_adjustments_read on public.time_adjustments for select to authenticated
  using (company_id = public.my_company() or exists (select 1 from public.platform_admins p where p.user_id = auth.uid()));
-- no insert/update/delete policies: changes only through admin_adjust_time (one transaction: the hours and the entry)

create or replace function public.admin_adjust_time(p_route uuid, p_minutes int, p_reason text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare r routes; who text; row time_adjustments; net_s numeric;
begin
  select * into r from routes where id = p_route for update;
  if r.id is null then raise exception 'not_found'; end if;
  if not (public.my_company_rw() is not distinct from r.company_id and public.my_company_rw() is not null
          or exists (select 1 from platform_admins p where p.user_id = auth.uid())) then raise exception 'not_allowed'; end if;
  if p_minutes is null or p_minutes = 0 or abs(p_minutes) > 1440 then raise exception 'bad_minutes'; end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  -- the working time of the shift may not go below zero
  net_s := extract(epoch from (coalesce(r.ended_at, now()) - r.started_at)) - coalesce(r.break_s, 0) + coalesce(r.adj_s, 0) + p_minutes * 60;
  if net_s < 0 then raise exception 'below_zero'; end if;
  select coalesce(nullif(btrim(a.display_name), ''), a.email, 'Admin') into who from admins a where a.user_id = auth.uid() limit 1;
  update routes set adj_s = coalesce(adj_s, 0) + p_minutes * 60 where id = r.id;
  insert into time_adjustments(route_id, worker_id, company_id, minutes, reason, by_user, by_name)
    values (r.id, r.worker_id, r.company_id, p_minutes, btrim(left(p_reason, 500)), auth.uid(), coalesce(who, 'Admin'))
    returning * into row;
  return to_jsonb(row);
end $function$;
revoke all on function public.admin_adjust_time(uuid, int, text) from public, anon;
grant execute on function public.admin_adjust_time(uuid, int, text) to authenticated;

-- later the same day (live migration hours_only_via_correction): hours ONLY through admin_adjust_time.
-- Trigger routes_hours_guard: adj_s may change only with the flag flyermap.adj_ok = '1' that admin_adjust_time sets for its own
-- update (also blocks direct SQL); started_at / ended_at / break_s / paused_at / together_s may not be changed by a direct table
-- update from the app (roles authenticated/anon) – the recording functions (start/pause/resume/end_route, push_points…) run as owner.
create or replace function public._routes_hours_guard() returns trigger language plpgsql as $$
begin
  if new.adj_s is distinct from old.adj_s and coalesce(current_setting('flyermap.adj_ok', true), '') <> '1' then
    raise exception 'hours_only_via_correction' using hint = 'Arbeitszeit nur über „Arbeitszeit korrigieren“ (admin_adjust_time) ändern';
  end if;
  if current_user in ('authenticated', 'anon') and (new.started_at is distinct from old.started_at or new.ended_at is distinct from old.ended_at
     or new.break_s is distinct from old.break_s or new.paused_at is distinct from old.paused_at or new.together_s is distinct from old.together_s) then
    raise exception 'hours_only_via_correction' using hint = 'Arbeitszeit nur über „Arbeitszeit korrigieren“ ändern';
  end if;
  return new;
end $$;
drop trigger if exists routes_hours_guard on public.routes;
create trigger routes_hours_guard before update on public.routes for each row execute function public._routes_hours_guard();
-- admin_adjust_time: perform set_config('flyermap.adj_ok', '1', true) before its update of adj_s, reset afterwards.
