-- =====================================================================
-- Aceptación: una preaprobación solo está gastada mientras un gasto vivo la use.
--   1. Quitarla al editar la devuelve, y el gasto vuelve a pedir el sí de la otra persona.
--   2. Cambiarla por otra devuelve la primera y gasta la segunda.
--   3. Editar sin tocarla no la libera.
--   4. Si la edición falla, nada cambia.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-00ae-0000000000a1', 'ana@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-00ae-0000000000b1', 'bruno@example.com', '{"display_name":"Bruno"}');
set local role authenticated;
set local request.jwt.claims = '{"is_anonymous": false}';
set local request.jwt.claim.sub = '00000000-0000-0000-00ae-0000000000a1';
select set_config('t.g', public.crear_grupo('Hijos', 'coparentalidad')::text, true);
reset role;
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g')::uuid, '00000000-0000-0000-00ae-0000000000b1', 'Bruno', 'member');
select set_config('t.ana', id::text, true) from public.group_members where display_name = 'Ana';
select set_config('t.bruno', id::text, true) from public.group_members where display_name = 'Bruno';
insert into public.expense_preapprovals (group_id, requested_by_member, description, max_amount_cents, status)
values (current_setting('t.g')::uuid, current_setting('t.ana')::uuid, 'Gafas', 20000, 'approved'),
       (current_setting('t.g')::uuid, current_setting('t.ana')::uuid, 'Dentista', 20000, 'approved');
select set_config('t.gafas', id::text, true) from public.expense_preapprovals where description = 'Gafas';
select set_config('t.dentista', id::text, true) from public.expense_preapprovals where description = 'Dentista';

create function pg_temp.gasto(pre uuid, e uuid, c bigint default 10000) returns uuid language sql as $$
  select public.guardar_gasto(current_setting('t.g')::uuid, 'Compra', c,
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', c)),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 5000),
                      jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 5000)),
    p_is_extraordinary => pre is not null, p_preapproval => pre, p_expense => e)
$$;
create function pg_temp.estado(clave text) returns text language sql as $$
  select status::text from public.expense_preapprovals where id = current_setting(clave)::uuid
$$;
create function pg_temp.gasto_estado() returns text language sql as $$
  select status::text from public.expenses where id = current_setting('t.e')::uuid
$$;
grant execute on function pg_temp.gasto(uuid, uuid, bigint), pg_temp.estado(text), pg_temp.gasto_estado() to authenticated;

set local role authenticated;
select set_config('t.e', pg_temp.gasto(current_setting('t.gafas')::uuid, null)::text, true);
do $$
declare
  e uuid := current_setting('t.e')::uuid;
  gafas uuid := current_setting('t.gafas')::uuid;
  dentista uuid := current_setting('t.dentista')::uuid;
begin
  assert pg_temp.estado('t.gafas') = 'used', 'Al usarla no queda gastada';

  perform pg_temp.gasto(gafas, e);
  assert pg_temp.estado('t.gafas') = 'used', 'Editar sin tocarla la ha liberado';

  begin
    perform pg_temp.gasto(null, e, 9999);
    raise exception 'Se ha guardado un reparto que no cuadra';
  exception when invalid_parameter_value then null;
  end;
  assert pg_temp.estado('t.gafas') = 'used', 'Una edición fallida la ha liberado';

  perform pg_temp.gasto(dentista, e);
  assert pg_temp.estado('t.gafas') = 'approved', 'Cambiarla por otra no devuelve la primera';
  assert pg_temp.estado('t.dentista') = 'used', 'La segunda no queda gastada';

  perform pg_temp.gasto(null, e);
  assert pg_temp.estado('t.dentista') = 'approved', 'Quitarla al editar no la devuelve';
  assert pg_temp.gasto_estado() = 'pending', 'Sin preaprobación, el gasto cuenta sin el sí de Bruno';

  -- Devuelta de verdad: sirve para otro gasto.
  perform pg_temp.gasto(dentista, null);
  assert pg_temp.estado('t.dentista') = 'used', 'La preaprobación devuelta no se puede volver a usar';
end $$;
reset role;
do $$ begin
  assert (select sum(net_cents) from private.group_balances(current_setting('t.g')::uuid)) = 0, 'Los saldos no suman cero';
end $$;
rollback;
\echo 'OK aceptacion_preaprobacion'
