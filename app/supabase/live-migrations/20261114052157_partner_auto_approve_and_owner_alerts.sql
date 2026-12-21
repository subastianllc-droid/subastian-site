-- 1) Partner auto-approval -------------------------------------------------
create or replace function public.make_partner_code(p_seed text)
returns text language plpgsql security definer set search_path to '' as $$
declare
  base text := left(trim(both '-' from regexp_replace(lower(coalesce(p_seed,'')), '[^a-z0-9]+', '-', 'g')), 24);
  c text; n int := 1;
begin
  if char_length(base) < 3 then base := 'partner'; end if;
  c := base;
  while exists (select 1 from public.affiliate_links where lower(code) = c) loop
    n := n + 1; c := left(base, 22) || n;
  end loop;
  return c;
end $$;

create or replace function public.auto_approve_partner()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if lower(coalesce(new.email,'')) ~ '(padilla|subastianllc|horizonmarketingessentials|affiliatedp303|videopoweredmarketingsystem|@subastian\.us)' then
    return new;
  end if;
  begin
    perform public.approve_partner(new.id, public.make_partner_code(
      coalesce(nullif(trim(new.company_or_brand),''), nullif(trim(new.full_name),''), split_part(new.email,'@',1))));
  exception when others then
    update public.affiliate_applications set notes = left('auto-approve failed: ' || sqlerrm, 300) where id = new.id;
  end;
  return new;
end $$;

drop trigger if exists affiliate_application_auto_approve on public.affiliate_applications;
create trigger affiliate_application_auto_approve
  after insert on public.affiliate_applications
  for each row execute function public.auto_approve_partner();

-- 2) Instant alerts to Daniel ------------------------------------------------
create table if not exists mail.owner_alerts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('roster','partner')),
  ref_id uuid,
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  attempts int not null default 0,
  last_error text,
  sent_at timestamptz,
  resend_id text
);
alter table mail.owner_alerts enable row level security;
create index if not exists owner_alerts_pending on mail.owner_alerts (created_at) where status = 'pending';

create or replace function mail.alert_owner_roster()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if coalesce(new.is_test,false) then return new; end if;
  insert into mail.owner_alerts (kind, ref_id) values ('roster', new.id);
  return new;
exception when others then return new;
end $$;

create or replace function mail.alert_owner_partner()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  insert into mail.owner_alerts (kind, ref_id) values ('partner', new.id);
  return new;
exception when others then return new;
end $$;

drop trigger if exists waitlist_owner_alert on public.waitlist;
create trigger waitlist_owner_alert after insert on public.waitlist
  for each row execute function mail.alert_owner_roster();
drop trigger if exists affiliate_application_owner_alert on public.affiliate_applications;
create trigger affiliate_application_owner_alert after insert on public.affiliate_applications
  for each row execute function mail.alert_owner_partner();

revoke all on mail.owner_alerts from public, anon, authenticated;
revoke execute on function public.make_partner_code(text) from public, anon, authenticated;
revoke execute on function public.auto_approve_partner() from public, anon, authenticated;
revoke execute on function mail.alert_owner_roster() from public, anon, authenticated;
revoke execute on function mail.alert_owner_partner() from public, anon, authenticated;

-- 3) One place to check on every partner -------------------------------------
create or replace view public.partner_overview with (security_invoker = true) as
select p.display_name, p.email, p.partner_type, p.status, p.approved_at,
       l.code, 'https://subastian.us/?ref=' || l.code as link, l.is_active,
       (select count(*) from public.partner_visits v where v.partner_id = p.id) as clicks,
       (select count(*) from public.partner_visits v where v.partner_id = p.id and v.created_at > now() - interval '7 days') as clicks_7d,
       (select count(*) from public.waitlist w where w.partner_id = p.id and not w.is_test) as signups,
       (select count(*) from public.waitlist w where w.partner_id = p.id and not w.is_test and w.created_at > now() - interval '7 days') as signups_7d
from public.partners p
left join public.affiliate_links l on l.partner_id = p.id;
revoke all on public.partner_overview from anon, authenticated;
