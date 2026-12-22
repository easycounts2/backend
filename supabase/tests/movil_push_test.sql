-- =====================================================================
-- Pruebas de tokens push:
--   · Guardar es idempotente y un dispositivo que cambia de cuenta pasa a la nueva.
--   · Nadie lee la tabla por la API; solo se borra el token propio.
--   · Los invitados sin cuenta no pueden guardar token.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 'ana-p@example.com'),
  ('00000000-0000-0000-0000-0000000000b7', 'bruno-p@example.com');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c7', null);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a7';
select public.guardar_token_push('ExponentPushToken[aaaaaaaaaaaa]', 'ios');
select public.guardar_token_push('ExponentPushToken[aaaaaaaaaaaa]', 'ios');
do $$
begin
  perform 1 from public.push_tokens;
  raise exception 'Se ha podido leer push_tokens por la API';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform public.guardar_token_push('ExponentPushToken[aaaaaaaaaaaa]', 'windows');
  raise exception 'Se aceptó una plataforma no válida';
exception when invalid_parameter_value then null;
end $$;
reset role;
do $$
begin
  assert (select count(*) from public.push_tokens) = 1, 'Guardar dos veces duplica el token';
end $$;

-- Bruno no puede borrar el token de Ana; si el móvil pasa a su cuenta, el token es suyo.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b7';
select public.borrar_token_push('ExponentPushToken[aaaaaaaaaaaa]');
reset role;
do $$ begin assert (select count(*) from public.push_tokens) = 1, 'Bruno ha borrado el token de Ana'; end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b7';
select public.guardar_token_push('ExponentPushToken[aaaaaaaaaaaa]', 'ios');
select public.borrar_token_push('ExponentPushToken[aaaaaaaaaaaa]');
reset role;
do $$ begin assert (select count(*) from public.push_tokens) = 0, 'No se ha borrado el token propio'; end $$;

-- Invitado anónimo: rechazado.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c7';
set local request.jwt.claims = '{"is_anonymous": true}';
do $$
begin
  perform public.guardar_token_push('ExponentPushToken[cccccccccccc]', 'android');
  raise exception 'Un invitado anónimo ha guardado token push';
exception when others then
  if sqlerrm like 'Un invitado%' then raise; end if;
end $$;
reset role;

do $$ begin raise notice 'movil_push: OK'; end $$;
rollback;
