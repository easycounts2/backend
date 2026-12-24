-- =====================================================================
-- Pruebas de la fase 2 del prompt: motor de reglas de aprobación anti-conflicto.
-- Reglas por categoría e importe, plazos, pedir información, silencio pactado,
-- urgentes con recibo posterior y disputas.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000005a0', 'ana5@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000005b0', 'bruno5@example.com', '{"display_name":"Bruno"}');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005a0';
select set_config('t.g', public.crear_grupo('Lucas', 'coparentalidad')::text, true);

reset role;
insert into public.group_members (group_id, user_id, display_name, role) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000005b0', 'Bruno', 'member');
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);
select set_config('t.bruno', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno')::text, true);

-- Ana paga y se reparte a medias.
create function pg_temp.gasto(p_desc text, p_cat text, p_cents bigint, p_id uuid default null) returns uuid
language sql as $$
  select public.guardar_gasto(current_setting('t.g')::uuid, p_desc, p_cents,
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', p_cents)),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', p_cents / 2),
      jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', p_cents - p_cents / 2)),
    'equal', p_cat, current_date, null, false, null, p_id);
$$;
grant execute on function pg_temp.gasto(text, text, bigint, uuid) to authenticated;

-- ---------- Solo admins cambian reglas ----------
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005b0';
do $$ begin
  begin
    perform public.guardar_regla(current_setting('t.g')::uuid, 'preapproved', 'supermercado', 5000::bigint);
    raise exception 'Bruno ha podido crear una regla sin ser admin';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005a0';
do $$ begin
  begin
    perform public.guardar_regla(current_setting('t.g')::uuid, 'urgent', 'salud');
    raise exception 'Regla urgente sin días aceptada';
  exception when invalid_parameter_value then null;
  end;
end $$;
select set_config('t.r_super', public.guardar_regla(current_setting('t.g')::uuid, 'preapproved', 'supermercado', 5000::bigint)::text, true);
select public.guardar_regla(current_setting('t.g')::uuid, 'urgent', 'salud', null, 7::smallint);
select public.guardar_regla(current_setting('t.g')::uuid, 'inform', 'ocio');

-- ---------- Preaprobado bajo umbral; por encima, pedir permiso con plazo ----------
select set_config('t.e1', pg_temp.gasto('Compra pequeña', 'supermercado', 3000)::text, true);
select set_config('t.e2', pg_temp.gasto('Compra grande', 'supermercado', 8000)::text, true);
do $$ declare e public.expenses; begin
  select * into e from public.expenses where id = current_setting('t.e1')::uuid;
  if e.status <> 'accepted' or e.approval_mode <> 'preapproved' or e.rule_id is null then
    raise exception 'Bajo umbral debería contar ya: % %', e.status, e.approval_mode; end if;
  select * into e from public.expenses where id = current_setting('t.e2')::uuid;
  if e.status <> 'pending' or e.approval_mode <> 'ask' or e.decide_by is null
     or e.decide_by < now() + interval '2 days 23 hours' then
    raise exception 'Sobre el umbral debería pedir permiso con plazo de 3 días: % % %', e.status, e.approval_mode, e.decide_by; end if;
end $$;

-- La misma regla (categoría + umbral) se actualiza en vez de duplicarse.
do $$ begin
  if public.guardar_regla(current_setting('t.g')::uuid, 'preapproved', 'supermercado', 5000::bigint)
     <> current_setting('t.r_super')::uuid then raise exception 'Regla duplicada'; end if;
end $$;

-- ---------- Pedir información sin rechazar ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005b0';
do $$ begin
  begin
    perform public.pedir_informacion(current_setting('t.e2')::uuid, '?');
    raise exception 'Pregunta vacía aceptada';
  exception when invalid_parameter_value then null;
  end;
end $$;
select public.pedir_informacion(current_setting('t.e2')::uuid, '¿Qué incluye? ¿Hay ticket?');
do $$ begin
  if (select status from public.expenses where id = current_setting('t.e2')::uuid) <> 'pending' then
    raise exception 'Pedir información no debe cambiar a aceptado ni rechazado'; end if;
  if (select decision::text from public.expense_approvals where expense_id = current_setting('t.e2')::uuid) <> 'info' then
    raise exception 'La aprobación debería quedar en «info»'; end if;
  begin
    perform public.responder_informacion(current_setting('t.e2')::uuid, 'Yo no lo apunté');
    raise exception 'Bruno ha respondido a un gasto que no es suyo';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005a0';
select public.responder_informacion(current_setting('t.e2')::uuid, 'Pañales y leche; ticket adjunto');
do $$ begin
  if (select decision from public.expense_approvals where expense_id = current_setting('t.e2')::uuid) is not null then
    raise exception 'Tras responder, vuelve a estar pendiente de decidir'; end if;
  if (select count(*) from public.expense_messages where expense_id = current_setting('t.e2')::uuid) <> 2 then
    raise exception 'El historial debe tener pregunta y respuesta'; end if;
end $$;

-- ---------- Silencio pactado: solo si lo aceptan todos ----------
reset role;
update public.expenses set decide_by = now() - interval '1 minute' where id = current_setting('t.e2')::uuid;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005a0';
do $$ begin
  if public.pactar_silencio(current_setting('t.g')::uuid, true) then
    raise exception 'Con un solo acuerdo el silencio no puede estar activo'; end if;
  perform public.revisar_plazos(current_setting('t.g')::uuid);
  if (select status from public.expenses where id = current_setting('t.e2')::uuid) <> 'pending' then
    raise exception 'Sin acuerdo de todos, el plazo vencido no acepta nada'; end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005b0';
do $$ begin
  if not public.pactar_silencio(current_setting('t.g')::uuid, true) then
    raise exception 'Con los dos acuerdos el silencio debería estar activo'; end if;
  if public.revisar_plazos(current_setting('t.g')::uuid) <> 1 then
    raise exception 'Debería aplicar un plazo vencido'; end if;
  if (select status from public.expenses where id = current_setting('t.e2')::uuid) <> 'accepted' then
    raise exception 'Con silencio pactado y plazo vencido, cuenta como aceptado'; end if;
  if not (select by_silence from public.expense_approvals where expense_id = current_setting('t.e2')::uuid) then
    raise exception 'Hay que guardar que se aceptó por silencio'; end if;
  -- Cualquiera puede retirarlo y deja de aplicarse.
  if public.pactar_silencio(current_setting('t.g')::uuid, false) then
    raise exception 'Al retirar un acuerdo el silencio se desactiva'; end if;
end $$;

-- ---------- Urgente con recibo posterior ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005a0';
select set_config('t.e3', pg_temp.gasto('Urgencias pediatría', 'salud', 6000)::text, true);
do $$ declare e public.expenses; begin
  select * into e from public.expenses where id = current_setting('t.e3')::uuid;
  if e.status <> 'accepted' or e.approval_mode <> 'urgent' or e.doc_due <> (now() at time zone 'Europe/Madrid')::date + 7 then
    raise exception 'Urgente: cuenta ya y pide recibo en 7 días: % % %', e.status, e.approval_mode, e.doc_due; end if;
end $$;
reset role;
update public.expenses set doc_due = current_date - 1 where id = current_setting('t.e3')::uuid;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005b0';
select public.revisar_plazos(current_setting('t.g')::uuid);
do $$ declare e public.expenses; begin
  select * into e from public.expenses where id = current_setting('t.e3')::uuid;
  if e.status <> 'pending' or e.approval_mode <> 'ask' then
    raise exception 'Sin recibo a tiempo, el urgente pasa a pedir permiso: % %', e.status, e.approval_mode; end if;
  if not exists (select 1 from public.expense_approvals where expense_id = e.id
                 and member_id = current_setting('t.bruno')::uuid and decision is null) then
    raise exception 'Bruno tiene que poder decidirlo'; end if;
end $$;

-- ---------- Solo informar y disputa ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005a0';
select set_config('t.e4', pg_temp.gasto('Cine', 'ocio', 2000)::text, true);
do $$ begin
  if (select status from public.expenses where id = current_setting('t.e4')::uuid) <> 'accepted' then
    raise exception 'Solo informar: cuenta al guardarlo'; end if;
  begin
    perform public.disputar_gasto(current_setting('t.e4')::uuid, 'Me lo disputo yo');
    raise exception 'Quien lo apuntó no puede disputarlo';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005b0';
do $$ declare before bigint; after bigint; begin
  select net_cents into before from public.saldos_grupo(current_setting('t.g')::uuid)
   where member_id = current_setting('t.bruno')::uuid;
  perform public.disputar_gasto(current_setting('t.e4')::uuid, 'No fui al cine ese día');
  if (select status from public.expenses where id = current_setting('t.e4')::uuid) <> 'disputed' then
    raise exception 'Debería quedar en disputa'; end if;
  select net_cents into after from public.saldos_grupo(current_setting('t.g')::uuid)
   where member_id = current_setting('t.bruno')::uuid;
  if after - before <> 1000 then raise exception 'En disputa no cuenta: % → %', before, after; end if;
  perform public.retirar_disputa(current_setting('t.e4')::uuid);
  if (select status from public.expenses where id = current_setting('t.e4')::uuid) <> 'accepted' then
    raise exception 'Al retirar la disputa vuelve a contar'; end if;
  perform public.disputar_gasto(current_setting('t.e4')::uuid, 'Fueron 15 €, no 20 €');
end $$;

-- Ana lo corrige: vuelve a pedir permiso aunque la regla sea «solo informar».
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000005a0';
select pg_temp.gasto('Cine', 'ocio', 1500, current_setting('t.e4')::uuid);
do $$ declare e public.expenses; begin
  select * into e from public.expenses where id = current_setting('t.e4')::uuid;
  if e.status <> 'pending' or e.approval_mode <> 'ask' or e.disputed_by is not null then
    raise exception 'Tras corregir un gasto disputado debe pedir permiso: % %', e.status, e.approval_mode; end if;
  if not exists (select 1 from public.expense_messages where expense_id = e.id and kind = 'system') then
    raise exception 'Falta el aviso de corrección en el historial'; end if;
end $$;

-- ---------- Sin acceso directo ----------
do $$ begin
  begin
    insert into public.approval_rules (group_id, mode) values (current_setting('t.g')::uuid, 'preapproved');
    raise exception 'Se ha podido insertar una regla a mano';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.expense_messages (expense_id, group_id, kind, body)
    values (current_setting('t.e4')::uuid, current_setting('t.g')::uuid, 'system', 'falso');
    raise exception 'Se ha podido insertar un mensaje a mano';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
\echo 'fase2_reglas: OK'
