-- back to the state before 2027-01-02_points_after_end.sql
do $$ declare d text; begin
  d := pg_get_functiondef('public.push_points(uuid,uuid,jsonb)'::regprocedure);
  execute regexp_replace(d, '[^\n]*recorded after the end of the shift\n', '');
end $$;
