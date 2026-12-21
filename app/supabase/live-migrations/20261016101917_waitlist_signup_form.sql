alter table public.waitlist add column if not exists signup_form text check (char_length(signup_form) <= 40);
comment on column public.waitlist.signup_form is 'Which website form the signup came from: home, watch, leak_test, stack_audit.';
