-- 02.01.2027: kilometres after the end of a shift (Shuhrat, Amberg 01.01.: 33.7 of 56.5 km came from 8 points sent an hour after "Feierabend").
-- push_points: a shift the worker ended himself (ended_reason 'user') takes no point recorded after its end. Late points from before the end
-- are still taken, and a 'replaced' session can still come back to life (unchanged).
-- Rollback: supabase/rollback/2027-01-02_points_after_end.down.sql
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.push_points(uuid,uuid,jsonb)'::regprocedure);
  if position('recorded after the end' in d) > 0 then return; end if;
  n := replace(d, '    if prev.t is not null and p.t <= prev.t then continue; end if;',
    '    if r.ended_at is not null and r.ended_reason = ''user'' and p.t > r.ended_at then continue; end if;   -- recorded after the end of the shift' || chr(10) ||
    '    if prev.t is not null and p.t <= prev.t then continue; end if;');
  if n = d then raise exception 'push_points: line not found'; end if;
  execute n;
end $$;
