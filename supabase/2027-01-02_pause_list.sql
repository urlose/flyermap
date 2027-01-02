-- 02.01.2027: list of pauses (order page, worker page), an admin can give a single pause back (and take that back), workers can say why they pause.
-- The recorded times and routes.break_s stay as they are: a returned pause is an entry in time_adjustments (who, when, why) plus adj_s.
-- Rollback: supabase/rollback/2027-01-02_pause_list.down.sql
alter table public.pause_log add column if not exists reason text;   -- chosen by the worker: food, way, flyers, phone, work, other
alter table public.time_adjustments add column if not exists pause_log_id bigint, add column if not exists seconds int;
create index if not exists pause_log_route_idx on public.pause_log(route_id, id);

-- the worker's reason for the pause that began at p_at (sent after the pause itself); 'auto' = paused by the phone because nobody moved
create or replace function public.pause_reason(p_token uuid, p_route_id uuid, p_at timestamptz, p_reason text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare w workers; v_id bigint;
begin
  w := _worker(p_token);
  if p_reason is null or p_reason not in ('food', 'way', 'flyers', 'phone', 'work', 'other', 'auto') then return; end if;
  select l.id into v_id from pause_log l join routes r on r.id = l.route_id where l.route_id = p_route_id and r.worker_id = w.id
    and l.kind in ('pause', 'auto_pause_server') and l.paused_from <= coalesce(p_at, now()) + interval '2 minutes' order by l.id desc limit 1;
  if v_id is null then return; end if;
  if p_reason = 'auto' then update pause_log set info = coalesce(info, '{}') || '{"phone_auto": true}' where id = v_id;
  else update pause_log set reason = p_reason where id = v_id; end if;
end $function$;

-- seconds of pauses already given back for a shift (also corrections typed by hand with "Pause" in the reason)
create or replace function public._pause_returned(p_route uuid) returns int language sql stable security definer set search_path to 'public' as $function$
  select coalesce(sum(coalesce(seconds, minutes * 60)), 0)::int from time_adjustments where route_id = p_route and (pause_log_id is not null or reason ilike '%paus%') $function$;

create or replace function public.route_pauses(p_routes uuid[]) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare v_co uuid := my_company(); v_master boolean := exists (select 1 from platform_admins p where p.user_id = auth.uid());
begin
  if v_co is null and not v_master then raise exception 'not_admin'; end if;
  return (with r as (select * from routes where id = any(p_routes[1:500]) and (company_id = v_co or v_master)),
    c as (select l.id, l.route_id, l.kind, l.at, l.added_s, l.paused_from from pause_log l join r on r.id = l.route_id where l.added_s > 0 and l.kind in ('resume', 'end', 'break_edit')),
    x as (select c.*, o.kind okind, o.at oat, o.reason, o.info oinfo from c left join lateral (select * from pause_log o where o.route_id = c.route_id and o.id < c.id and o.kind in ('pause', 'auto_pause_server') order by o.id desc limit 1) o on c.kind <> 'break_edit'),
    y as (select x.id, x.route_id, case when x.kind = 'break_edit' then null else x.paused_from end f, x.added_s s, x.reason,
        case when x.kind = 'break_edit' then 'late' when x.okind = 'auto_pause_server' then 'auto' when (x.oinfo->>'phone_auto')::boolean then 'auto' when x.oat - x.paused_from >= interval '9 minutes' then 'unsure' else 'button' end how from x),
    a as (select distinct on (pause_log_id) pause_log_id, minutes > 0 back, by_name, created_at, reason from time_adjustments where pause_log_id is not null and route_id in (select id from r) order by pause_log_id, id desc)
    select jsonb_build_object(
      'pauses', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'route', y.route_id, 'from', y.f, 's', y.s, 'how', y.how, 'why', y.reason,
          'back', coalesce(a.back, false), 'by', a.by_name, 'at', a.created_at, 'note', a.reason) order by coalesce(y.f, now()), y.id) from y left join a on a.pause_log_id = y.id), '[]'),
      'running', coalesce((select jsonb_agg(jsonb_build_object('route', r.id, 'from', r.paused_at, 'how', case when r.auto_paused or (o.info->>'phone_auto')::boolean then 'auto' else 'button' end, 'why', o.reason))
          from r left join lateral (select * from pause_log o where o.route_id = r.id and o.kind in ('pause', 'auto_pause_server') order by o.id desc limit 1) o on true where r.paused_at is not null and r.ended_at is null), '[]'),
      'routes', coalesce((select jsonb_agg(jsonb_build_object('route', r.id, 'break_s', r.break_s, 'returned', _pause_returned(r.id))) from r), '[]')));
end $function$;

-- give one pause back to the working time (p_undo: take it off again). Full admins only; never more than was taken off for this shift
create or replace function public.admin_return_pause(p_pause bigint, p_reason text, p_undo boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare l pause_log; r routes; who text; v_back int; v_s int; row time_adjustments; v_span text;
begin
  select * into l from pause_log where id = p_pause and added_s > 0 and kind in ('resume', 'end', 'break_edit');
  if l.id is null then raise exception 'not_found'; end if;
  select * into r from routes where id = l.route_id for update;
  if r.id is null then raise exception 'not_found'; end if;
  if not (my_company_rw() is not distinct from r.company_id and my_company_rw() is not null or exists (select 1 from platform_admins p where p.user_id = auth.uid())) then raise exception 'not_allowed'; end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  select coalesce(sum(seconds), 0) into v_back from time_adjustments where pause_log_id = l.id;
  if p_undo then
    if v_back <= 0 then raise exception 'not_returned'; end if; v_s := -v_back;
    if extract(epoch from coalesce(r.ended_at, now()) - r.started_at) - coalesce(r.break_s, 0) + coalesce(r.adj_s, 0) + v_s < 0 then raise exception 'below_zero'; end if;
  else
    if v_back > 0 then raise exception 'already_returned'; end if;
    v_s := least(l.added_s, coalesce(r.break_s, 0) - _pause_returned(r.id));
    if v_s < 1 then raise exception 'already_returned'; end if;
  end if;
  v_span := case when l.kind = 'break_edit' or l.paused_from is null then '' else ' ' || to_char(l.paused_from at time zone 'Europe/Berlin', 'HH24:MI') || '–' || to_char((l.paused_from + make_interval(secs => l.added_s)) at time zone 'Europe/Berlin', 'HH24:MI') end;
  select coalesce(nullif(btrim(a.display_name), ''), a.email, 'Admin') into who from admins a where a.user_id = auth.uid() limit 1;
  perform set_config('flyermap.adj_ok', '1', true);
  update routes set adj_s = coalesce(adj_s, 0) + v_s where id = r.id;
  perform set_config('flyermap.adj_ok', '', true);
  insert into time_adjustments(route_id, worker_id, company_id, minutes, seconds, pause_log_id, reason, by_user, by_name)
    values (r.id, r.worker_id, r.company_id, sign(v_s) * greatest(1, round(abs(v_s) / 60.0)), v_s, l.id,
      'Pause' || v_span || case when p_undo then ' wieder abgezogen: ' else ' zurückgegeben: ' end || btrim(left(p_reason, 400)), auth.uid(), coalesce(who, 'Admin')) returning * into row;
  return to_jsonb(row);
end $function$;
revoke all on function public._pause_returned(uuid) from public, anon, authenticated;
revoke all on function public.route_pauses(uuid[]), public.admin_return_pause(bigint, text, boolean) from public, anon;
grant execute on function public.route_pauses(uuid[]), public.admin_return_pause(bigint, text, boolean) to authenticated;
grant execute on function public.pause_reason(uuid, uuid, timestamptz, text) to anon, authenticated;
