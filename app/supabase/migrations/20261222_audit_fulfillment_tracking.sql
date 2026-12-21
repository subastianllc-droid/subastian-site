-- $49 done-for-you audit: fulfillment tracking.
-- Written Dec 21 2026. NOT applied to the live database yet; apply only after Daniel says yes.
--
-- Adds three things on top of mail.audit_orders (live migration 20261221104800):
--   1. mail.audit_list_received(email)  marks that a buyer's list arrived. Status becomes
--      'list_received', so the email sender already skips the 2-day reminder (it only sends
--      while status = 'paid'). Returns the date the report is due.
--   2. mail.audit_delivered(email)      marks the report as sent.
--   3. mail.audit_queue (view)          every order with its stage and due date, so no order
--                                        is forgotten. Due = 3 business days (Mon-Fri, Denver)
--                                        after the list arrived, as the audit page promises.
-- Nothing here sends email, touches Stripe or changes the offer.

create or replace function mail.add_business_days(p_from timestamptz, p_days int)
returns date
language plpgsql immutable
set search_path to ''
as $$
declare d date := (p_from at time zone 'America/Denver')::date; n int := 0;
begin
  while n < p_days loop
    d := d + 1;
    if extract(isodow from d) < 6 then n := n + 1; end if;
  end loop;
  return d;
end $$;

create or replace function mail.audit_list_received(p_email text, p_at timestamptz default now())
returns text
language plpgsql security definer
set search_path to ''
as $$
declare v_id uuid;
begin
  update mail.audit_orders set status = 'list_received', list_received_at = p_at
   where id = (select id from mail.audit_orders
                where email = lower(trim(p_email)) and status = 'paid'
                order by created_at desc limit 1)
  returning id into v_id;
  if v_id is null then return 'no paid order waiting for a list for ' || lower(trim(p_email)); end if;
  -- Belt and braces: the sender would skip it anyway, but mark it so the queue reads clearly.
  update mail.outbox set status = 'skipped', last_error = 'list received'
   where lower(to_email) = lower(trim(p_email)) and kind = 'audit_reminder' and status = 'pending';
  return 'list received; report due by ' || to_char(mail.add_business_days(p_at, 3), 'Dy Mon DD');
end $$;

create or replace function mail.audit_delivered(p_email text)
returns text
language plpgsql security definer
set search_path to ''
as $$
declare v_id uuid;
begin
  update mail.audit_orders set status = 'delivered', delivered_at = now()
   where id = (select id from mail.audit_orders
                where email = lower(trim(p_email)) and status in ('paid', 'list_received')
                order by created_at desc limit 1)
  returning id into v_id;
  if v_id is null then return 'no open order for ' || lower(trim(p_email)); end if;
  update mail.outbox set status = 'skipped', last_error = 'delivered'
   where lower(to_email) = lower(trim(p_email)) and kind = 'audit_reminder' and status = 'pending';
  return 'delivered';
end $$;

create or replace view mail.audit_queue with (security_invoker = true) as
select
  o.created_at at time zone 'America/Denver' as ordered_denver,
  o.email,
  o.name,
  o.amount_cents,
  o.status,
  o.list_received_at at time zone 'America/Denver' as list_received_denver,
  case when o.list_received_at is not null then mail.add_business_days(o.list_received_at, 3) end as due_by,
  o.delivered_at at time zone 'America/Denver' as delivered_denver,
  case
    when o.status = 'refunded' then 'refunded'
    when o.status = 'delivered' then 'delivered'
    when o.status = 'paid' then 'waiting for their list'
    when mail.add_business_days(o.list_received_at, 3) < (now() at time zone 'America/Denver')::date then 'OVERDUE'
    when mail.add_business_days(o.list_received_at, 3) = (now() at time zone 'America/Denver')::date then 'due today'
    else 'in progress'
  end as stage,
  o.notes
from mail.audit_orders o
order by o.created_at desc;

revoke all on function mail.add_business_days(timestamptz, int) from public, anon, authenticated;
revoke all on function mail.audit_list_received(text, timestamptz) from public, anon, authenticated;
revoke all on function mail.audit_delivered(text) from public, anon, authenticated;
revoke all on mail.audit_queue from anon, authenticated;
