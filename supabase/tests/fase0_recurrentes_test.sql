-- =====================================================================
-- Pruebas de gastos recurrentes:
--   · Un alquiler mensual desde hace 2 meses genera 3 gastos, sin fechas futuras.
--   · Generar dos veces no duplica nada.
--   · 100,00 € entre 3 cuadra al céntimo (33,34 + 33,33 + 33,33).
--   · El gasto generado NO cuenta hasta que lo acepta la otra persona (silencio ≠ aceptación).
--   · 31 de enero → 28/29 de febrero → 31 de marzo.
--   · Pausar detiene; reanudar no recupera lo pasado en pausa. Nadie de fuera la ve ni la toca.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a2', 'ana-r@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'bruno-r@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'xavi-r@example.com', '{"display_name":"Xavi"}');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
select set_config('t.g', public.crear_grupo('Piso', 'piso')::text, true);

reset role;
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000000b2', 'Bruno', 'member');
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g')::uuid, null, 'Carla', 'member');
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);
select set_config('t.bruno', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno')::text, true);
select set_config('t.carla', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Carla')::text, true);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
do $$
declare
  rid uuid; rid2 uuid; made integer; k uuid := '33333333-3333-3333-3333-333333333333';
  members uuid[] := array[current_setting('t.ana')::uuid, current_setting('t.bruno')::uuid, current_setting('t.carla')::uuid];
begin
  rid := public.guardar_recurrente(current_setting('t.g')::uuid, 'Alquiler', 10000, current_setting('t.ana')::uuid,
           members, 'monthly', (current_date - interval '2 months')::date, 'Casa', null, k);
  rid2 := public.guardar_recurrente(current_setting('t.g')::uuid, 'Alquiler', 10000, current_setting('t.ana')::uuid,
           members, 'monthly', (current_date - interval '2 months')::date, 'Casa', null, k);
  if rid <> rid2 then raise exception 'La regla reenviada se ha duplicado'; end if;
  perform set_config('t.r', rid::text, true);

  made := public.generar_recurrentes(current_setting('t.g')::uuid);
  if made <> 3 then raise exception 'Debería generar 3 gastos y ha generado %', made; end if;
  made := public.generar_recurrentes(current_setting('t.g')::uuid);
  if made <> 0 then raise exception 'Generar dos veces ha duplicado % gastos', made; end if;
  if exists (select 1 from public.expenses where recurring_id = rid and spent_at > current_date) then
    raise exception 'Se ha apuntado un gasto con fecha futura';
  end if;
  if (select next_on from public.recurring_expenses where id = rid) <= current_date then
    raise exception 'La próxima fecha no ha avanzado';
  end if;

  -- Al céntimo
  if exists (select 1 from public.expenses e where e.recurring_id = rid and
             (select sum(amount_cents) from public.expense_shares s where s.expense_id = e.id) <> 10000) then
    raise exception 'El reparto no suma 100,00';
  end if;
  if (select array_agg(s.amount_cents order by s.amount_cents desc)::text from public.expense_shares s
      join public.expenses e on e.id = s.expense_id where e.recurring_id = rid and e.spent_at = current_date - interval '2 months')
     <> '{3334,3333,3333}' then
    raise exception 'El reparto de 100 entre 3 no es 33,34 + 33,33 + 33,33';
  end if;

  -- Pendiente hasta que Bruno acepte: el saldo de Bruno sigue a cero
  if exists (select 1 from public.expenses where recurring_id = rid and status <> 'pending') then
    raise exception 'Un gasto recurrente ha contado sin que Bruno lo acepte';
  end if;
  if (select net_cents from public.saldos_grupo(current_setting('t.g')::uuid) where member_id = current_setting('t.bruno')::uuid) <> 0 then
    raise exception 'El saldo de Bruno ha cambiado sin aceptar';
  end if;
end $$;

-- Bruno acepta uno: entonces sí cuenta
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$
declare eid uuid;
begin
  select id into eid from public.expenses where recurring_id = current_setting('t.r')::uuid order by spent_at limit 1;
  perform public.decidir_gasto(eid, true);
  if (select status from public.expenses where id = eid) <> 'accepted' then
    raise exception 'Tras aceptar, el gasto debería contar';
  end if;
  -- Lo que Bruno debe es exactamente su parte de ese gasto (33,33 o 33,34: el céntimo sobrante
  -- va a quien toque por orden estable).
  if (select net_cents from public.saldos_grupo(current_setting('t.g')::uuid) where member_id = current_setting('t.bruno')::uuid)
     <> -(select amount_cents from public.expense_shares where expense_id = eid and member_id = current_setting('t.bruno')::uuid) then
    raise exception 'Bruno debería deber exactamente su parte';
  end if;
  if (select amount_cents from public.expense_shares where expense_id = eid and member_id = current_setting('t.bruno')::uuid)
     not in (3333, 3334) then
    raise exception 'La parte de Bruno no es 33,33 ni 33,34';
  end if;
  -- Bruno no creó la regla y no es administrador: no puede pausarla
  begin
    perform public.pausar_recurrente(current_setting('t.r')::uuid, false);
    raise exception 'Bruno ha podido pausar una regla ajena';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Fin de mes: 31 ene → 28/29 feb → 31 mar
reset role;
select set_config('t.d0', private.recurring_date('2027-01-31', 'monthly', 0)::text, true);
do $$
begin
  if private.recurring_date('2027-01-31', 'monthly', 1) <> '2027-02-28' then raise exception 'Febrero mal'; end if;
  if private.recurring_date('2027-01-31', 'monthly', 2) <> '2027-03-31' then raise exception 'Marzo mal'; end if;
  if private.recurring_date('2028-01-31', 'monthly', 1) <> '2028-02-29' then raise exception 'Bisiesto mal'; end if;
  if private.recurring_date('2027-01-01', 'weekly', 2) <> '2027-01-15' then raise exception 'Semanal mal'; end if;
end $$;

-- Pausar y reanudar
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a2';
do $$
declare rid uuid; made integer;
begin
  rid := public.guardar_recurrente(current_setting('t.g')::uuid, 'Gimnasio', 3000, current_setting('t.ana')::uuid,
           array[current_setting('t.ana')::uuid], 'weekly', (current_date - 21)::date);
  perform public.pausar_recurrente(rid, false);
  made := public.generar_recurrentes(current_setting('t.g')::uuid);
  if made <> 0 then raise exception 'Una regla en pausa ha generado gastos'; end if;
  perform public.pausar_recurrente(rid, true);
  if (select next_on from public.recurring_expenses where id = rid) < current_date then
    raise exception 'Reanudar ha recuperado fechas pasadas';
  end if;
  perform public.borrar_recurrente(rid);
  if (select deleted_at from public.recurring_expenses where id = rid) is null then raise exception 'No se ha borrado'; end if;
end $$;

-- Alguien de fuera ni la ve ni puede generar
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e2';
do $$
begin
  if exists (select 1 from public.recurring_expenses) then raise exception 'Xavi ve reglas de otro grupo'; end if;
  if public.generar_recurrentes(current_setting('t.g')::uuid) <> 0 then raise exception 'Xavi ha generado gastos'; end if;
  begin
    perform public.guardar_recurrente(current_setting('t.g')::uuid, 'X', 100, current_setting('t.ana')::uuid,
              array[current_setting('t.ana')::uuid], 'monthly', current_date);
    raise exception 'Xavi ha creado una regla en un grupo ajeno';
  exception when insufficient_privilege then null;
  end;
end $$;

-- anon no puede ejecutar
reset role;
do $$
begin
  if has_function_privilege('anon', 'public.generar_recurrentes(uuid)', 'execute') then
    raise exception 'anon puede generar recurrentes';
  end if;
end $$;

rollback;
\echo 'fase0_recurrentes: OK'
