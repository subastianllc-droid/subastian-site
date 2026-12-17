-- Ask Subastian: the customer service assistant's question log and rate limits.
-- Only the ask-subastian Edge Function (connecting as postgres) touches this schema. It isn't in
-- the Data API, and no app role can read it.
create schema if not exists support;
revoke all on schema support from public, anon, authenticated;

create table if not exists support.questions (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- "m:<user id>" or "v:<daily hash>". No IP address is stored.
  asker text not null,
  user_id uuid references auth.users(id) on delete cascade,
  mode text not null check (mode in ('visitor', 'member')),
  question text not null,
  answer text,
  needs_human boolean not null default false,
  error text,
  model text,
  tokens_in integer,
  tokens_out integer
);
create index if not exists questions_asker_idx on support.questions (asker, created_at);
create index if not exists questions_created_idx on support.questions (created_at);
create index if not exists questions_user_idx on support.questions (user_id);
alter table support.questions enable row level security;
revoke all on support.questions from public, anon, authenticated;

-- Checks both limits and saves the question in one step. Returns null when over a limit.
create or replace function support.start_question(
  p_asker text, p_user uuid, p_mode text, p_question text, p_hourly integer, p_daily integer
) returns bigint language plpgsql security definer set search_path to '' as $$
declare v_id bigint;
begin
  -- One at a time, so simultaneous requests can't all pass the count.
  perform pg_advisory_xact_lock(hashtext('support.start_question'));
  if (select count(*) from support.questions where asker = p_asker and created_at > now() - interval '1 hour') >= p_hourly
     or (select count(*) from support.questions where created_at > now() - interval '1 day') >= p_daily then
    return null;
  end if;
  insert into support.questions (asker, user_id, mode, question)
  values (p_asker, p_user, p_mode, left(p_question, 2000)) returning id into v_id;
  return v_id;
end $$;
revoke all on function support.start_question(text, uuid, text, text, integer, integer) from public, anon, authenticated;

-- Keep 90 days, as the Privacy Policy says.
select cron.schedule('subastian-support-cleanup', '23 9 * * *',
  $$delete from support.questions where created_at < now() - interval '90 days'$$);
