create or replace function mail.run_sender(body jsonb default '{}'::jsonb) returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://yhasuhzqykikacwezwyu.supabase.co/functions/v1/email-sender',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from mail.settings)),
    body := body,
    timeout_milliseconds := 60000);
$$;
revoke all on function mail.run_sender(jsonb) from public, anon, authenticated;

select cron.schedule('subastian-email-sender', '*/5 * * * *', $$select mail.run_sender()$$);
