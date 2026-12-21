create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  category text not null check (category in ('feature','niche_tools','fix','pricing','other')),
  suggestion text not null check (char_length(suggestion) between 5 and 2000),
  niche text check (niche is null or char_length(niche) <= 120),
  tools text check (tools is null or char_length(tools) <= 600),
  name text check (name is null or char_length(name) <= 120),
  email text check (email is null or (char_length(email) <= 254 and email like '%_@_%.__%')),
  ok_to_quote boolean not null default false,
  referral_code text check (referral_code is null or char_length(referral_code) <= 40),
  status text not null default 'new' check (status in ('new','reviewing','planned','built','declined')),
  founder_reply text,
  reviewed_at timestamptz
);

alter table public.suggestions enable row level security;

create policy "Public can submit suggestions" on public.suggestions
  for insert to anon, authenticated
  with check (status = 'new' and founder_reply is null and reviewed_at is null);

create policy "Admins can view suggestions" on public.suggestions
  for select to authenticated
  using (exists (select 1 from public.admin_users where admin_users.user_id = auth.uid()));

create policy "Admins can update suggestions" on public.suggestions
  for update to authenticated
  using (exists (select 1 from public.admin_users where admin_users.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users where admin_users.user_id = auth.uid()));

grant insert on public.suggestions to anon, authenticated;
grant select, update on public.suggestions to authenticated;
create index suggestions_created_at_idx on public.suggestions (created_at desc);
