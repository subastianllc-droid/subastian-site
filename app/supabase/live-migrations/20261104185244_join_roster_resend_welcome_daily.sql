CREATE OR REPLACE FUNCTION public.join_roster(p jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_email text := lower(trim(coalesce(p->>'email', '')));
  v_ref text := lower(nullif(regexp_replace(coalesce(p->>'referred_by', ''), '[^A-Za-z0-9]', '', 'g'), ''));
  v_work text := nullif(p->>'work_type', '');
  v_report jsonb := case when jsonb_typeof(p->'leak_report') = 'object' then p->'leak_report' end;
  v_code text;
  v_inserted boolean;
  v_name text;
  v_first text;
begin
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid email' using errcode = '22023';
  end if;
  if v_work is not null and v_work not in ('affiliate','agency','creator','solo','it','personal') then v_work := null; end if;
  if v_report is not null and pg_column_size(v_report) >= 4000 then v_report := null; end if;
  if v_ref is not null and not exists (
       select 1 from public.waitlist w where w.referral_code = v_ref and lower(w.email) <> v_email) then
    v_ref := null;
  end if;

  insert into public.waitlist as w (name, email, role, work_type, leak_report, referred_by,
      utm_source, utm_medium, utm_campaign, utm_content, referrer, landing_path, signup_form)
  values (
    left(nullif(trim(p->>'name'), ''), 120), v_email, left(p->>'role', 60), v_work, v_report, v_ref,
    left(p->>'utm_source', 100), left(p->>'utm_medium', 100), left(p->>'utm_campaign', 100),
    left(p->>'utm_content', 100), left(p->>'referrer', 500), left(p->>'landing_path', 300),
    left(p->>'signup_form', 40))
  on conflict ((lower(email))) do update set
    name = coalesce(w.name, excluded.name),
    work_type = coalesce(excluded.work_type, w.work_type),
    leak_report = coalesce(excluded.leak_report, w.leak_report)
  returning w.referral_code, (xmax = 0), w.name into v_code, v_inserted, v_name;

  -- Existing member signing up again (with or without a new Leak Test): resend the welcome,
  -- at most once every 24 hours, never to someone who unsubscribed.
  -- New rows get their welcome from the insert trigger.
  -- The outbox allows one roster_welcome row per address, so we re-queue that row.
  if not v_inserted and (select sending_enabled from mail.settings)
     and not exists (select 1 from mail.unsubscribes u where u.email = v_email) then
    v_first := nullif(split_part(trim(coalesce(v_name, '')), ' ', 1), '');
    update mail.outbox o
       set status = 'pending', send_after = now(), attempts = 0, last_error = null,
           first_name = coalesce(v_first, o.first_name)
     where lower(o.to_email) = v_email and o.kind = 'roster_welcome'
       and o.status in ('sent', 'failed', 'skipped')
       and coalesce(o.last_error, '') <> 'unsubscribed'
       and coalesce(o.sent_at, o.created_at) < now() - interval '24 hours';
    if not found then
      -- No welcome row yet (e.g. joined via Audit Kit checkout): queue one.
      insert into mail.outbox (to_email, first_name, kind)
      values (v_email, v_first, 'roster_welcome')
      on conflict do nothing;
    end if;
  end if;
  return v_code;
end $function$;
