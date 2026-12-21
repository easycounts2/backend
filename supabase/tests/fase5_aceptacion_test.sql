-- =====================================================================
-- Fase 5 · Pruebas de aceptación innegociables (sección 7 del prompt), contra el servidor.
--
--  1. 84,20 € entre tres suma exactamente 84,20 € y un reparto que no suma el total se rechaza.
--  2. 90,00 € pagados por la otra parte al 50/50 generan 45,00 € de deuda SOLO tras aceptarlo.
--  3. Liquidar 26,75 € registra 26,75 € una sola vez aunque se toque dos veces o se reintente.
--  4. Todo balance de grupo suma cero, en cada paso.
--  5. Rechazar sin motivo es imposible.
--  6. Editar o borrar un gasto aprobado deja historial visible para el grupo.
--  7. Un invitado entra desde el enlace sin cuenta; el enlace caduca y se puede revocar.
-- (Exportar y borrar la cuenta se prueban en la app y en fase1_cuentas_test.sql.)
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0007-0000000000a1', 'ana7@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0007-0000000000b1', 'bruno7@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0007-0000000000c1', 'carla7@example.com', '{"display_name":"Carla"}'),
  ('00000000-0000-0000-0007-0000000000f1', null, '{}'),
  ('00000000-0000-0000-0007-0000000000f2', null, '{}'),
  ('00000000-0000-0000-0007-0000000000f3', null, '{}');

set local role authenticated;
set local request.jwt.claims = '{"is_anonymous": false}';
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000a1';
select set_config('t.g', public.crear_grupo('Piso', 'piso')::text, true);
reset role;
insert into public.group_members (group_id, user_id, display_name, role) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-0007-0000000000b1', 'Bruno', 'member'),
  (current_setting('t.g')::uuid, '00000000-0000-0000-0007-0000000000c1', 'Carla', 'member');
select set_config('t.ana', id::text, true) from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana';
select set_config('t.bruno', id::text, true) from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno';
select set_config('t.carla', id::text, true) from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Carla';

-- Saldo neto de una persona y suma de todos (como el grupo los ve).
create function pg_temp.neto(m text) returns bigint language sql as $$
  select net_cents from public.saldos_grupo(current_setting('t.g')::uuid) where member_id = current_setting(m)::uuid
$$;
create function pg_temp.suma() returns bigint language sql as $$
  select coalesce(sum(net_cents), 0) from public.saldos_grupo(current_setting('t.g')::uuid)
$$;
grant execute on function pg_temp.neto(text) to authenticated;
grant execute on function pg_temp.suma() to authenticated;
create function pg_temp.parte(m text, c bigint) returns jsonb language sql as $$
  select jsonb_build_object('member_id', current_setting(m), 'amount_cents', c)
$$;
grant execute on function pg_temp.parte(text, bigint) to authenticated;

set local role authenticated;

-- ---------- 1. 84,20 € entre tres ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000a1';
do $$ begin
  begin
    perform public.guardar_gasto(current_setting('t.g')::uuid, 'Compra', 8420,
      jsonb_build_array(pg_temp.parte('t.ana', 8420)),
      jsonb_build_array(pg_temp.parte('t.ana', 2806), pg_temp.parte('t.bruno', 2806), pg_temp.parte('t.carla', 2806)),
      'equal', null, current_date, null, false, null, null);
    raise exception 'Se aceptó un reparto que pierde 2 céntimos';
  exception when check_violation or invalid_parameter_value then null;
  end;
end $$;
select set_config('t.compra', public.guardar_gasto(current_setting('t.g')::uuid, 'Compra', 8420,
  jsonb_build_array(pg_temp.parte('t.ana', 8420)),
  jsonb_build_array(pg_temp.parte('t.ana', 2807), pg_temp.parte('t.bruno', 2807), pg_temp.parte('t.carla', 2806)),
  'equal', null, current_date, null, false, null, null)::text, true);
do $$ begin
  assert (select sum(amount_cents) from public.expense_shares where expense_id = current_setting('t.compra')::uuid) = 8420,
    '84,20 entre tres no suma 84,20';
  assert pg_temp.suma() = 0, 'El balance no suma cero (1)';
end $$;

-- ---------- 2. 90 € de Bruno al 50/50: 45 € de deuda solo tras aceptar ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000b1';
select set_config('t.cena', public.guardar_gasto(current_setting('t.g')::uuid, 'Cena', 9000,
  jsonb_build_array(pg_temp.parte('t.bruno', 9000)),
  jsonb_build_array(pg_temp.parte('t.ana', 4500), pg_temp.parte('t.bruno', 4500)),
  'equal', null, current_date, null, false, null, null)::text, true);
select set_config('t.ana_antes', pg_temp.neto('t.ana')::text, true);
do $$ begin
  assert pg_temp.suma() = 0, 'El balance no suma cero (2)';
end $$;

-- ---------- 5. Rechazar sin motivo es imposible ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000a1';
do $$
declare motivo text;
begin
  foreach motivo in array array[null, '', '   '] loop
    begin
      perform public.decidir_gasto(current_setting('t.cena')::uuid, false, motivo);
      raise exception 'Se rechazó un gasto sin motivo (%)', quote_nullable(motivo);
    exception when invalid_parameter_value or check_violation or not_null_violation then null;
    end;
  end loop;
  assert pg_temp.neto('t.ana') = current_setting('t.ana_antes')::bigint,
    'El gasto pendiente ya cuenta en el saldo de Ana antes de aceptarlo';
end $$;

select public.decidir_gasto(current_setting('t.cena')::uuid, true, null);
do $$ begin
  assert pg_temp.neto('t.ana') = current_setting('t.ana_antes')::bigint - 4500,
    'Tras aceptar, Ana no debe exactamente 45,00 € más';
  assert pg_temp.suma() = 0, 'El balance no suma cero (3)';
end $$;

-- ---------- 3. Liquidar 26,75 € una sola vez ----------
select set_config('t.key', gen_random_uuid()::text, true);
select set_config('t.ana_pre', pg_temp.neto('t.ana')::text, true);
select public.registrar_liquidacion(current_setting('t.g')::uuid, current_setting('t.ana')::uuid,
  current_setting('t.bruno')::uuid, 2675, 'bizum', current_date, null, current_setting('t.key')::uuid);
-- Doble toque / reintento con mala conexión: misma clave.
select public.registrar_liquidacion(current_setting('t.g')::uuid, current_setting('t.ana')::uuid,
  current_setting('t.bruno')::uuid, 2675, 'bizum', current_date, null, current_setting('t.key')::uuid);
do $$ begin
  assert (select count(*) from public.settlements where group_id = current_setting('t.g')::uuid and amount_cents = 2675) = 1,
    'El pago de 26,75 se ha registrado más de una vez';
end $$;
-- Bruno confirma que lo recibió (dos veces: no cambia nada).
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000b1';
select public.confirmar_liquidacion((select id from public.settlements where group_id = current_setting('t.g')::uuid and amount_cents = 2675));
do $$ begin
  begin
    perform public.confirmar_liquidacion((select id from public.settlements where group_id = current_setting('t.g')::uuid and amount_cents = 2675));
  exception when others then null; -- confirmar dos veces puede avisar; lo importante es el saldo
  end;
  assert pg_temp.neto('t.ana') = current_setting('t.ana_pre')::bigint + 2675,
    'Liquidar 26,75 no mueve exactamente 26,75 el saldo de Ana';
  assert pg_temp.suma() = 0, 'El balance no suma cero (4)';
end $$;

-- ---------- 6. Editar o borrar un gasto aprobado deja historial visible ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000b1';
select set_config('t.hist0', (select count(*) from public.audit_log where group_id = current_setting('t.g')::uuid)::text, true);
select public.guardar_gasto(current_setting('t.g')::uuid, 'Cena (corregida)', 9000,
  jsonb_build_array(pg_temp.parte('t.bruno', 9000)),
  jsonb_build_array(pg_temp.parte('t.ana', 4500), pg_temp.parte('t.bruno', 4500)),
  'equal', null, current_date, null, false, null, current_setting('t.cena')::uuid);
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000c1';
do $$ begin
  assert (select count(*) from public.audit_log where group_id = current_setting('t.g')::uuid)
       > current_setting('t.hist0')::bigint, 'Editar un gasto aprobado no deja historial visible para Carla';
  assert exists (select 1 from public.audit_log where entity = 'expenses' and entity_id = current_setting('t.cena')::uuid
                 and data ->> 'description' = 'Cena'), 'El historial no conserva el concepto anterior';
  assert exists (select 1 from public.audit_log where entity = 'expenses' and entity_id = current_setting('t.cena')::uuid
                 and action = 'update' and data ->> 'description' = 'Cena (corregida)'), 'El historial no muestra la edición';
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000a1';
select public.borrar_gasto(current_setting('t.compra')::uuid, 'Lo apunté dos veces');
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000c1';
do $$ begin
  assert exists (select 1 from public.audit_log where entity = 'expenses' and entity_id = current_setting('t.compra')::uuid
                 and data ->> 'deleted_at' is not null and data ->> 'deleted_reason' = 'Lo apunté dos veces'),
    'Borrar un gasto no deja rastro visible para el grupo';
  -- El gasto borrado deja de contar, pero sigue en la base (nunca se borra de verdad).
  assert exists (select 1 from public.expenses where id = current_setting('t.compra')::uuid and deleted_at is not null),
    'El gasto borrado ha desaparecido de la base';
  assert pg_temp.suma() = 0, 'El balance no suma cero (5)';
end $$;

-- ---------- 7. Invitado sin cuenta: entra, el enlace caduca y se revoca ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000a1';
select set_config('t.inv', invitation_id::text, true), set_config('t.tok', token, true)
  from public.crear_invitacion(current_setting('t.g')::uuid);
set local request.jwt.claims = '{"is_anonymous": true}';
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000f1';
select public.unirse_como_invitado(current_setting('t.tok'), null, 'Dani');
do $$ begin
  assert (select count(*) from public.expenses where group_id = current_setting('t.g')::uuid) > 0,
    'El invitado no ve los gastos del grupo tras entrar por el enlace';
end $$;
-- Revocado: el siguiente invitado ya no entra.
set local request.jwt.claims = '{"is_anonymous": false}';
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000a1';
select public.revocar_invitacion(current_setting('t.inv')::uuid);
set local request.jwt.claims = '{"is_anonymous": true}';
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000f2';
do $$ begin
  begin
    perform public.unirse_como_invitado(current_setting('t.tok'), null, 'Eva');
    raise exception 'Un enlace revocado sigue dejando entrar';
  exception when no_data_found or invalid_parameter_value or insufficient_privilege or object_not_in_prerequisite_state then null;
  end;
end $$;
-- Caducado: un enlace nuevo con la fecha pasada (se fuerza como administrador de la base).
set local request.jwt.claims = '{"is_anonymous": false}';
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000a1';
select set_config('t.inv2', invitation_id::text, true), set_config('t.tok2', token, true)
  from public.crear_invitacion(current_setting('t.g')::uuid);
reset role;
update public.group_invitations set expires_at = now() - interval '1 minute' where id = current_setting('t.inv2')::uuid;
set local role authenticated;
set local request.jwt.claims = '{"is_anonymous": true}';
set local request.jwt.claim.sub = '00000000-0000-0000-0007-0000000000f3';
do $$ begin
  begin
    perform public.unirse_como_invitado(current_setting('t.tok2'), null, 'Fran');
    raise exception 'Un enlace caducado sigue dejando entrar';
  exception when no_data_found or invalid_parameter_value or insufficient_privilege or object_not_in_prerequisite_state then null;
  end;
  assert (select count(*) from public.expenses) = 0, 'Quien no pudo entrar ve gastos del grupo';
end $$;

reset role;
do $$ begin raise notice 'fase5_aceptacion: OK'; end $$;
rollback;
