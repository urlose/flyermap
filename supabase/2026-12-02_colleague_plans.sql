-- Routes of the colleagues in the same order for a worker (02.12.2026): a worker who finished early can help a colleague.
-- Same fields the app already gets in "others" for workers with several routes of an order (first name only), plus the
-- pieces removed from the route. Only orders the worker is part of; nothing is written.
create or replace function public.colleague_plans(p_token uuid, p_task_id uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare w workers;
begin
  w := _worker(p_token);
  if not exists(select 1 from task_workers tw join tasks t on t.id = tw.task_id where tw.task_id = p_task_id and tw.worker_id = w.id and t.company_id = w.company_id and t.status = 'open') then
    raise exception 'task_not_found';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'idx', p.idx, 'color', p.color, 'path', p.path, 'skipped', p.skipped, 'days', p.days,
           'length_m', p.length_m, 'who', split_part(coalesce(ow.name, ''), ' ', 1)) order by p.idx)
    from task_plans p left join workers ow on ow.id = p.worker_id
   where p.task_id = p_task_id and p.worker_id is distinct from w.id and p.status = 'accepted' and p.path is not null), '[]'::jsonb);
end $function$;
revoke all on function public.colleague_plans(uuid, uuid) from public;
grant execute on function public.colleague_plans(uuid, uuid) to anon, authenticated, service_role;
