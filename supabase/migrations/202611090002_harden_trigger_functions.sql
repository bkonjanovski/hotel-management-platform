-- Trigger functions are invoked by PostgreSQL, not as public RPC endpoints.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.guard_inventory() from public, anon, authenticated;

-- Put pg_temp last so temporary objects cannot shadow application tables.
alter function public.touch_updated_at() set search_path = public, pg_temp;
alter function public.handle_new_user() set search_path = public, pg_temp;
alter function public.guard_inventory() set search_path = public, pg_temp;
alter function public.owns_property(uuid) set search_path = public, pg_temp;
alter function public.begin_sync(uuid) set search_path = public, pg_temp;
alter function public.finish_sync(uuid, uuid, uuid, jsonb, boolean) set search_path = public, pg_temp;
alter function public.rotate_feed(uuid, text) set search_path = public, pg_temp;
