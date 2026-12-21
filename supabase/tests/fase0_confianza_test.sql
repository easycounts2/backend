-- =====================================================================
-- Pruebas de confianza en el dinero (prompt «mejor app global», fase 0):
--   · Liquidar 26,75 € registra 26,75 € UNA sola vez, aunque se envíe dos veces.
--   · Un gasto reenviado con la misma clave no se duplica.
--   · Solo quien recibe un pago puede confirmarlo; confirmar dos veces no cambia nada.
--   · Recibos: solo miembros del grupo los ven; la ruta tiene que ser la del gasto.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'ana0@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'bruno0@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0000-0000000000e1', 'xavi0@example.com', '{"display_name":"Xavi"}');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select set_config('t.g', public.crear_grupo('Pareja', 'pareja')::text, true);

reset role;
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000000b1', 'Bruno', 'member');
update public.groups set auto_accept = true where id = current_setting('t.g')::uuid;
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);
select set_config('t.bruno', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno')::text, true);

-- ---------- Gasto idempotente ----------
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$
declare
  k uuid := '11111111-1111-1111-1111-111111111111';
  e1 uuid; e2 uuid;
  payers jsonb := jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 5350));
  shares jsonb := jsonb_build_array(
    jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 2675),
    jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 2675));
begin
  e1 := public.guardar_gasto(current_setting('t.g')::uuid, 'Cena', 5350, payers, shares, p_client_key => k);
  e2 := public.guardar_gasto(current_setting('t.g')::uuid, 'Cena', 5350, payers, shares, p_client_key => k);
  if e1 <> e2 then raise exception 'El mismo gasto reenviado se ha duplicado'; end if;
  if (select count(*) from public.expenses where group_id = current_setting('t.g')::uuid) <> 1 then
    raise exception 'Hay más de un gasto';
  end if;
  -- Sin clave, dos altas son dos gastos (comportamiento anterior intacto)
  perform public.guardar_gasto(current_setting('t.g')::uuid, 'Pan', 200,
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 200)),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 200)));
  if (select count(*) from public.expenses where group_id = current_setting('t.g')::uuid) <> 2 then
    raise exception 'Un alta sin clave no se ha guardado';
  end if;
end $$;

-- ---------- Bruno debe 26,75 €: liquidar dos veces con la misma clave registra 26,75 € una vez ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
do $$
declare
  k uuid := '22222222-2222-2222-2222-222222222222';
  s1 uuid; s2 uuid; total bigint; net bigint;
begin
  select -net_cents into net from public.saldos_grupo(current_setting('t.g')::uuid) where member_id = current_setting('t.bruno')::uuid;
  if net <> 2675 then raise exception 'Bruno debería deber 2675 y debe %', net; end if;

  s1 := public.registrar_liquidacion(current_setting('t.g')::uuid, current_setting('t.bruno')::uuid,
          current_setting('t.ana')::uuid, 2675, 'bizum', current_date, null, k);
  s2 := public.registrar_liquidacion(current_setting('t.g')::uuid, current_setting('t.bruno')::uuid,
          current_setting('t.ana')::uuid, 2675, 'bizum', current_date, null, k);
  if s1 <> s2 then raise exception 'El pago reenviado se ha duplicado'; end if;
  select sum(amount_cents) into total from public.settlements where group_id = current_setting('t.g')::uuid;
  if total <> 2675 then raise exception 'Se ha registrado % en vez de 2675', total; end if;
  select net_cents into net from public.saldos_grupo(current_setting('t.g')::uuid) where member_id = current_setting('t.bruno')::uuid;
  if net <> 0 then raise exception 'Bruno debería quedar a cero y queda %', net; end if;

  -- Un pago nuevo (otra clave) ya no cabe: no hay deuda
  begin
    perform public.registrar_liquidacion(current_setting('t.g')::uuid, current_setting('t.bruno')::uuid,
              current_setting('t.ana')::uuid, 2675, 'bizum', current_date, null, gen_random_uuid());
    raise exception 'Se ha podido pagar dos veces la misma deuda';
  exception when invalid_parameter_value then null;
  end;

  -- Quien paga no puede confirmar su propio pago
  begin
    perform public.confirmar_liquidacion(s1);
    raise exception 'Quien paga ha confirmado su propio pago';
  exception when insufficient_privilege then null;
  end;
  perform set_config('t.s1', s1::text, true);
end $$;

-- ---------- Ana (quien cobra) confirma; dos veces no cambia nada ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$
declare first_at timestamptz;
begin
  perform public.confirmar_liquidacion(current_setting('t.s1')::uuid);
  select confirmed_at into first_at from public.settlements where id = current_setting('t.s1')::uuid;
  if first_at is null then raise exception 'No se ha confirmado'; end if;
  perform public.confirmar_liquidacion(current_setting('t.s1')::uuid);
  if (select confirmed_at from public.settlements where id = current_setting('t.s1')::uuid) <> first_at then
    raise exception 'Confirmar dos veces ha cambiado la fecha';
  end if;
end $$;

-- ---------- Recibos ----------
do $$
declare
  e uuid := (select id from public.expenses where description = 'Cena');
  p text := current_setting('t.g') || '/' || e || '/tique.jpg';
begin
  -- Ruta de otro gasto: la política lo impide
  begin
    insert into storage.objects (bucket_id, name) values ('receipts', current_setting('t.g') || '/' || gen_random_uuid() || '/x.jpg');
    raise exception 'Se ha subido un recibo a un gasto inexistente';
  exception when insufficient_privilege then null;
  end;
  -- Adjuntar sin haberlo subido
  begin
    perform public.adjuntar_recibo(e, p);
    raise exception 'Se ha adjuntado un recibo que no existe';
  exception when no_data_found then null;
  end;
  insert into storage.objects (bucket_id, name) values ('receipts', p);
  perform public.adjuntar_recibo(e, p);
  if (select receipt_path from public.expenses where id = e) <> p then raise exception 'Recibo no adjuntado'; end if;
  -- Ruta que no es la del gasto
  begin
    perform public.adjuntar_recibo(e, 'otro/grupo/x.jpg');
    raise exception 'Se ha aceptado una ruta ajena';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('t.e', e::text, true);
end $$;

-- Xavi, ajeno al grupo, no ve el recibo ni puede subir
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
do $$ begin
  if exists (select 1 from storage.objects where bucket_id = 'receipts') then
    raise exception 'Una persona ajena ve recibos del grupo';
  end if;
  begin
    insert into storage.objects (bucket_id, name) values ('receipts', current_setting('t.g') || '/' || current_setting('t.e') || '/y.jpg');
    raise exception 'Una persona ajena ha subido un recibo';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Bruno, del grupo, sí lo ve
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
do $$ begin
  if not exists (select 1 from storage.objects where bucket_id = 'receipts') then
    raise exception 'Un miembro no ve el recibo de su grupo';
  end if;
end $$;

select 'Fase 0 (confianza): todas las pruebas pasan';
rollback;
