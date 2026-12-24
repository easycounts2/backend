-- =====================================================================
-- Aunque una función falle o alguien toque la base a mano, el dinero cuadra:
-- reparto = pagado = importe, nada cuenta sin decidir, un pago no cambia y una clave es de un solo pago.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-00bb-000000000001', 'ana@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-00bb-000000000002', 'bruno@example.com', '{"display_name":"Bruno"}');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-00bb-000000000001', true);
select set_config('t.g', public.crear_grupo('Casa')::text, true);
insert into public.group_members (group_id, user_id, display_name) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-00bb-000000000002', 'Bruno');
select set_config('t.' || lower(display_name), id::text, true) from public.group_members
 where group_id = current_setting('t.g')::uuid;
create function pg_temp.par(m text, c bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('member_id', current_setting('t.' || m), 'amount_cents', c)) $$;
select set_config('t.e', public.guardar_gasto(current_setting('t.g')::uuid, 'Compra', 8420,
  pg_temp.par('ana', 8420), pg_temp.par('ana', 4210) || pg_temp.par('bruno', 4210))::text, true);
set constraints all immediate;
set constraints all deferred;

-- Ejecuta algo directamente en la base y exige que el cierre de la transacción lo rechace.
create function pg_temp.no_cuela(q text, que text) returns void language plpgsql as $$
begin
  begin
    execute q;
    set constraints all immediate;
  exception when check_violation then
    set constraints all deferred;
    return;
  end;
  raise exception 'La base admite: %', que;
end $$;

select pg_temp.no_cuela($$ update public.expense_shares set amount_cents = 4209 where member_id = current_setting('t.bruno')::uuid $$, 'un céntimo perdido en el reparto');
select pg_temp.no_cuela($$ update public.expense_payers set amount_cents = 8421 $$, 'un céntimo creado en lo pagado');
select pg_temp.no_cuela($$ delete from public.expense_shares where member_id = current_setting('t.bruno')::uuid $$, 'un reparto sin una persona');
select pg_temp.no_cuela($$ update public.expenses set group_amount_cents = 9000, status = 'rejected' $$, 'un importe que no es el repartido');
select pg_temp.no_cuela($$ insert into public.expenses (group_id, description, amount_cents, currency, group_amount_cents)
  values (current_setting('t.g')::uuid, 'Vacío', 100, 'EUR', 100) $$, 'un gasto sin pagador ni reparto');
select pg_temp.no_cuela($$ insert into public.expenses (group_id, description, amount_cents, currency, group_amount_cents)
  values (current_setting('t.g')::uuid, 'Negativo', -100, 'EUR', -100) $$, 'un importe negativo');
select pg_temp.no_cuela($$ update public.expenses set status = 'accepted' $$, 'contar un gasto que falta por aceptar');

-- Lo normal sigue pasando: aceptar, pagar, anular.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-00bb-000000000002', true);
select public.decidir_gasto(current_setting('t.e')::uuid, true);
select set_config('t.p', public.registrar_liquidacion(current_setting('t.g')::uuid, current_setting('t.bruno')::uuid,
  current_setting('t.ana')::uuid, 2675, 'bizum', current_date, null, '00000000-0000-0000-00bb-0000000000aa')::text, true);
set constraints all immediate;
set constraints all deferred;
select pg_temp.no_cuela($$ update public.settlements set amount_cents = 1 $$, 'cambiar el importe de un pago');
select pg_temp.no_cuela($$ update public.settlements set from_member = to_member, to_member = from_member $$, 'dar la vuelta a un pago');

do $$
declare otra uuid;
begin
  otra := public.registrar_liquidacion(current_setting('t.g')::uuid, current_setting('t.bruno')::uuid,
    current_setting('t.ana')::uuid, 2675, 'bizum', current_date, null, '00000000-0000-0000-00bb-0000000000aa');
  assert otra = current_setting('t.p')::uuid, 'la misma clave devuelve el mismo pago';
  begin
    perform public.registrar_liquidacion(current_setting('t.g')::uuid, current_setting('t.bruno')::uuid,
      current_setting('t.ana')::uuid, 1000, 'bizum', current_date, null, '00000000-0000-0000-00bb-0000000000aa');
    raise exception 'La misma clave da por hecho un pago distinto' using errcode = 'P0001';
  exception when invalid_parameter_value then null;
  end;
  assert (select count(*) = 1 and sum(amount_cents) = 2675 from public.settlements), '26,75 € una sola vez';
  assert (select sum(net_cents) = 0 from private.group_balances(current_setting('t.g')::uuid)), 'los saldos suman cero';
  perform public.anular_liquidacion(current_setting('t.p')::uuid, 'Apuntado por error');
end $$;
set constraints all immediate;
rollback;
