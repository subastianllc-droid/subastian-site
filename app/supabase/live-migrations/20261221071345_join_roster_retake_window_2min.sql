do $m$
declare d text := pg_get_functiondef('public.join_roster(jsonb)'::regprocedure);
begin
  if position('interval ''10 minutes''' in d) = 0 then raise exception '10-minute window not found'; end if;
  d := replace(d, 'interval ''10 minutes''', 'interval ''2 minutes''');
  d := replace(d, 'A new Leak Test result is resent after 10 minutes', 'A new Leak Test result is resent after 2 minutes');
  execute d;
end $m$;
