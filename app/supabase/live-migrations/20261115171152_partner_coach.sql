create table if not exists mail.partner_updates (
  id bigint generated always as identity primary key,
  partner_id uuid not null references public.partners(id) on delete cascade,
  kind text not null check (kind in ('day3','weekly')),
  period text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  resend_id text,
  unique (partner_id, kind, period)
);
alter table mail.partner_updates enable row level security;
revoke all on mail.partner_updates from public, anon, authenticated;

create or replace function mail.run_partner_coach(body jsonb default '{}'::jsonb)
returns bigint language sql security definer set search_path to '' as $$
  select net.http_post(
    url := 'https://yhasuhzqykikacwezwyu.supabase.co/functions/v1/partner-coach',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select cron_secret from mail.settings)),
    body := body,
    timeout_milliseconds := 60000);
$$;
revoke execute on function mail.run_partner_coach(jsonb) from public, anon, authenticated;

select cron.schedule('subastian-partner-coach', '23 15 * * *', 'select mail.run_partner_coach()');
