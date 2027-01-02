-- the columns stay (they hold who gave which pause back); corrections already made stay valid
drop function if exists public.admin_return_pause(bigint, text, boolean);
drop function if exists public.route_pauses(uuid[]);
drop function if exists public._pause_returned(uuid);
drop function if exists public.pause_reason(uuid, uuid, timestamptz, text);
