create schema if not exists outreach;
revoke all on schema outreach from anon, authenticated;
create table outreach.prospects (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  business_name text not null,
  website text,
  domain text unique,
  contact_email text,
  contact_name text,
  segment text,                 -- e.g. agency, local business, saas founder
  source_url text,              -- where we found them
  personal_hook text,           -- the specific detail the email references
  status text not null default 'drafted' check (status in ('drafted','sent','replied','booked','paid','declined','do_not_contact','skipped')),
  gmail_draft_id text,
  notes text
);
alter table outreach.prospects enable row level security;
create index on outreach.prospects (created_at desc);
create unique index prospects_email_uniq on outreach.prospects (lower(contact_email)) where contact_email is not null;
