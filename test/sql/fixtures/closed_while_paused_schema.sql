alter table routes add task_id uuid, add plan_id uuid;
create table tasks(id uuid primary key default gen_random_uuid(), title text); create table task_plans(id uuid, task_id uuid);
create function _lead_task(t uuid) returns tasks language sql as $$ select * from tasks where id = t $$;
create function _lead_log(a uuid, b text, c jsonb) returns void language sql as $$ select null::void $$;
-- as live (30.12.2026)
alter table routes add column if not exists last30_m float8;
create function _log_pause() returns trigger language plpgsql as $function$
declare v_src text := coalesce(nullif(current_setting('request.path', true), ''), 'cron/db'); v_kind text;
begin
  if new.paused_at is not null and old.paused_at is null then v_kind := case when new.auto_paused and v_src = 'cron/db' then 'auto_pause_server' else 'pause' end;
  elsif new.paused_at is null and old.paused_at is not null and new.ended_at is not distinct from old.ended_at then v_kind := 'resume';
  elsif new.ended_at is not null and old.ended_at is null then v_kind := 'end';
  elsif new.break_s is distinct from old.break_s then v_kind := 'break_edit';
  else return new; end if;
  insert into pause_log(route_id, worker_id, kind, source, paused_from, break_old, break_new, added_s, auto_paused, info)
  values (new.id, new.worker_id, v_kind, v_src, coalesce(new.paused_at, old.paused_at), old.break_s, new.break_s, coalesce(new.break_s, 0) - coalesce(old.break_s, 0), new.auto_paused, jsonb_build_object('resumed_at', new.resumed_at, 'ended_at', new.ended_at));
  return new;
end $function$;
create trigger log_pause after update of paused_at, break_s, ended_at on routes for each row execute function _log_pause();
