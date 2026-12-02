-- 01.12.2026: merge_plans keeps the zones of checkpoints (skipped entries with seg/pl, see worker/src/nav.js segOk):
-- entries of the first route get the new path length, entries of the second route are moved by n (its path follows after n points).
-- Entries without seg or with an outdated pl stay as they are (they work by their points).
create or replace function public.merge_plans(p_keep uuid, p_other uuid, p_days_left integer default null::integer)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
-- one worker on two routes of an order: the second route is appended to the first (a jump between them),
-- its days follow, its sessions and progress move along; the second route disappears
declare a task_plans; b task_plans; n int; nb int; nn int; v_path jsonb; v_days jsonb; v_steps jsonb; v_sk jsonb;
begin
  select * into a from task_plans where id = p_keep; select * into b from task_plans where id = p_other;
  if a.id is null or b.id is null or a.id = b.id or a.task_id <> b.task_id then raise exception 'bad_plans'; end if;
  if not exists(select 1 from tasks t where t.id = a.task_id and t.company_id = public.my_company_rw()) and not is_master() then raise exception 'not_allowed'; end if;
  n := jsonb_array_length(a.path); nb := jsonb_array_length(b.path);
  v_path := a.path || jsonb_build_array(jsonb_build_array(b.path->0->0, b.path->0->1, 1)) || (select coalesce(jsonb_agg(e order by i), '[]') from jsonb_array_elements(b.path) with ordinality x(e, i) where i > 1);
  nn := jsonb_array_length(v_path);
  v_days := coalesce(nullif(a.days, 'null'), jsonb_build_array(jsonb_build_object('i0', 0, 'i1', n - 1, 'minutes', a.minutes, 'length_m', a.length_m, 'street_m', a.street_m, 'mailboxes', a.mailboxes)))
    || (select coalesce(jsonb_agg(d || jsonb_build_object('i0', (d->>'i0')::int + n, 'i1', (d->>'i1')::int + n) order by i), '[]')
        from jsonb_array_elements(coalesce(nullif(b.days, 'null'), jsonb_build_array(jsonb_build_object('i0', 0, 'i1', jsonb_array_length(b.path) - 1, 'minutes', b.minutes, 'length_m', b.length_m, 'street_m', b.street_m, 'mailboxes', b.mailboxes)))) with ordinality x(d, i));
  v_steps := coalesce(a.steps, '[]') || (select coalesce(jsonb_agg(jsonb_set(s, '{0}', to_jsonb((s->>0)::int + n)) order by i), '[]') from jsonb_array_elements(coalesce(b.steps, '[]')) with ordinality x(s, i));
  v_sk := (select coalesce(jsonb_agg(case when jsonb_typeof(x->'seg') = 'array' and (x->>'pl')::int = n then x || jsonb_build_object('pl', nn) else x end order by i), '[]')
             from jsonb_array_elements(coalesce(nullif(a.skipped, 'null'), '[]')) with ordinality e(x, i))
       || (select coalesce(jsonb_agg(case when jsonb_typeof(x->'seg') = 'array' and (x->>'pl')::int = nb
                 then x || jsonb_build_object('pl', nn, 'seg', jsonb_build_array((x->'seg'->>0)::numeric + n, (x->'seg'->>1)::numeric + n)) else x end order by i), '[]')
             from jsonb_array_elements(coalesce(nullif(b.skipped, 'null'), '[]')) with ordinality e(x, i));
  update task_plans set path = v_path, days = v_days, steps = v_steps,
    boxes = coalesce(a.boxes, '[]') || coalesce(b.boxes, '[]'), skipped = v_sk,
    length_m = coalesce(a.length_m, 0) + coalesce(b.length_m, 0), street_m = coalesce(a.street_m, 0) + coalesce(b.street_m, 0),
    mailboxes = coalesce(a.mailboxes, 0) + coalesce(b.mailboxes, 0), minutes = coalesce(a.minutes, 0) + coalesce(b.minutes, 0),
    status = 'offered', work_dates = '[]', accepted_at = null, days_left = p_days_left
    where id = a.id;
  update routes set plan_id = a.id where plan_id = b.id;
  delete from task_plans where id = b.id;
  return a.id;
end $function$;
