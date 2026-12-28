-- =====================================================================
-- Crear un grupo con clave de cliente: reenviar no duplica.
--   · Misma persona y misma clave: el mismo grupo, con lo último que se escribió.
--   · En cuanto el grupo está en uso, reenviar no le cambia nada.
--   · La clave de otra persona no da su grupo. Sin clave (versión anterior de la app), todo sigue como estaba.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a8', 'ana-k@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000b8', 'bruno-k@example.com', '{"display_name":"Bruno"}');
create function pg_temp.soy(quien text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || quien, true); $$;
create function pg_temp.crea(nombre text, tipo public.group_kind, clave int, divisa text default 'EUR') returns uuid
language sql as $$
  select public.crear_grupo(nombre, tipo, divisa, null, ('11111111-1111-4111-8111-' || lpad(clave::text, 12, '0'))::uuid) $$;
create function pg_temp.grupos(quien text) returns bigint language sql security definer as $$
  select count(*) from public.groups where created_by = ('00000000-0000-0000-0000-0000000000' || quien)::uuid $$;

set local role authenticated;
select pg_temp.soy('a8');
do $$
declare g uuid; otro uuid; v public.groups;
begin
  g := pg_temp.crea('Piso', 'piso', 1);
  assert pg_temp.crea('Piso', 'piso', 1) = g, 'reenviar da otro grupo';
  assert pg_temp.grupos('a8') = 1, 'reenviar duplica';
  assert (select count(*) from public.group_members where group_id = g) = 1, 'reenviar repite a quien lo crea';

  -- La respuesta se perdió y, antes de reintentar, cambió el nombre: vale lo que ve en pantalla.
  assert pg_temp.crea('  Calle Luna ', 'coparentalidad', 1, 'usd') = g, 'cambiar el nombre crea otro';
  select * into v from public.groups where id = g;
  assert v.name = 'Calle Luna' and v.kind = 'coparentalidad' and v.currency = 'USD' and v.requires_approval,
    'no se queda con lo último escrito';

  otro := pg_temp.crea('Viaje', 'viaje', 2);
  -- Lo cambiado después en Ajustes manda: un envío viejo que llega tarde no lo deshace.
  update public.groups set name = 'Viaje a Roma', requires_approval = true where id = otro;
  assert pg_temp.crea('Viaje', 'viaje', 2) = otro;
  assert (select name = 'Viaje a Roma' and requires_approval from public.groups where id = otro), 'un reenvío deshace lo cambiado en Ajustes';
  assert otro <> g and pg_temp.grupos('a8') = 2, 'otra clave tiene que ser otro grupo';

  -- Versión anterior de la app: no manda clave.
  perform public.crear_grupo('Sin clave', 'otro', 'EUR', false);
  perform public.crear_grupo('Sin clave', 'otro', 'EUR', false);
  assert pg_temp.grupos('a8') = 4, 'sin clave cambia lo que ya hacía';

  begin
    perform pg_temp.crea('   ', 'piso', 3);
    assert false, 'deja crear un grupo sin nombre';
  exception when sqlstate '22023' then null; end;
  begin
    perform pg_temp.crea('   ', 'piso', 1);
    assert false, 'reenviar deja el grupo sin nombre';
  exception when sqlstate '22023' then null; end;
  perform set_config('t.g', g::text, true);
end $$;

-- La clave de Ana, en manos de Bruno, es una clave suya sin más.
select pg_temp.soy('b8');
do $$ begin
  assert pg_temp.crea('De Bruno', 'piso', 1) <> current_setting('t.g')::uuid, 'da el grupo de otra persona';
  assert pg_temp.grupos('b8') = 1;
end $$;

-- Ya ha entrado alguien: un reenvío viejo no puede cambiarle el nombre ni la divisa.
reset role;
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000000b8', 'Bruno', 'member');
set local role authenticated;
select pg_temp.soy('a8');
do $$ begin
  assert pg_temp.crea('Otro nombre', 'viaje', 1) = current_setting('t.g')::uuid;
  assert (select name || currency from public.groups where id = current_setting('t.g')::uuid) = 'Calle LunaUSD',
    'un reenvío cambia un grupo en uso';
end $$;
reset role;

do $$ begin
  assert not has_function_privilege('anon', 'public.crear_grupo(text, public.group_kind, text, boolean, uuid)', 'execute'),
    'sin sesión se puede llamar';
  assert not has_table_privilege('authenticated', 'private.group_creations', 'select'), 'las claves se pueden leer';
  assert (select count(*) from pg_proc where proname = 'crear_grupo') = 1, 'quedan dos versiones: la app no sabría a cuál llama';
end $$;
-- Al borrar el grupo se va su clave, y reenviar no lo resucita a medias.
delete from public.groups where id = current_setting('t.g')::uuid;
do $$ begin assert not exists (select 1 from private.group_creations where group_id = current_setting('t.g')::uuid); end $$;
rollback;
