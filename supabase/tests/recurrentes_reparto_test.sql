-- =====================================================================
-- Recurrentes con reparto y recibo que se puede quitar:
--   · 70/30 al céntimo, con los céntimos sueltos al mayor resto; los porcentajes tienen que sumar 100.
--   · Si alguien sale, su parte se reparte en la misma proporción.
--   · Quien creó un recurrente puede borrar su cuenta, y la regla se para.
--   · Un recibo se quita mientras nadie más haya decidido; después no, ni borrando el archivo.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a7', 'ana-p@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000b7', 'bruno-p@example.com', '{"display_name":"Bruno"}');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a7';
select set_config('t.g', public.crear_grupo('Los peques', 'coparentalidad')::text, true);
reset role;
insert into public.group_members (group_id, user_id, display_name, role) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000000b7', 'Bruno', 'admin'),
  (current_setting('t.g')::uuid, null, 'Carla', 'member');
select set_config('t.' || lower(display_name), id::text, true) from public.group_members
where group_id = current_setting('t.g')::uuid;
grant delete on storage.objects to authenticated;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a7';
do $$
declare
  g uuid := current_setting('t.g')::uuid; ana uuid := current_setting('t.ana')::uuid;
  bruno uuid := current_setting('t.bruno')::uuid; carla uuid := current_setting('t.carla')::uuid;
  rid uuid; e public.expenses;
begin
  -- 100,01 € al 70/30: 70,007 y 30,003. El céntimo suelto es de quien tiene el mayor resto: Ana.
  rid := public.guardar_recurrente(g, 'Colegio', 10001, ana, array[bruno, ana], 'monthly', current_date,
                                   p_weights => array[3000, 7000]);
  if public.generar_recurrentes(g) <> 1 then raise exception 'No ha apuntado el gasto'; end if;
  select * into e from public.expenses where recurring_id = rid;
  if e.split <> 'percent' or e.status <> 'pending' then raise exception 'Reparto o estado mal: % %', e.split, e.status; end if;
  if (select amount_cents from public.expense_shares where expense_id = e.id and member_id = ana) <> 7001
     or (select amount_cents from public.expense_shares where expense_id = e.id and member_id = bruno) <> 3000 then
    raise exception 'El 70/30 no cuadra al céntimo';
  end if;
  if (select weight from public.expense_shares where expense_id = e.id and member_id = bruno) <> 3000 then
    raise exception 'El gasto no recuerda el porcentaje';
  end if;

  begin
    perform public.guardar_recurrente(g, 'Mal', 100, ana, array[bruno, ana], 'monthly', current_date,
                                      p_weights => array[3000, 6000]);
    raise exception 'Ha dejado guardar porcentajes que no suman 100';
  exception when invalid_parameter_value then null;
  end;
  -- Con el parámetro de menos, a partes iguales como siempre.
  rid := public.guardar_recurrente(g, 'Tres', 1000, ana, array[bruno, ana, carla], 'monthly', current_date);
  perform public.generar_recurrentes(g);
  if (select sum(s.amount_cents) from public.expense_shares s join public.expenses x on x.id = s.expense_id
      where x.recurring_id = rid) <> 1000 then raise exception 'A partes iguales no suma el total'; end if;

  -- 50/30/20 y se va quien tenía el 50: queda 60/40.
  rid := public.guardar_recurrente(g, 'Piso', 10000, ana, array[carla, ana, bruno], 'monthly', current_date,
                                   p_weights => array[5000, 3000, 2000]);
  perform set_config('t.r', rid::text, true);
end $$;
reset role;
update public.group_members set left_at = now() where id = current_setting('t.carla')::uuid;
set local role authenticated;
do $$
begin
  perform public.generar_recurrentes(current_setting('t.g')::uuid);
  if (select s.amount_cents from public.expense_shares s join public.expenses x on x.id = s.expense_id
      where x.recurring_id = current_setting('t.r')::uuid and s.member_id = current_setting('t.ana')::uuid) <> 6000 then
    raise exception 'Al salir alguien, la proporción no se mantiene';
  end if;
end $$;

-- ---------- Recibo ----------
do $$
declare
  g uuid := current_setting('t.g')::uuid; ana uuid := current_setting('t.ana')::uuid;
  bruno uuid := current_setting('t.bruno')::uuid; e uuid; p text; p2 text; n integer;
begin
  e := public.guardar_gasto(g, 'Dentista', 1000,
         jsonb_build_array(jsonb_build_object('member_id', ana, 'amount_cents', 1000)),
         jsonb_build_array(jsonb_build_object('member_id', ana, 'amount_cents', 500),
                           jsonb_build_object('member_id', bruno, 'amount_cents', 500)));
  p := g || '/' || e || '/uno.jpg'; p2 := g || '/' || e || '/dos.jpg';
  insert into storage.objects (bucket_id, name, owner) values
    ('receipts', p, '00000000-0000-0000-0000-0000000000a7'), ('receipts', p2, '00000000-0000-0000-0000-0000000000a7');
  perform public.adjuntar_recibo(e, p);
  delete from storage.objects where name = p; get diagnostics n = row_count;
  if n <> 0 then raise exception 'Se ha borrado un recibo que se está usando'; end if;
  if public.quitar_recibo(e) <> p then raise exception 'No devuelve la ruta'; end if;
  delete from storage.objects where name = p; get diagnostics n = row_count;
  if n <> 1 then raise exception 'No deja borrar el archivo del recibo quitado'; end if;
  perform public.adjuntar_recibo(e, p2);
  perform set_config('t.e', e::text, true); perform set_config('t.p2', p2, true);
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b7';
select public.decidir_gasto(current_setting('t.e')::uuid, true);
-- El registro encadenado se escribe al confirmar; aquí todo es una sola transacción.
set constraints all immediate;
set constraints all deferred;
do $$
declare n integer;
begin
  delete from storage.objects where name = current_setting('t.p2'); get diagnostics n = row_count;
  if n <> 0 then raise exception 'Bruno ha borrado un archivo de Ana'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a7';
do $$
declare e uuid := current_setting('t.e')::uuid; p3 text := current_setting('t.g') || '/' || current_setting('t.e') || '/tres.jpg'; n integer;
begin
  begin
    perform public.quitar_recibo(e);
    raise exception 'Se ha quitado un recibo ya aceptado';
  exception when invalid_parameter_value then null;
  end;
  -- Cambiarlo sí se puede, pero el anterior no desaparece.
  insert into storage.objects (bucket_id, name, owner) values ('receipts', p3, '00000000-0000-0000-0000-0000000000a7');
  perform public.adjuntar_recibo(e, p3);
  delete from storage.objects where name = current_setting('t.p2'); get diagnostics n = row_count;
  if n <> 0 then raise exception 'Se ha hecho desaparecer el recibo que se aceptó'; end if;
end $$;

-- ---------- Borrar la cuenta con recurrentes ----------
select public.borrar_mi_cuenta();
reset role;
do $$
begin
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000a7') then
    raise exception 'La cuenta sigue ahí';
  end if;
  if not exists (select 1 from public.recurring_expenses where id = current_setting('t.r')::uuid and created_by is null) then
    raise exception 'La regla debería quedarse, sin autor';
  end if;
  update public.recurring_expenses set next_on = current_date;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b7';
do $$
begin
  if public.generar_recurrentes(current_setting('t.g')::uuid) <> 0 then raise exception 'Una regla sin autor ha apuntado gastos'; end if;
  if exists (select 1 from public.recurring_expenses where active) then raise exception 'La regla sin autor sigue activa'; end if;
end $$;
reset role;
do $$
begin
  if has_function_privilege('anon', 'public.quitar_recibo(uuid)', 'execute')
     or has_function_privilege('authenticated', 'private.generar_recurrentes_de(uuid)', 'execute') then
    raise exception 'Permisos de más';
  end if;
end $$;
rollback;
\echo 'recurrentes_reparto: OK'
