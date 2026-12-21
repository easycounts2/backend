-- =====================================================================
-- Fase 4 · Varias divisas: el original, el tipo y su fecha se guardan; el saldo sigue en la divisa del grupo.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000004a1', 'ana4@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000004b1', 'bruno4@example.com', '{"display_name":"Bruno"}');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000004a1';
select set_config('t.g', public.crear_grupo('Viaje a Londres', 'viaje')::text, true);

reset role;
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000004b1', 'Bruno', 'member');
update public.groups set auto_accept = true where id = current_setting('t.g')::uuid;
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);
select set_config('t.bruno', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno')::text, true);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000004a1';
do $$
declare
  g uuid := current_setting('t.g')::uuid;
  -- 80,00 £ a 1,1925 €/£ = 95,40 €
  payers jsonb := jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 9540));
  shares jsonb := jsonb_build_array(
    jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 4770),
    jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 4770));
  e uuid;
  r public.expenses;
  net bigint;
begin
  e := public.guardar_gasto(g, 'Cena en el pub', 9540, payers, shares,
         p_orig_amount_cents => 8000, p_orig_currency => 'gbp', p_fx_rate => 1.1925,
         p_fx_date => current_date - 1, p_fx_source => 'ecb');
  select * into r from public.expenses where id = e;
  if r.orig_amount_cents <> 8000 or r.orig_currency <> 'GBP' or r.fx_rate <> 1.1925 or r.fx_source <> 'ecb'
     or r.fx_date <> current_date - 1 or r.currency <> 'EUR' or r.amount_cents <> 9540 then
    raise exception 'No se ha guardado bien el original: %', row_to_json(r);
  end if;
  select -net_cents into net from public.saldos_grupo(g) where member_id = current_setting('t.bruno')::uuid;
  if net <> 4770 then raise exception 'Bruno debería deber 47,70 € y debe %', net; end if;

  -- Importe que no sale del tipo: rechazado
  begin
    perform public.guardar_gasto(g, 'Mal', 9000,
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 9000)),
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 9000)),
      p_orig_amount_cents => 8000, p_orig_currency => 'GBP', p_fx_rate => 1.1925, p_fx_date => current_date);
    raise exception 'Se aceptó un importe que no cuadra con el tipo';
  exception when invalid_parameter_value then null;
  end;

  -- Misma divisa que el grupo, tipo negativo, fecha futura u origen raro: rechazados
  begin
    perform public.guardar_gasto(g, 'Mal', 8000, jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 8000)), jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 8000)),
      p_orig_amount_cents => 8000, p_orig_currency => 'EUR', p_fx_rate => 1, p_fx_date => current_date);
    raise exception 'Se aceptó la divisa del grupo como original';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.guardar_gasto(g, 'Mal', 9540, payers, shares,
      p_orig_amount_cents => 8000, p_orig_currency => 'GBP', p_fx_rate => 1.1925, p_fx_date => current_date + 3);
    raise exception 'Se aceptó un tipo con fecha futura';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.guardar_gasto(g, 'Mal', 9540, payers, shares,
      p_orig_amount_cents => 8000, p_orig_currency => 'GBP', p_fx_rate => 1.1925, p_fx_date => current_date,
      p_fx_source => 'inventado');
    raise exception 'Se aceptó un origen de tipo desconocido';
  exception when invalid_parameter_value then null;
  end;

  -- ±1 céntimo de redondeo sí se acepta; sin origen queda como «manual»
  e := public.guardar_gasto(g, 'Taxi', 1193, 
         jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 1193)),
         jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 1193)),
         p_orig_amount_cents => 1000, p_orig_currency => 'GBP', p_fx_rate => 1.1925, p_fx_date => current_date);
  if (select fx_source from public.expenses where id = e) <> 'manual' then raise exception 'Origen por defecto incorrecto'; end if;

  -- Al editar a la divisa del grupo se borra el original
  perform public.guardar_gasto(g, 'Taxi', 1200,
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 1200)),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 1200)),
    p_expense => e);
  select * into r from public.expenses where id = e;
  if r.orig_amount_cents is not null or r.orig_currency is not null or r.fx_rate <> 1 then
    raise exception 'Editar a la divisa del grupo no limpió el original';
  end if;

  -- Sin divisa: igual que antes
  perform public.guardar_gasto(g, 'Pan', 200,
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 200)),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 200)));
end $$;

-- La tabla no admite un original a medias
reset role;
do $$
begin
  begin
    update public.expenses set orig_currency = 'USD' where description = 'Pan';
    raise exception 'Se permitió un original a medias';
  exception when check_violation then null;
  end;
end $$;

-- anon no puede llamar a guardar_gasto
do $$
begin
  if has_function_privilege('anon', 'public.guardar_gasto(uuid, text, bigint, jsonb, jsonb, public.split_kind, text, date, text, boolean, uuid, uuid, uuid, bigint, text, numeric, date, text)', 'execute') then
    raise exception 'anon puede guardar gastos';
  end if;
end $$;

rollback;
\echo 'fase4_divisas: OK'
