-- =====================================================================
-- Cada cambio de permisos deja un eslabón, sin nombres, y tocar cualquiera se nota.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-00ee-000000000001', 'ana@example.com', '{"display_name":"Anacleta"}'),
  ('00000000-0000-0000-00ee-000000000002', 'bruno@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-00ee-000000000003', 'nadie@example.com', '{"display_name":"Nadie"}');
create function pg_temp.soy(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00ee-' || lpad(i::text, 12, '0'), true) $$;
create function pg_temp.fin() returns void language plpgsql as $$ begin set constraints all immediate; set constraints all deferred; end $$;
create function pg_temp.n() returns int language sql as $$ select (private.access_check(current_setting('t.g')::uuid) ->> 'entries')::int $$;
create function pg_temp.bien() returns boolean language sql as $$ select (private.access_check(current_setting('t.g')::uuid) ->> 'intact')::boolean $$;
select pg_temp.soy(1);
select set_config('t.g', public.crear_grupo('Casa')::text, true); select pg_temp.fin();
do $$
declare b uuid; antes int; h jsonb;
begin
  assert pg_temp.n() = 2 and pg_temp.bien(), format('grupo y propietaria: %s', private.access_check(current_setting('t.g')::uuid));
  insert into public.group_members (group_id, user_id, display_name)
    values (current_setting('t.g')::uuid, '00000000-0000-0000-00ee-000000000002', 'Bruno') returning id into b;
  perform pg_temp.fin(); assert pg_temp.n() = 3, 'entrar';
  perform public.cambiar_rol(b, 'observer'); perform pg_temp.fin(); assert pg_temp.n() = 4, 'cambiar de rol';
  update public.groups set auto_accept = true; perform pg_temp.fin(); assert pg_temp.n() = 5, 'aceptación automática';
  perform public.guardar_regla(current_setting('t.g')::uuid, 'preapproved', 'colegio'); perform pg_temp.fin(); assert pg_temp.n() = 6, 'regla';
  perform public.crear_invitacion(current_setting('t.g')::uuid); perform pg_temp.fin(); assert pg_temp.n() = 7, 'enlace';
  perform public.proponer_mediador(current_setting('t.g')::uuid, 'Laura', 7); perform pg_temp.fin(); assert pg_temp.n() = 8, 'mediadora';
  perform public.pactar_silencio(current_setting('t.g')::uuid, true); perform pg_temp.fin(); assert pg_temp.n() = 9, 'silencio';
  perform public.pactar_silencio(current_setting('t.g')::uuid, false); perform pg_temp.fin(); assert pg_temp.n() = 10, 'retirar el silencio';
  update public.group_members set display_name = 'Bruna' where id = b; perform pg_temp.fin(); assert pg_temp.n() = 10, 'renombrarse no es un permiso';
  h := public.historial_permisos(current_setting('t.g')::uuid);
  assert pg_temp.bien() and jsonb_array_length(h -> 'list') = 10 and h::text !~ 'Anacleta|Brun|Laura|00ee-', format('lleva nombres o cuentas: %s', h);
  assert h @? '$.list[*] ? (@.what == "member" && @.state.role == "observer")', 'no dice el rol';
end $$;
-- Tocar se nota: el dato, un eslabón, o quitar uno del medio.
savepoint s;
alter table public.group_members disable trigger user; update public.group_members set role = 'admin' where role = 'observer';
do $$ begin assert not pg_temp.bien(), 'cambio por detrás'; end $$; rollback to s;
update private.access_chain set snapshot = '{}' where seq = 4; do $$ begin assert not pg_temp.bien(), 'eslabón cambiado'; end $$; rollback to s;
delete from private.access_chain where seq = 4; do $$ begin assert not pg_temp.bien(), 'eslabón quitado'; end $$; rollback to s;
set local role authenticated;
select pg_temp.soy(3);
do $$ begin perform public.historial_permisos(current_setting('t.g')::uuid); raise exception 'lo ve alguien de fuera';
exception when insufficient_privilege then null; end $$;
rollback;
