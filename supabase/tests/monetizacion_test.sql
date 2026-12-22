-- =====================================================================
-- Pruebas de monetización:
--   · Interruptor apagado: todo el mundo es Premium.
--   · Prueba de 30 días solo en el primer grupo; caducada, el grupo vuelve a gratis y no pierde datos.
--   · Beta abierta: 90 días.
--   · Referido: se activa con 2 personas con cuenta y 1 gasto aceptado, premia una vez y no con tu código.
--   · Nadie escribe pases ni precios por la API; registrar_compra solo para el servidor.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a8', 'ana-m@example.com'),
  ('00000000-0000-0000-0000-0000000000b8', 'bruno-m@example.com'),
  ('00000000-0000-0000-0000-0000000000c8', 'carla-m@example.com');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a8';
select set_config('t.g1', public.crear_grupo('Piso', 'piso')::text, true);
select set_config('t.g2', public.crear_grupo('Viaje', 'viaje')::text, true);
do $$
begin
  assert public.es_premium(current_setting('t.g2')::uuid), 'Con el interruptor apagado todo debería ser Premium';
end $$;
reset role;

do $$
begin
  assert (select source from public.group_entitlements where group_id = current_setting('t.g1')::uuid) = 'trial',
    'El primer grupo no tiene prueba';
  assert (select premium_until from public.group_entitlements where group_id = current_setting('t.g1')::uuid)
    between now() + interval '29 days' and now() + interval '31 days', 'La prueba no dura 30 días';
  assert not exists (select 1 from public.group_entitlements where group_id = current_setting('t.g2')::uuid),
    'El segundo grupo también ha recibido prueba';
end $$;

-- Encender el interruptor.
update public.billing_config set enabled = true;
do $$
begin
  assert public.es_premium(current_setting('t.g1')::uuid), 'Grupo en prueba sin Premium';
  assert not public.es_premium(current_setting('t.g2')::uuid), 'Grupo sin pase con Premium';
end $$;

-- La prueba caduca: vuelve a gratis y sus gastos siguen ahí.
insert into public.expenses (group_id, description, amount_cents, currency, group_amount_cents, created_by)
values (current_setting('t.g1')::uuid, 'Compra', 4500, 'EUR', 4500, '00000000-0000-0000-0000-0000000000a8');
update public.group_entitlements set premium_until = now() - interval '1 day' where group_id = current_setting('t.g1')::uuid;
do $$
begin
  assert not public.es_premium(current_setting('t.g1')::uuid), 'Prueba caducada y sigue siendo Premium';
  assert (select count(*) from public.expenses where group_id = current_setting('t.g1')::uuid) = 1, 'Se han perdido datos';
end $$;

-- Nadie escribe pases ni precios por la API.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a8';
do $$
begin
  begin
    update public.billing_config set enabled = false;
    raise exception 'Se ha cambiado el interruptor por la API';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.group_entitlements (group_id, premium_until, source)
    values (current_setting('t.g2')::uuid, now() + interval '1 year', 'gift');
    raise exception 'Se ha regalado Premium por la API';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.registrar_compra(current_setting('t.g2')::uuid, auth.uid(), now() + interval '1 year', 'stripe', 'x');
    raise exception 'Se ha registrado una compra por la API';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Referidos: Bruno invita a Carla.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b8';
select set_config('t.code', public.mi_codigo_referido(), true);
do $$ begin assert public.mi_codigo_referido() = current_setting('t.code'), 'El código cambia en cada llamada'; end $$;
do $$
begin
  perform public.canjear_referido(current_setting('t.g2')::uuid, current_setting('t.code'));
  raise exception 'Bruno ha canjeado un código en un grupo que no es suyo';
exception when insufficient_privilege then null;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c8';
select set_config('t.g3', public.crear_grupo('Pareja', 'pareja')::text, true);
select public.canjear_referido(current_setting('t.g3')::uuid, lower(current_setting('t.code')));
reset role;
do $$
begin
  assert (select activated_at from public.referral_redemptions where group_id = current_setting('t.g3')::uuid) is null,
    'Activado sin segunda persona ni gastos';
end $$;
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g3')::uuid, '00000000-0000-0000-0000-0000000000a8', 'Ana', 'member');
insert into public.expenses (group_id, description, amount_cents, currency, group_amount_cents, created_by, status)
values (current_setting('t.g3')::uuid, 'Cena', 3000, 'EUR', 3000, '00000000-0000-0000-0000-0000000000c8', 'pending');
do $$ begin assert (select credit_days from public.referral_codes where code = current_setting('t.code')) = 0, 'Premia con un gasto pendiente'; end $$;
update public.expenses set status = 'accepted' where group_id = current_setting('t.g3')::uuid;
update public.expenses set status = 'accepted' where group_id = current_setting('t.g3')::uuid;
do $$ begin assert (select credit_days from public.referral_codes where code = current_setting('t.code')) = 30, 'No premia o premia dos veces'; end $$;

-- Bruno no puede usar sus días en un grupo ajeno; sí en uno suyo, y suman a lo que tenga.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b8';
select set_config('t.g4', public.crear_grupo('Casa', 'piso')::text, true);
do $$
begin
  perform public.usar_dias_referido(current_setting('t.g1')::uuid);
  raise exception 'Días usados en un grupo ajeno';
exception when insufficient_privilege then null;
end $$;
select public.usar_dias_referido(current_setting('t.g4')::uuid);
reset role;
do $$
begin
  assert (select premium_until from public.group_entitlements where group_id = current_setting('t.g4')::uuid)
    between now() + interval '59 days' and now() + interval '61 days', 'Los días no se suman a la prueba';
  assert (select credit_days from public.referral_codes where code = current_setting('t.code')) = 0, 'Los días no se gastan';
end $$;

-- Tu propio código no vale.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b8';
do $$
begin
  perform public.canjear_referido(current_setting('t.g4')::uuid, current_setting('t.code'));
  raise exception 'Se ha canjeado el propio código';
exception when invalid_parameter_value then null;
end $$;
reset role;

-- Beta abierta: 90 días a cualquier grupo nuevo (aunque no sea el primero).
update public.billing_config set beta_open = true;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a8';
select set_config('t.g5', public.crear_grupo('Beta', 'otro')::text, true);
reset role;
do $$
begin
  assert (select source from public.group_entitlements where group_id = current_setting('t.g5')::uuid) = 'beta', 'Sin beta';
end $$;

-- El servidor registra una compra anual: todo el grupo es Premium.
set local role service_role;
select public.registrar_compra(current_setting('t.g2')::uuid, '00000000-0000-0000-0000-0000000000a8',
  now() + interval '1 year', 'stripe', 'grupo_anual');
reset role;
do $$ begin assert public.es_premium(current_setting('t.g2')::uuid), 'Compra registrada sin Premium'; end $$;

do $$ begin raise notice 'monetizacion: OK'; end $$;
rollback;
