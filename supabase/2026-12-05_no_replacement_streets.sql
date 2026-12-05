-- 05.12.2026: no replacement streets any more (Asad). A reported piece (closed / no mailboxes / no access) is only marked as reported
-- (orange, the admin decides); nothing is added to the route. Server side, so it holds for every app version:
-- plan_reserve gives an empty reserve (the app then puts nothing in), replace_piece ignores p_take / p_path.
create or replace function public.plan_reserve(p_token uuid, p_plan_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare w workers;
begin
  w := _worker(p_token);
  perform 1 from task_plans where id = p_plan_id and worker_id = w.id;
  if not found then raise exception 'plan_not_found'; end if;
  return '[]'::jsonb;   -- replacement streets switched off (05.12.2026)
end $function$;

create or replace function public.replace_piece(p_token uuid, p_plan_id uuid, p_pts jsonb, p_reason text, p_take integer[], p_path jsonb, p_days jsonb, p_steps jsonb default null::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare w workers; pl task_plans; why text := left(coalesce(nullif(btrim(p_reason), ''), 'other'), 40);
begin
  w := _worker(p_token);
  select * into pl from task_plans where id = p_plan_id and worker_id = w.id for update;
  if not found then raise exception 'plan_not_found'; end if;
  if jsonb_typeof(p_pts) <> 'array' or jsonb_array_length(p_pts) < 2 or jsonb_array_length(p_pts) > 400 then raise exception 'bad_points'; end if;
  if jsonb_array_length(pl.skipped) >= 200 then raise exception 'too_many'; end if;
  update task_plans set skipped = skipped || jsonb_build_array(jsonb_build_object('pts', p_pts, 'at', now(), 'by', w.name, 'why', why, 'rep', true)) where id = pl.id;
  return jsonb_build_object('ok', true, 'added', 0);   -- replacement streets switched off (05.12.2026): p_take / p_path are ignored
end $function$;

-- 05.12.2026 (later): reported pieces are accepted at once (ok = true, auto = true) – the admin no longer has to decide each one;
-- "Zurück in die Route" on the route map still puts a piece back. Applied live as migration auto_accept_reported_pieces
-- (replace_piece adds 'ok', true, 'ok_at', now(), 'auto', true; waiting reports in open orders were accepted the same way).
