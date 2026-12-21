create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text check (char_length(name) <= 120),
  email text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text check (char_length(role) <= 60),
  utm_source text check (char_length(utm_source) <= 100),
  utm_medium text check (char_length(utm_medium) <= 100),
  utm_campaign text check (char_length(utm_campaign) <= 100),
  utm_content text check (char_length(utm_content) <= 100),
  referrer text check (char_length(referrer) <= 500),
  landing_path text check (char_length(landing_path) <= 300),
  imported_from text,
  is_test boolean not null default false
);
create unique index waitlist_email_unique on public.waitlist (lower(email));
create index waitlist_created_at_idx on public.waitlist (created_at);

alter table public.waitlist enable row level security;

-- Public site may only insert new signups; nobody can read via the anon key.
create policy "anon can join waitlist" on public.waitlist
  for insert to anon, authenticated
  with check (is_test = false and imported_from is null);

-- Weekly signups by channel, for the Monday performance review.
create view public.waitlist_weekly_by_source
with (security_invoker = true) as
select date_trunc('week', created_at at time zone 'America/Denver')::date as week_start,
       coalesce(nullif(utm_source, ''),
         case when referrer ilike '%x.com%' or referrer ilike '%t.co%' or referrer ilike '%twitter%' then 'x (referrer)'
              when referrer ilike '%indiehackers%' then 'indiehackers (referrer)'
              when referrer ilike '%reddit%' then 'reddit (referrer)'
              when referrer ilike '%google.%' or referrer ilike '%bing.%' or referrer ilike '%duckduckgo%' then 'search (referrer)'
              when referrer is null or referrer = '' then 'direct/unknown'
              else 'other referrer' end) as source,
       count(*) as signups
from public.waitlist
where not is_test
group by 1, 2;

revoke all on public.waitlist_weekly_by_source from anon, authenticated;
