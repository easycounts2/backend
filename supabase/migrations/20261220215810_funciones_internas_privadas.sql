-- Las funciones auxiliares y de trigger no deben poder llamarse por la API (/rest/v1/rpc).
-- Se mueven a un esquema "private" que la API no expone. Las políticas RLS y los triggers
-- guardan la referencia interna a la función, así que siguen funcionando sin recrearlos.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

alter function public.is_group_member(uuid) set schema private;
alter function public.can_write_group(uuid) set schema private;
alter function public.is_group_admin(uuid) set schema private;
alter function public.touch_updated_at() set schema private;
alter function public.add_group_owner() set schema private;
alter function public.handle_new_user() set schema private;
alter function public.audit_row() set schema private;

-- Las de trigger solo las ejecuta Postgres al disparar el trigger: nadie más.
revoke execute on function private.touch_updated_at() from public, anon, authenticated;
revoke execute on function private.add_group_owner() from public, anon, authenticated;
revoke execute on function private.handle_new_user() from public, anon, authenticated;
revoke execute on function private.audit_row() from public, anon, authenticated;
