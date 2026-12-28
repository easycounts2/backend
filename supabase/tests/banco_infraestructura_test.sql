-- Banco: nace apagado, la app no llega a los permisos, y cada ida y vuelta es de una persona y de un solo uso.
\set ON_ERROR_STOP on
begin;
set local timezone = 'Europe/Madrid';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a7', 'ana-b@example.com'),
  ('00000000-0000-0000-0000-0000000000b7', 'bruno-b@example.com');
create function pg_temp.h(x text) returns text language sql as $$ select encode(sha256(x::bytea), 'hex') $$;

-- La app: solo sabe si está disponible.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a7';
do $$
declare q text;
begin
  assert not public.banco_disponible(), 'nace encendido';
  foreach q in array array[
    'select * from private.bank_connections', 'select * from private.bank_pending', 'select * from private.bank_settings',
    'select * from public.banco_ajustes()',
    'select public.banco_empezar(auth.uid(), repeat(''a'', 64), ''b'', ''B'', ''app'')',
    'select public.banco_destino(''x'')', 'select * from public.banco_canjear(auth.uid(), ''x'')',
    'select public.banco_guardar(auth.uid(), gen_random_uuid(), ''p'', ''B'', repeat(''x'', 30), now())',
    'select * from public.banco_leer(auth.uid())', 'select public.banco_anotar_lectura(auth.uid())',
    'select public.banco_borrar(auth.uid(), gen_random_uuid())'] loop
    begin
      execute q; raise exception 'La app ha podido: %', q;
    exception when insufficient_privilege then null; end;
  end loop;
end $$;
reset role;
set local role anon;
do $$ begin
  perform public.banco_disponible(); raise exception 'sin sesión se puede preguntar';
exception when insufficient_privilege then null; end $$;
reset role;

do $$
declare
  ana uuid := '00000000-0000-0000-0000-0000000000a7'; bruno uuid := '00000000-0000-0000-0000-0000000000b7';
  p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid();
begin
  assert public.banco_empezar(ana, pg_temp.h('uno'), 'b1', 'Banco Uno', 'app') = 'apagado'
    and not exists (select 1 from private.bank_pending), 'apagado y deja empezar';
  begin
    update private.bank_settings set enabled = true; raise exception 'encendido sin proveedor';
  exception when check_violation then null; end;
  update private.bank_settings set provider = 'simulado', enabled = true;

  assert public.banco_empezar(ana, pg_temp.h('uno'), 'b1', 'Banco Uno', 'app') = 'bien', 'encendido y no deja empezar';
  assert public.banco_destino(pg_temp.h('uno')) = 'app', 'destino';
  assert not exists (select 1 from public.banco_canjear(bruno, pg_temp.h('uno'))), 'Bruno usa el permiso de Ana';
  assert (select nombre from public.banco_canjear(ana, pg_temp.h('uno'))) = 'Banco Uno', 'Ana no puede usar el suyo';
  assert not exists (select 1 from public.banco_canjear(ana, pg_temp.h('uno'))), 'se usa dos veces';

  perform public.banco_empezar(ana, pg_temp.h('dos'), 'b1', 'Banco Uno', 'app');
  perform public.banco_empezar(ana, pg_temp.h('tres'), 'b2', 'Banco Dos', 'web');
  assert public.banco_destino(pg_temp.h('dos')) is null, 'empezar otra vez no anula lo anterior';
  update private.bank_pending set expires_at = now() - interval '1 second';
  assert public.banco_destino(pg_temp.h('tres')) is null
    and not exists (select 1 from public.banco_canjear(ana, pg_temp.h('tres'))), 'caducado y vale';

  perform public.banco_guardar(ana, p1, 'simulado', 'Banco Uno', repeat('x', 40), now() + interval '180 days');
  assert (select count(*) from public.banco_leer(bruno)) = 0 and (select count(*) from public.banco_leer(ana)) = 1, 'leer lo de otra persona';
  assert public.banco_anotar_lectura(ana, 2) and public.banco_anotar_lectura(ana, 2) and not public.banco_anotar_lectura(ana, 2), 'tope de lecturas';
  update private.bank_connections set reads_on = current_date - 1;
  assert public.banco_anotar_lectura(ana, 2), 'el tope no se renueva al día siguiente';
  -- Volver a conectar no regala lecturas.
  perform public.banco_anotar_lectura(ana, 2);
  perform public.banco_guardar(ana, p2, 'simulado', 'Banco Uno', repeat('y', 40), now() + interval '180 days');
  assert not public.banco_anotar_lectura(ana, 2), 'reconectar se salta el tope';

  update public.profiles set must_confirm_age = true where id = bruno;
  assert public.banco_empezar(bruno, pg_temp.h('b0'), 'b1', 'Banco Uno', 'app') = 'sin_permiso', 'conecta sin confirmar la edad';
  update public.profiles set must_confirm_age = false where id = bruno;
  for i in 1..20 loop perform public.banco_empezar(bruno, pg_temp.h('b' || i), 'b1', 'Banco Uno', 'app'); end loop;
  assert public.banco_empezar(bruno, pg_temp.h('b21'), 'b1', 'Banco Uno', 'app') = 'demasiadas', 'sin tope para empezar';

  -- Apagado, se puede desconectar.
  update private.bank_settings set enabled = false;
  perform public.banco_borrar(ana, p1);
  assert (select permiso from public.banco_leer(ana)) = p2, 'un móvil con el permiso viejo borra el nuevo';
  perform public.banco_borrar(ana, p2);
  assert (select count(*) from private.bank_connections) = 0, 'no borra';

  -- Borrar la cuenta se lleva el permiso.
  perform public.banco_guardar(bruno, p1, 'simulado', 'Banco Uno', repeat('x', 40), now() + interval '180 days');
  delete from auth.users where id = bruno;
  assert (select count(*) from private.bank_connections) = 0, 'queda el permiso de una cuenta borrada';
end $$;

-- A un invitado sin cuenta no se le ofrece.
update private.bank_settings set enabled = true;
set local role authenticated;
do $$ begin assert public.banco_disponible(), 'encendido y no se ofrece'; end $$;
set local request.jwt.claims = '{"is_anonymous": true}';
do $$ begin assert not public.banco_disponible(), 'se ofrece a un invitado'; end $$;
reset role;
do $$ begin raise notice 'banco_infraestructura: OK'; end $$;
rollback;
