revoke execute on function public.handle_new_user() from public, anon, authenticated;
alter function public.set_updated_at() set search_path = public, pg_temp;
alter function public.set_subscription_stopped_at() set search_path = public, pg_temp;
