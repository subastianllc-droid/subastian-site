-- $49 done-for-you audit orders (filled by the audit-orders Edge Function from Stripe webhooks)
create table mail.audit_orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  stripe_session_id text unique not null,
  payment_intent text unique,
  email text not null,
  name text,
  amount_cents integer,
  status text not null default 'paid' check (status in ('paid','list_received','delivered','refunded')),
  list_received_at timestamptz,
  delivered_at timestamptz,
  refunded_at timestamptz,
  notes text
);
alter table mail.audit_orders enable row level security;
revoke all on mail.audit_orders from anon, authenticated;

-- New email kinds
alter table mail.outbox drop constraint outbox_kind_check;
alter table mail.outbox add constraint outbox_kind_check check (kind = any (array[
  'roster_welcome','roster_day2','roster_day5','roster_day9','partner_kit','partner_launch_link',
  'kit_followup','referral_reward','broadcast','test','audit_intake','audit_reminder']));
alter table mail.owner_alerts drop constraint owner_alerts_kind_check;
alter table mail.owner_alerts add constraint owner_alerts_kind_check check (kind = any (array['roster','partner','audit']));

-- Roster sequence gets a day-9 $49 audit offer
create or replace function mail.enqueue_roster()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
declare first text := nullif(split_part(trim(coalesce(new.name,'')), ' ', 1), '');
begin
  if new.is_test or not (select sending_enabled from mail.settings) then return new; end if;
  insert into mail.outbox (to_email, first_name, kind, send_after) values
    (lower(trim(new.email)), first, 'roster_welcome', now()),
    (lower(trim(new.email)), first, 'roster_day2', now() + interval '2 days'),
    (lower(trim(new.email)), first, 'roster_day5', now() + interval '5 days'),
    (lower(trim(new.email)), first, 'roster_day9', now() + interval '9 days')
  on conflict do nothing;
  return new;
end $function$;

-- Called by the audit-orders function on a paid audit checkout. Idempotent per session.
create or replace function mail.record_audit_order(p_session text, p_payment_intent text, p_email text, p_name text, p_amount integer)
 returns text language plpgsql security definer set search_path to ''
as $function$
declare v_email text := lower(trim(p_email)); v_id uuid; first text := nullif(split_part(trim(coalesce(p_name,'')), ' ', 1), '');
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return 'bad email'; end if;
  insert into mail.audit_orders (stripe_session_id, payment_intent, email, name, amount_cents)
  values (p_session, p_payment_intent, v_email, left(nullif(trim(p_name),''),120), p_amount)
  on conflict (stripe_session_id) do nothing
  returning id into v_id;
  if v_id is null then return 'duplicate'; end if;
  insert into mail.outbox (to_email, first_name, kind, send_after) values
    (v_email, first, 'audit_intake', now()),
    (v_email, first, 'audit_reminder', now() + interval '2 days')
  on conflict do nothing;
  -- Someone who bought the audit shouldn't get the day-9 audit pitch.
  update mail.outbox set status='skipped', last_error='bought the audit'
   where lower(to_email)=v_email and kind='roster_day9' and status='pending';
  insert into mail.owner_alerts (kind, ref_id) values ('audit', v_id);
  return 'recorded';
end $function$;
revoke all on function mail.record_audit_order(text,text,text,text,integer) from public, anon, authenticated;

create or replace function mail.record_audit_refund(p_payment_intent text)
 returns text language plpgsql security definer set search_path to ''
as $function$
begin
  update mail.audit_orders set status='refunded', refunded_at=now() where payment_intent=p_payment_intent and status<>'refunded';
  if not found then return 'no matching order'; end if;
  update mail.outbox o set status='skipped', last_error='refunded'
   from mail.audit_orders a where a.payment_intent=p_payment_intent and lower(o.to_email)=a.email
     and o.kind='audit_reminder' and o.status='pending';
  return 'refunded';
end $function$;
revoke all on function mail.record_audit_refund(text) from public, anon, authenticated;
