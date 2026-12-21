-- =====================================================================
-- Pruebas de la fase 2 del prompt: hijos, reparto pactado por categoría o hijo,
-- presupuesto mensual y cierre de mes con huella verificable.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000006a0', 'ana6@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000006b0', 'bruno6@example.com', '{"display_name":"Bruno"}');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006a0';
select set_config('t.g', public.crear_grupo('Casa de Lucas', 'coparentalidad')::text, true);

reset role;
insert into public.group_members (group_id, user_id, display_name, role) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000006b0', 'Bruno', 'member');
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);
select set_config('t.bruno', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno')::text, true);
select set_config('t.mes', (date_trunc('month', current_date) - interval '1 month')::date::text, true);

-- Ana paga; reparto 70/30 en importes.
create function pg_temp.gasto(p_desc text, p_cat text, p_cents bigint, p_day date) returns uuid
language sql as $$
  select public.guardar_gasto(current_setting('t.g')::uuid, p_desc, p_cents,
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', p_cents)),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', p_cents * 7 / 10),
      jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', p_cents - p_cents * 7 / 10)),
    'exact', p_cat, p_day, null, false, null, null);
$$;
grant execute on function pg_temp.gasto(text, text, bigint, date) to authenticated;

-- ---------- Hijos: solo admin, sin duplicados ----------
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006b0';
do $$ begin
  begin
    perform public.guardar_hijo(current_setting('t.g')::uuid, 'Lucas');
    raise exception 'Bruno ha añadido un hijo sin ser admin';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006a0';
select set_config('t.lucas', public.guardar_hijo(current_setting('t.g')::uuid, 'Lucas')::text, true);
select set_config('t.marta', public.guardar_hijo(current_setting('t.g')::uuid, 'Marta')::text, true);
do $$ begin
  begin
    perform public.guardar_hijo(current_setting('t.g')::uuid, ' lucas ');
    raise exception 'Nombre duplicado aceptado';
  exception when unique_violation then null;
  end;
end $$;
do $$ begin
  begin
    insert into public.group_children (group_id, name) values (current_setting('t.g')::uuid, 'Directo');
    raise exception 'Insert directo en group_children permitido';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------- Reparto pactado: debe sumar 100 % y solo admin ----------
do $$ begin
  begin
    perform public.fijar_reparto_pactado(current_setting('t.g')::uuid, 'salud', current_setting('t.lucas')::uuid,
      jsonb_build_object(current_setting('t.ana'), 7000, current_setting('t.bruno'), 2000));
    raise exception 'Reparto que no suma 100 aceptado';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.fijar_reparto_pactado(current_setting('t.g')::uuid, null, null,
      jsonb_build_object(current_setting('t.ana'), 5000, current_setting('t.bruno'), 5000));
    raise exception 'Reparto sin categoría ni hijo aceptado';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.fijar_reparto_pactado(current_setting('t.g')::uuid, 'salud', null,
      jsonb_build_object(current_setting('t.ana'), 5000, gen_random_uuid()::text, 5000));
    raise exception 'Persona ajena aceptada';
  exception when invalid_parameter_value then null;
  end;
end $$;
select public.fijar_reparto_pactado(current_setting('t.g')::uuid, 'salud', current_setting('t.lucas')::uuid,
  jsonb_build_object(current_setting('t.ana'), 7000, current_setting('t.bruno'), 3000));
-- Volver a fijarlo lo sustituye (no duplica).
select public.fijar_reparto_pactado(current_setting('t.g')::uuid, 'salud', current_setting('t.lucas')::uuid,
  jsonb_build_object(current_setting('t.ana'), 6000, current_setting('t.bruno'), 4000));
do $$ begin
  if (select count(*) from public.split_presets where group_id = current_setting('t.g')::uuid) <> 2
     or (select basis_points from public.split_presets where member_id = current_setting('t.ana')::uuid) <> 6000 then
    raise exception 'El reparto pactado no se ha sustituido bien';
  end if;
end $$;
select public.fijar_reparto_pactado(current_setting('t.g')::uuid, 'salud', current_setting('t.lucas')::uuid, '{}'::jsonb);
do $$ begin
  if exists (select 1 from public.split_presets where group_id = current_setting('t.g')::uuid) then
    raise exception '{} debería quitar el reparto'; end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006b0';
do $$ begin
  begin
    perform public.fijar_reparto_pactado(current_setting('t.g')::uuid, 'salud', null,
      jsonb_build_object(current_setting('t.ana'), 5000, current_setting('t.bruno'), 5000));
    raise exception 'Bruno ha fijado un reparto sin ser admin';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.fijar_presupuesto(current_setting('t.g')::uuid, null, 50000::bigint);
    raise exception 'Bruno ha fijado un presupuesto sin ser admin';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------- Presupuesto: upsert y quitar ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006a0';
select public.fijar_presupuesto(current_setting('t.g')::uuid, null, 50000::bigint);
select public.fijar_presupuesto(current_setting('t.g')::uuid, null, 60000::bigint);
select public.fijar_presupuesto(current_setting('t.g')::uuid, 'salud', 10000::bigint);
do $$ begin
  if (select count(*) from public.group_budgets where group_id = current_setting('t.g')::uuid) <> 2
     or (select amount_cents from public.group_budgets where group_id = current_setting('t.g')::uuid and category is null) <> 60000 then
    raise exception 'Presupuesto mal guardado'; end if;
  begin
    perform public.fijar_presupuesto(current_setting('t.g')::uuid, 'ocio', 0::bigint);
    raise exception 'Presupuesto 0 aceptado';
  exception when invalid_parameter_value then null;
  end;
end $$;
select public.fijar_presupuesto(current_setting('t.g')::uuid, 'salud', null);
do $$ begin
  if (select count(*) from public.group_budgets where group_id = current_setting('t.g')::uuid) <> 1 then
    raise exception 'null debería quitar el presupuesto'; end if;
end $$;

-- ---------- Gastos del mes pasado y asignar hijo ----------
select set_config('t.e1', pg_temp.gasto('Pediatra', 'salud', 8420, current_setting('t.mes')::date + 3)::text, true);
select set_config('t.e2', pg_temp.gasto('Zapatos', 'ropa', 4000, current_setting('t.mes')::date + 10)::text, true);
select set_config('t.e3', pg_temp.gasto('Excursión', 'ocio', 2500, current_setting('t.mes')::date + 12)::text, true);
select public.asignar_hijo(current_setting('t.e1')::uuid, current_setting('t.lucas')::uuid);
select public.asignar_hijo(current_setting('t.e2')::uuid, current_setting('t.marta')::uuid);

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006b0';
do $$ begin
  begin
    perform public.asignar_hijo(current_setting('t.e1')::uuid, null);
    raise exception 'Bruno ha cambiado el hijo de un gasto ajeno';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Bruno acepta dos; el tercero queda pendiente.
select public.decidir_gasto(current_setting('t.e1')::uuid, true);
select public.decidir_gasto(current_setting('t.e2')::uuid, true);

-- ---------- Cierre de mes ----------
do $$ begin
  begin
    perform public.cerrar_mes(current_setting('t.g')::uuid, current_date);
    raise exception 'Se ha podido cerrar el mes en curso';
  exception when invalid_parameter_value then null;
  end;
end $$;
select set_config('t.c', public.cerrar_mes(current_setting('t.g')::uuid, current_setting('t.mes')::date + 20)::text, true);
do $$ declare c public.month_closings; begin
  select * into c from public.month_closings where id = current_setting('t.c')::uuid;
  if c.month <> current_setting('t.mes')::date then raise exception 'Mes mal normalizado: %', c.month; end if;
  if (c.snapshot->>'total_cents')::bigint <> 12420 or (c.snapshot->>'expenses')::int <> 2
     or (c.snapshot->>'pending')::int <> 1 then
    raise exception 'Totales del cierre mal: %', c.snapshot; end if;
  if (c.snapshot->'by_child'->>'Lucas')::bigint <> 8420 or (c.snapshot->'by_child'->>'Marta')::bigint <> 4000 then
    raise exception 'Totales por hijo mal: %', c.snapshot->'by_child'; end if;
  if (c.snapshot->'by_member'->'Ana'->>'paid')::bigint <> 12420
     or (c.snapshot->'by_member'->'Bruno'->>'owed')::bigint <> (8420 - 8420 * 7 / 10) + (4000 - 4000 * 7 / 10) then
    raise exception 'Totales por persona mal: %', c.snapshot->'by_member'; end if;
  if length(c.hash) <> 64 then raise exception 'Huella no es SHA-256'; end if;
  if not public.verificar_cierre(c.id) then raise exception 'La verificación falla con la foto intacta'; end if;
  begin
    perform public.cerrar_mes(current_setting('t.g')::uuid, current_setting('t.mes')::date);
    raise exception 'Mes cerrado dos veces';
  exception when unique_violation then null;
  end;
  begin
    update public.month_closings set snapshot = '{}'::jsonb where id = c.id;
    if found then raise exception 'La app ha podido cambiar un cierre'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;

-- Si alguien con acceso total manipula la foto, la verificación lo detecta.
reset role;
update public.month_closings set snapshot = jsonb_set(snapshot, '{total_cents}', '1') where id = current_setting('t.c')::uuid;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006b0';
do $$ begin
  if public.verificar_cierre(current_setting('t.c')::uuid) then
    raise exception 'La verificación no detecta una foto manipulada'; end if;
end $$;

-- Ajenos no ven ni verifican.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009f9';
do $$ begin
  if public.verificar_cierre(current_setting('t.c')::uuid) is not null then
    raise exception 'Un ajeno puede verificar el cierre'; end if;
  if exists (select 1 from public.month_closings) or exists (select 1 from public.group_children) then
    raise exception 'Un ajeno ve datos del grupo'; end if;
end $$;

-- Archivar un hijo no borra la asignación de sus gastos.
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006a0';
select public.archivar_hijo(current_setting('t.marta')::uuid);
do $$ begin
  if (select child_id from public.expenses where id = current_setting('t.e2')::uuid) is distinct from current_setting('t.marta')::uuid then
    raise exception 'Archivar ha quitado el hijo del gasto'; end if;
  -- Con Marta archivada se puede volver a crear el nombre.
  perform public.guardar_hijo(current_setting('t.g')::uuid, 'Marta');
end $$;

\echo 'fase2_presupuesto OK'
rollback;
