-- =====================================================================
-- Aceptación: se acepta exactamente lo que se vio.
--   1. Bruno ve 100 €; Ana lo cambia a 900 €; aceptar la versión vista se rechaza y nada cuenta.
--   2. Con la versión actual, se acepta. Rechazar una versión antigua tampoco vale.
--   3. Lo mismo para quien decide como invitado sin cuenta.
--   4. Una app antigua, que no manda versión, sigue funcionando.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-00ad-0000000000a1', 'ana@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-00ad-0000000000b1', 'bruno@example.com', '{"display_name":"Bruno"}');
set local role authenticated;
set local request.jwt.claims = '{"is_anonymous": false}';
set local request.jwt.claim.sub = '00000000-0000-0000-00ad-0000000000a1';
select set_config('t.g', public.crear_grupo('Hijos', 'coparentalidad')::text, true);
reset role;
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g')::uuid, '00000000-0000-0000-00ad-0000000000b1', 'Bruno', 'member');
select set_config('t.ana', id::text, true) from public.group_members where display_name = 'Ana';
select set_config('t.bruno', id::text, true) from public.group_members where display_name = 'Bruno';
create function pg_temp.gasto(c bigint, e uuid) returns uuid language sql as $$
  select public.guardar_gasto(current_setting('t.g')::uuid, 'Libros', c,
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', c)),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', c / 2),
                      jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', c / 2)),
    p_expense => e)
$$;
grant execute on function pg_temp.gasto(bigint, uuid) to authenticated;
create function pg_temp.saldo() returns bigint language sql as $$
  select net_cents from public.saldos_grupo(current_setting('t.g')::uuid) where member_id = current_setting('t.bruno')::uuid
$$;
grant execute on function pg_temp.saldo() to authenticated;

set local role authenticated;
select set_config('t.e', pg_temp.gasto(10000, null)::text, true);
set local request.jwt.claim.sub = '00000000-0000-0000-00ad-0000000000b1';
select set_config('t.v', version::text, true) from public.expenses where id = current_setting('t.e')::uuid;
set local request.jwt.claim.sub = '00000000-0000-0000-00ad-0000000000a1';
select pg_temp.gasto(90000, current_setting('t.e')::uuid);

set local request.jwt.claim.sub = '00000000-0000-0000-00ad-0000000000b1';
do $$
declare aceptar boolean;
begin
  foreach aceptar in array array[true, false] loop
    begin
      perform public.decidir_gasto(current_setting('t.e')::uuid, aceptar, 'No es lo que vi',
                                   p_version => current_setting('t.v')::integer);
      raise exception 'Se ha decidido (aceptar=%) sobre una versión que no se vio', aceptar;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  assert pg_temp.saldo() = 0, 'El gasto cambiado cuenta sin haberse aceptado';
  perform public.decidir_gasto(current_setting('t.e')::uuid, true, p_version => current_setting('t.v')::integer + 1);
  assert pg_temp.saldo() = -45000, 'Aceptar la versión actual no la cuenta';
end $$;

-- Invitado sin cuenta
set local request.jwt.claim.sub = '00000000-0000-0000-00ad-0000000000a1';
select pg_temp.gasto(20000, current_setting('t.e')::uuid);
set local request.jwt.claims = '{"is_anonymous": true}';
set local request.jwt.claim.sub = '00000000-0000-0000-00ad-0000000000b1';
do $$ begin
  begin
    perform public.decidir_gasto_invitado(current_setting('t.e')::uuid, true, p_version => 2);
    raise exception 'Un invitado ha aceptado una versión que no vio';
  exception when invalid_parameter_value then null;
  end;
  perform public.decidir_gasto_invitado(current_setting('t.e')::uuid, true, p_version => 3);
  assert pg_temp.saldo() = -10000, 'El invitado no puede aceptar la versión actual';
end $$;

-- App antigua: sin versión
set local request.jwt.claims = '{"is_anonymous": false}';
set local request.jwt.claim.sub = '00000000-0000-0000-00ad-0000000000a1';
select pg_temp.gasto(30000, current_setting('t.e')::uuid);
set local request.jwt.claim.sub = '00000000-0000-0000-00ad-0000000000b1';
select public.decidir_gasto(current_setting('t.e')::uuid, true);
do $$ begin
  assert pg_temp.saldo() = -15000, 'Una app antigua ya no puede aceptar';
  raise notice 'aceptacion_version: OK';
end $$;
rollback;
