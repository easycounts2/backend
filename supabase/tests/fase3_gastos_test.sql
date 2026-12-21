-- =====================================================================
-- Pruebas de la fase 3: gastos, aprobación, saldos, liquidaciones y preaprobaciones.
-- Incluye los criterios de salida del prompt maestro:
--   1. 84,20 € entre 3 suma exactamente 84,20 €.
--   2. 90 € pagados por la otra persona, 50/50 → deuda de 45 € SOLO tras aceptarlo.
--   3. Liquidar un saldo de 26,75 € registra exactamente 26,75 €.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000003a0', 'ana3@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000003b0', 'bruno3@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0000-0000000003c0', 'carla3@example.com', '{"display_name":"Carla"}'),
  ('00000000-0000-0000-0000-0000000003d0', 'obs3@example.com', '{"display_name":"Observadora"}'),
  ('00000000-0000-0000-0000-0000000003e0', 'xavi3@example.com', '{"display_name":"Xavi"}');

-- ---------- Ana crea tres grupos ----------
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003a0';
select set_config('t.piso', public.crear_grupo('Piso', 'piso')::text, true);
select set_config('t.pareja', public.crear_grupo('Pareja', 'pareja')::text, true);
select set_config('t.copa', public.crear_grupo('Lucas', 'coparentalidad')::text, true);
select set_config('t.auto', public.crear_grupo('Viaje rápido', 'viaje')::text, true);

-- Miembros preparados como superusuario (las altas por enlace se prueban en la fase 2).
reset role;
insert into public.group_members (group_id, user_id, display_name, role) values
  (current_setting('t.piso')::uuid, '00000000-0000-0000-0000-0000000003b0', 'Bruno', 'member'),
  (current_setting('t.piso')::uuid, '00000000-0000-0000-0000-0000000003c0', 'Carla', 'member'),
  (current_setting('t.piso')::uuid, '00000000-0000-0000-0000-0000000003d0', 'Observadora', 'observer'),
  (current_setting('t.piso')::uuid, null, 'Dani (sin cuenta)', 'member'),
  (current_setting('t.pareja')::uuid, '00000000-0000-0000-0000-0000000003b0', 'Bruno', 'member'),
  (current_setting('t.copa')::uuid, '00000000-0000-0000-0000-0000000003b0', 'Bruno', 'member'),
  (current_setting('t.auto')::uuid, '00000000-0000-0000-0000-0000000003b0', 'Bruno', 'member');
update public.groups set auto_accept = true where id = current_setting('t.auto')::uuid;

select set_config('t.p_ana', (select id from public.group_members where group_id = current_setting('t.piso')::uuid and display_name = 'Ana')::text, true);
select set_config('t.p_bruno', (select id from public.group_members where group_id = current_setting('t.piso')::uuid and display_name = 'Bruno')::text, true);
select set_config('t.p_carla', (select id from public.group_members where group_id = current_setting('t.piso')::uuid and display_name = 'Carla')::text, true);
select set_config('t.p_obs', (select id from public.group_members where group_id = current_setting('t.piso')::uuid and role = 'observer')::text, true);
select set_config('t.p_dani', (select id from public.group_members where group_id = current_setting('t.piso')::uuid and user_id is null)::text, true);
select set_config('t.q_ana', (select id from public.group_members where group_id = current_setting('t.pareja')::uuid and display_name = 'Ana')::text, true);
select set_config('t.q_bruno', (select id from public.group_members where group_id = current_setting('t.pareja')::uuid and display_name = 'Bruno')::text, true);
select set_config('t.c_ana', (select id from public.group_members where group_id = current_setting('t.copa')::uuid and display_name = 'Ana')::text, true);
select set_config('t.c_bruno', (select id from public.group_members where group_id = current_setting('t.copa')::uuid and display_name = 'Bruno')::text, true);
select set_config('t.a_ana', (select id from public.group_members where group_id = current_setting('t.auto')::uuid and display_name = 'Ana')::text, true);
select set_config('t.a_bruno', (select id from public.group_members where group_id = current_setting('t.auto')::uuid and display_name = 'Bruno')::text, true);

-- ---------- Nada se escribe a mano ----------
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003a0';
do $$ begin
  begin
    insert into public.expenses (group_id, description, amount_cents, currency, group_amount_cents, created_by)
    values (current_setting('t.piso')::uuid, 'A mano', 100, 'EUR', 100, '00000000-0000-0000-0000-0000000003a0');
    raise exception 'Se ha podido insertar un gasto a mano';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.settlements (group_id, from_member, to_member, amount_cents, created_by)
    values (current_setting('t.piso')::uuid, current_setting('t.p_bruno')::uuid, current_setting('t.p_ana')::uuid,
            100, '00000000-0000-0000-0000-0000000003a0');
    raise exception 'Se ha podido insertar una liquidación a mano';
  exception when insufficient_privilege then null;
  end;
end $$;

-- =====================================================================
-- Criterio 1: 84,20 € entre 3, sin perder céntimos, y el gasto espera aceptación
-- =====================================================================
do $$ begin
  -- Un reparto que no suma el total se rechaza
  begin
    perform public.guardar_gasto(current_setting('t.piso')::uuid, 'Compra', 8420,
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 8420)),
      jsonb_build_array(
        jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 2806),
        jsonb_build_object('member_id', current_setting('t.p_bruno'), 'amount_cents', 2806),
        jsonb_build_object('member_id', current_setting('t.p_carla'), 'amount_cents', 2806)));
    raise exception 'Se ha guardado un reparto al que le falta un céntimo';
  exception when invalid_parameter_value then null;
  end;
  -- Importes con decimales tampoco
  begin
    perform public.guardar_gasto(current_setting('t.piso')::uuid, 'Compra', 8420,
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 8420)),
      jsonb_build_array(
        jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 2806.67),
        jsonb_build_object('member_id', current_setting('t.p_bruno'), 'amount_cents', 2806.67),
        jsonb_build_object('member_id', current_setting('t.p_carla'), 'amount_cents', 2806.66)));
    raise exception 'Se ha guardado un reparto con fracciones de céntimo';
  exception when invalid_parameter_value then null;
  end;
  -- Un miembro de otro grupo tampoco
  begin
    perform public.guardar_gasto(current_setting('t.piso')::uuid, 'Compra', 100,
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.q_bruno'), 'amount_cents', 100)),
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 100)));
    raise exception 'Se ha guardado un gasto con un miembro de otro grupo';
  exception when invalid_parameter_value then null;
  end;
end $$;

select set_config('t.e1', public.guardar_gasto(current_setting('t.piso')::uuid, '  Compra Mercadona ', 8420,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 8420)),
  jsonb_build_array(
    jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 2807, 'weight', 1),
    jsonb_build_object('member_id', current_setting('t.p_bruno'), 'amount_cents', 2807, 'weight', 1),
    jsonb_build_object('member_id', current_setting('t.p_carla'), 'amount_cents', 2806, 'weight', 1)),
  'equal', 'supermercado')::text, true);

do $$ begin
  assert (select sum(amount_cents) from public.expense_shares where expense_id = current_setting('t.e1')::uuid) = 8420,
    'Criterio 1: el reparto suma exactamente 84,20';
  assert (select description from public.expenses where id = current_setting('t.e1')::uuid) = 'Compra Mercadona',
    'El concepto se guarda sin espacios sobrantes';
  assert (select status from public.expenses where id = current_setting('t.e1')::uuid) = 'pending',
    'El gasto queda pendiente hasta que lo acepten';
  assert (select count(*) from public.expense_approvals where expense_id = current_setting('t.e1')::uuid) = 2,
    'Tienen que aceptarlo Bruno y Carla (Ana lo apuntó)';
  assert (select coalesce(sum(abs(net_cents)), 0) from public.saldos_grupo(current_setting('t.piso')::uuid)) = 0,
    'Un gasto pendiente no mueve los saldos';
end $$;

-- Bruno acepta: sigue pendiente de Carla
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003b0';
do $$ begin
  assert public.decidir_gasto(current_setting('t.e1')::uuid, true) = 'pending', 'Falta Carla';
end $$;

-- Carla intenta rechazar sin motivo y luego acepta
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003c0';
do $$ begin
  begin
    perform public.decidir_gasto(current_setting('t.e1')::uuid, false, '  ');
    raise exception 'Se ha rechazado un gasto sin motivo';
  exception when invalid_parameter_value then null;
  end;
  assert public.decidir_gasto(current_setting('t.e1')::uuid, true) = 'accepted', 'Aceptado por todos';
  assert (select net_cents from public.saldos_grupo(current_setting('t.piso')::uuid)
          where member_id = current_setting('t.p_ana')::uuid) = 5613, 'A Ana le deben 56,13';
  assert (select net_cents from public.saldos_grupo(current_setting('t.piso')::uuid)
          where member_id = current_setting('t.p_carla')::uuid) = -2806, 'Carla debe 28,06';
  assert (select sum(net_cents) from public.saldos_grupo(current_setting('t.piso')::uuid)) = 0,
    'Los saldos del grupo suman cero';
  -- Carla no puede borrar el gasto de Ana
  begin
    perform public.borrar_gasto(current_setting('t.e1')::uuid);
    raise exception 'Carla ha borrado un gasto ajeno';
  exception when insufficient_privilege then null;
  end;
end $$;

-- La observadora ve saldos pero no apunta gastos ni decide
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003d0';
do $$ begin
  assert (select count(*) from public.saldos_grupo(current_setting('t.piso')::uuid)) = 5, 'La observadora ve los saldos';
  begin
    perform public.guardar_gasto(current_setting('t.piso')::uuid, 'Cena', 1000,
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.p_obs'), 'amount_cents', 1000)),
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 1000)));
    raise exception 'La observadora ha apuntado un gasto';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Un extraño no ve nada
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003e0';
do $$ begin
  begin
    perform * from public.saldos_grupo(current_setting('t.piso')::uuid);
    raise exception 'Un extraño ha visto los saldos';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.expenses) = 0, 'Un extraño no ve gastos';
  assert (select count(*) from public.expense_approvals) = 0, 'Un extraño no ve aprobaciones';
end $$;

-- Editar vuelve a dejarlo pendiente; el miembro sin cuenta no tiene que aprobar
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003a0';
select public.guardar_gasto(current_setting('t.piso')::uuid, 'Compra Mercadona', 8420,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 8420)),
  jsonb_build_array(
    jsonb_build_object('member_id', current_setting('t.p_ana'), 'amount_cents', 4210),
    jsonb_build_object('member_id', current_setting('t.p_dani'), 'amount_cents', 4210)),
  'equal', 'supermercado', current_date, null, false, null, current_setting('t.e1')::uuid);
do $$ begin
  assert (select status from public.expenses where id = current_setting('t.e1')::uuid) = 'accepted',
    'Solo participan Ana (que edita) y Dani (sin cuenta): cuenta directamente';
  assert (select version from public.expenses where id = current_setting('t.e1')::uuid) = 2, 'La versión sube al editar';
  assert (select count(*) from public.audit_log where entity = 'expenses' and entity_id = current_setting('t.e1')::uuid) >= 2,
    'El historial guarda la versión anterior';
end $$;

-- Borrar: deja de contar y guarda quién y por qué
select public.borrar_gasto(current_setting('t.e1')::uuid, 'Lo apunté dos veces');
do $$ begin
  assert (select deleted_reason from public.expenses where id = current_setting('t.e1')::uuid) = 'Lo apunté dos veces',
    'Se guarda el motivo del borrado';
  assert (select coalesce(sum(abs(net_cents)), 0) from public.saldos_grupo(current_setting('t.piso')::uuid)) = 0,
    'Un gasto borrado no cuenta';
end $$;

-- =====================================================================
-- Criterio 2: Bruno paga 90 € 50/50 → Ana debe 45 € solo después de aceptarlo
-- =====================================================================
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003b0';
select set_config('t.e2', public.guardar_gasto(current_setting('t.pareja')::uuid, 'Cena aniversario', 9000,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.q_bruno'), 'amount_cents', 9000)),
  jsonb_build_array(
    jsonb_build_object('member_id', current_setting('t.q_ana'), 'amount_cents', 4500, 'weight', 5000),
    jsonb_build_object('member_id', current_setting('t.q_bruno'), 'amount_cents', 4500, 'weight', 5000)),
  'percent', 'restaurantes')::text, true);
do $$ begin
  assert (select net_cents from public.saldos_grupo(current_setting('t.pareja')::uuid)
          where member_id = current_setting('t.q_ana')::uuid) = 0, 'Criterio 2: antes de aceptar, Ana no debe nada';
  begin
    perform public.decidir_gasto(current_setting('t.e2')::uuid, true);
    raise exception 'Bruno ha aprobado su propio gasto';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003a0';
do $$ begin
  assert public.decidir_gasto(current_setting('t.e2')::uuid, true) = 'accepted', 'Ana lo acepta';
  assert (select net_cents from public.saldos_grupo(current_setting('t.pareja')::uuid)
          where member_id = current_setting('t.q_ana')::uuid) = -4500, 'Criterio 2: tras aceptar, Ana debe 45,00';
end $$;

-- Rechazar con motivo: no cuenta
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003b0';
select set_config('t.e3', public.guardar_gasto(current_setting('t.pareja')::uuid, 'Taxi', 2000,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.q_bruno'), 'amount_cents', 2000)),
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.q_ana'), 'amount_cents', 2000)))::text, true);
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003a0';
do $$ begin
  assert public.decidir_gasto(current_setting('t.e3')::uuid, false, 'Ese taxi lo pagué yo') = 'rejected', 'Rechazado';
  assert (select reason from public.expense_approvals where expense_id = current_setting('t.e3')::uuid) = 'Ese taxi lo pagué yo',
    'Se guarda el motivo del rechazo';
  assert (select net_cents from public.saldos_grupo(current_setting('t.pareja')::uuid)
          where member_id = current_setting('t.q_ana')::uuid) = -4500, 'Un gasto rechazado no cuenta';
end $$;

-- =====================================================================
-- Criterio 3: liquidar 26,75 € registra exactamente 26,75 €
-- =====================================================================
-- Grupo con aceptación automática: Bruno paga 53,50 a medias → Ana debe 26,75
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003b0';
select set_config('t.e4', public.guardar_gasto(current_setting('t.auto')::uuid, 'Gasolina', 5350,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.a_bruno'), 'amount_cents', 5350)),
  jsonb_build_array(
    jsonb_build_object('member_id', current_setting('t.a_ana'), 'amount_cents', 2675),
    jsonb_build_object('member_id', current_setting('t.a_bruno'), 'amount_cents', 2675)))::text, true);
do $$ begin
  assert (select status from public.expenses where id = current_setting('t.e4')::uuid) = 'accepted',
    'Con aceptación automática el gasto cuenta al momento';
  assert (select net_cents from public.saldos_grupo(current_setting('t.auto')::uuid)
          where member_id = current_setting('t.a_ana')::uuid) = -2675, 'Ana debe 26,75';
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003a0';
do $$ begin
  -- Pagar de más (el antiguo fallo del doble importe) se rechaza
  begin
    perform public.registrar_liquidacion(current_setting('t.auto')::uuid, current_setting('t.a_ana')::uuid,
      current_setting('t.a_bruno')::uuid, 5350, 'bizum');
    raise exception 'Se ha registrado un pago del doble de la deuda';
  exception when invalid_parameter_value then null;
  end;
  -- Al revés (Bruno no debe nada) tampoco
  begin
    perform public.registrar_liquidacion(current_setting('t.auto')::uuid, current_setting('t.a_bruno')::uuid,
      current_setting('t.a_ana')::uuid, 100, 'bizum');
    raise exception 'Se ha registrado un pago de quien no debe';
  exception when invalid_parameter_value then null;
  end;
end $$;

select set_config('t.s1', public.registrar_liquidacion(current_setting('t.auto')::uuid, current_setting('t.a_ana')::uuid,
  current_setting('t.a_bruno')::uuid, 2675, 'bizum', current_date, 'Bizum del viaje')::text, true);
do $$ begin
  assert (select amount_cents from public.settlements where id = current_setting('t.s1')::uuid) = 2675,
    'Criterio 3: la liquidación es de 26,75 exactos';
  assert (select method from public.settlements where id = current_setting('t.s1')::uuid) = 'bizum', 'Se guarda el método';
  assert (select coalesce(sum(abs(net_cents)), 0) from public.saldos_grupo(current_setting('t.auto')::uuid)) = 0,
    'Todo el mundo queda a cero';
  begin
    perform public.registrar_liquidacion(current_setting('t.auto')::uuid, current_setting('t.a_ana')::uuid,
      current_setting('t.a_bruno')::uuid, 1, 'bizum');
    raise exception 'Se ha pagado un céntimo de más';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Deshacer: la liquidación se anula, no se borra, y la deuda vuelve
select public.anular_liquidacion(current_setting('t.s1')::uuid, 'El Bizum no llegó');
do $$ begin
  assert (select voided_at is not null from public.settlements where id = current_setting('t.s1')::uuid),
    'La liquidación queda anulada en el historial';
  assert (select net_cents from public.saldos_grupo(current_setting('t.auto')::uuid)
          where member_id = current_setting('t.a_ana')::uuid) = -2675, 'La deuda vuelve tras anular';
end $$;

-- =====================================================================
-- Preaprobaciones (coparentalidad)
-- =====================================================================
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003a0';
do $$ begin
  begin
    perform public.guardar_gasto(current_setting('t.copa')::uuid, 'Campamento', 30000,
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.c_ana'), 'amount_cents', 30000)),
      jsonb_build_array(
        jsonb_build_object('member_id', current_setting('t.c_ana'), 'amount_cents', 15000),
        jsonb_build_object('member_id', current_setting('t.c_bruno'), 'amount_cents', 15000)),
      'equal', 'educacion', current_date, null, true);
    raise exception 'Se ha apuntado un extraordinario sin preaprobación';
  exception when invalid_parameter_value then null;
  end;
end $$;
select set_config('t.pre', public.pedir_preaprobacion(current_setting('t.copa')::uuid, 'Campamento de verano', 32000,
  'educacion')::text, true);
do $$ begin
  begin
    perform public.decidir_preaprobacion(current_setting('t.pre')::uuid, true);
    raise exception 'Ana ha aprobado su propia petición';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003b0';
do $$ begin
  assert public.decidir_preaprobacion(current_setting('t.pre')::uuid, true) = 'approved', 'Bruno lo aprueba';
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003a0';
select set_config('t.e5', public.guardar_gasto(current_setting('t.copa')::uuid, 'Campamento', 30000,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.c_ana'), 'amount_cents', 30000)),
  jsonb_build_array(
    jsonb_build_object('member_id', current_setting('t.c_ana'), 'amount_cents', 15000),
    jsonb_build_object('member_id', current_setting('t.c_bruno'), 'amount_cents', 15000)),
  'equal', 'educacion', current_date, null, true, current_setting('t.pre')::uuid)::text, true);
do $$ begin
  assert (select status from public.expenses where id = current_setting('t.e5')::uuid) = 'accepted',
    'Un gasto dentro de lo preaprobado cuenta sin esperar';
  assert (select status from public.expense_preapprovals where id = current_setting('t.pre')::uuid) = 'used',
    'La preaprobación queda usada';
  begin
    perform public.guardar_gasto(current_setting('t.copa')::uuid, 'Campamento 2', 1000,
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.c_ana'), 'amount_cents', 1000)),
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.c_bruno'), 'amount_cents', 1000)),
      'equal', null, current_date, null, true, current_setting('t.pre')::uuid);
    raise exception 'Se ha reutilizado una preaprobación';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Pasarse del importe preaprobado obliga a aceptarlo de forma normal
select public.borrar_gasto(current_setting('t.e5')::uuid, 'Lo vuelvo a apuntar');
select set_config('t.e6', public.guardar_gasto(current_setting('t.copa')::uuid, 'Campamento', 35000,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.c_ana'), 'amount_cents', 35000)),
  jsonb_build_array(
    jsonb_build_object('member_id', current_setting('t.c_ana'), 'amount_cents', 17500),
    jsonb_build_object('member_id', current_setting('t.c_bruno'), 'amount_cents', 17500)),
  'equal', 'educacion', current_date, null, true, current_setting('t.pre')::uuid)::text, true);
do $$ begin
  assert (select status from public.expenses where id = current_setting('t.e6')::uuid) = 'pending',
    'Si supera lo preaprobado, Bruno tiene que aceptarlo';
end $$;

-- =====================================================================
-- Porcentaje acordado (coparentalidad 60/40)
-- =====================================================================
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003a0';
do $$ begin
  begin
    perform public.fijar_porcentajes(current_setting('t.copa')::uuid,
      jsonb_build_object(current_setting('t.c_ana'), 6000, current_setting('t.c_bruno'), 3000));
    raise exception 'Se han guardado porcentajes que no suman 100';
  exception when invalid_parameter_value then null;
  end;
  perform public.fijar_porcentajes(current_setting('t.copa')::uuid,
    jsonb_build_object(current_setting('t.c_ana'), 6000, current_setting('t.c_bruno'), 4000));
  assert (select default_basis_points from public.group_members where id = current_setting('t.c_ana')::uuid) = 6000,
    'Ana queda al 60 %';
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000003b0';
do $$ begin
  begin
    perform public.fijar_porcentajes(current_setting('t.copa')::uuid, '{}'::jsonb);
    raise exception 'Un miembro sin permisos ha cambiado el reparto acordado';
  exception when insufficient_privilege then null;
  end;
end $$;

select 'Fase 3: todas las pruebas pasan' as resultado;
rollback;
