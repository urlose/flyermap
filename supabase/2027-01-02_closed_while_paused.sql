-- 02.01.2027: a shift that an admin closed while the worker was on a pause goes on when the worker taps "Weiter" (Imangali, Chemnitz: 2 h of work
-- after the pause were on the GPS track but not in the hours). Every closing is recorded with the name of the admin.
-- Goes on: a pause pressed by hand up to 12 h, an automatic pause up to 2 h (a forgotten shift must not come back to life on the way home);
-- never while another shift of this worker runs. Otherwise the phone is told that the shift is closed.
-- Rollback: supabase/rollback/2027-01-02_closed_while_paused.down.sql
create or replace function public.lead_end_paused(p_route uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare r routes; tk tasks; tid uuid; who text;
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
  select coalesce(nullif(btrim(a.display_name), ''), a.email, 'Admin') into who from admins a where a.user_id = auth.uid() limit 1;
  update pause_log set info = coalesce(info, '{}') || jsonb_build_object('closed_paused', true, 'by', coalesce(who, 'Admin'), 'by_user', auth.uid(),
      'was_auto', coalesce(r.auto_paused, false) or coalesce((select (o.info->>'phone_auto')::boolean or o.kind = 'auto_pause_server' or o.at - o.paused_from >= interval '9 minutes'
        from pause_log o where o.route_id = r.id and o.kind in ('pause', 'auto_pause_server') order by o.id desc limit 1), false))
    where id = (select max(id) from pause_log where route_id = r.id and kind = 'end');
  perform public._lead_log(tid, 'end_paused', jsonb_build_object('worker', (select name from workers where id = r.worker_id), 'started', r.started_at, 'ended', r.paused_at, 'break_s', r.break_s));
end $function$;

-- the closing entry while the shift is still closed that way, else null
create or replace function public._closed_paused(p_route uuid) returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select l.info from routes r join lateral (select * from pause_log l where l.route_id = r.id and l.kind = 'end' order by l.id desc limit 1) l on true
  where r.id = p_route and r.ended_at is not null and r.ended_reason = 'manual' and (l.info->>'closed_paused')::boolean $function$;

create or replace function public.resume_route(p_token uuid, p_route_id uuid, p_at timestamptz default null) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare w workers; v_at timestamptz := least(coalesce(p_at, now()), now()); r routes; c jsonb;
begin w := _worker(p_token);
  select * into r from routes where id = p_route_id and worker_id = w.id for update;
  if r.ended_at is not null and r.ended_reason = 'manual' then
    c := _closed_paused(r.id);
    if c is not null and v_at > r.ended_at and v_at - r.ended_at <= (case when (c->>'was_auto')::boolean then interval '2 hours' else interval '12 hours' end)
       and not exists (select 1 from routes o where o.worker_id = w.id and o.id <> r.id and (o.ended_at is null or o.started_at > r.ended_at)) then
      -- back to the pause as it was; the pause is then ended below like any other
      update routes set paused_at = r.ended_at, ended_at = null, ended_reason = null where id = r.id;
      update pause_log set kind = 'reopened' where id = (select max(id) from pause_log where route_id = r.id and kind in ('pause', 'auto_pause_server')) and at >= now() - interval '1 second';
      update workers set active_route_id = r.id where id = w.id;
    end if;
  end if;
  update routes set break_s = break_s + greatest(0, extract(epoch from (least(v_at, coalesce(ended_at, v_at)) - greatest(paused_at, started_at)))::int),
    resumed_at = greatest(coalesce(resumed_at, started_at), least(v_at, coalesce(ended_at, v_at)), paused_at), paused_at = null, auto_paused = false
    where id = p_route_id and worker_id = w.id and paused_at is not null; end $function$;

-- still closed: the points are kept as a proof, the phone hears 'closed' and tells the worker (older apps ignore it)
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.push_points2(uuid,uuid,jsonb)'::regprocedure);
  if position('''closed''' in d) = 0 then
    n := replace(d, '  v_n := push_points(p_token, p_route_id, p_points);', '  v_n := push_points(p_token, p_route_id, p_points);' || chr(10) ||
      '  if r.ended_at is not null and r.ended_reason = ''manual'' and _closed_paused(r.id) is not null and exists (select 1 from jsonb_array_elements(p_points) e where (e->>''t'')::timestamptz > r.ended_at) then' || chr(10) ||
      '    return jsonb_build_object(''state'', ''closed'', ''n'', v_n, ''ended_at'', r.ended_at); end if;');
    if n = d then raise exception 'push_points2: line not found'; end if; execute n;
  end if;
  -- the list of pauses also says who closed a shift during a pause
  d := pg_get_functiondef('public.route_pauses(uuid[])'::regprocedure);
  if position('''closed''' in d) = 0 then
    n := replace(d, '      ''running'', coalesce(', '      ''closed'', coalesce((select jsonb_agg(jsonb_build_object(''route'', l.route_id, ''at'', l.at, ''by'', l.info->>''by'') order by l.id) from pause_log l join r on r.id = l.route_id where l.kind = ''end'' and (l.info->>''closed_paused'')::boolean), ''[]''),' || chr(10) || '      ''running'', coalesce(');
    if n = d then raise exception 'route_pauses: line not found'; end if; execute n;
  end if;
end $$;
revoke all on function public._closed_paused(uuid) from public, anon, authenticated;
