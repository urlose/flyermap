-- Colleagues on the map (14.12.2026, Asad): a worker sees where the other workers of the SAME order are right now.
-- Only orders the worker is part of (like colleague_plans), only colleagues whose shift is running and whose last point is
-- at most 15 minutes old, only that last point (no track) and the first name. Nothing is written.
create or replace function public.team_positions(p_token uuid, p_task_id uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare w workers;
begin
  w := _worker(p_token);
  if not exists(select 1 from task_workers tw join tasks t on t.id = tw.task_id where tw.task_id = p_task_id and tw.worker_id = w.id and t.company_id = w.company_id and t.status = 'open') then
    raise exception 'task_not_found';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('who', split_part(coalesce(ow.name, ''), ' ', 1), 'color', p.color,
           'lat', round(lp.lat::numeric, 6), 'lng', round(lp.lng::numeric, 6), 'age_s', round(extract(epoch from now() - lp.t)), 'paused', r.paused_at is not null))
    from routes r join workers ow on ow.id = r.worker_id left join task_plans p on p.id = r.plan_id
    cross join lateral (select rp.lat, rp.lng, rp.t from route_points rp where rp.route_id = r.id order by rp.t desc limit 1) lp
   where r.task_id = p_task_id and r.worker_id <> w.id and r.ended_at is null and lp.t > now() - interval '15 minutes'), '[]'::jsonb);
end $function$;
revoke all on function public.team_positions(uuid, uuid) from public;
grant execute on function public.team_positions(uuid, uuid) to anon, authenticated, service_role;
