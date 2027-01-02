-- back to 2027-01-02_pause_list.sql; the additions in push_points2 / route_pauses do nothing any more once _closed_paused always answers null
create or replace function public._closed_paused(p_route uuid) returns jsonb language sql stable as $$ select null::jsonb $$;
create or replace function public.resume_route(p_token uuid, p_route_id uuid, p_at timestamptz default null) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare w workers; v_at timestamptz := least(coalesce(p_at, now()), now());
begin w := _worker(p_token);
  update routes set break_s = break_s + greatest(0, extract(epoch from (least(v_at, coalesce(ended_at, v_at)) - greatest(paused_at, started_at)))::int),
    resumed_at = greatest(coalesce(resumed_at, started_at), least(v_at, coalesce(ended_at, v_at)), paused_at), paused_at = null, auto_paused = false
    where id = p_route_id and worker_id = w.id and paused_at is not null; end $function$;
