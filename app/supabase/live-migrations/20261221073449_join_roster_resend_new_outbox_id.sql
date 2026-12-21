do $m$
declare d text := pg_get_functiondef('public.join_roster(jsonb)'::regprocedure);
begin
  if position('set status = ''pending'', send_after = now(), attempts = 0,' in d) = 0 then raise exception 'resend update not found'; end if;
  d := replace(d, 'set status = ''pending'', send_after = now(), attempts = 0,',
    'set id = default, -- new id = new email-service key, so a resend is a fresh email, not a duplicate
           status = ''pending'', send_after = now(), attempts = 0,');
  execute d;
end $m$;
-- the resend stuck on the old key
update mail.outbox set id = default, send_after = now(), attempts = 0, last_error = null
 where to_email = 'dbpbiz303@gmail.com' and kind = 'roster_welcome' and status = 'pending';
