-- =====================================================================
-- Nadie decide por otra persona. Cinco formas de saltarse una decisión, encontradas y reproducidas el 23/12:
--   1. Quien apuntó el gasto «respondía» a una disputa ajena y el gasto volvía a contar.
--   2. Una tercera persona aceptaba y cerraba la disputa de otra.
--   3. Volver a guardar un gasto preaprobado en disputa lo daba por bueno.
--   4. Bajar a alguien a observador y cargarle un gasto: contaba sin preguntarle.
--   5. Alguien que ya es observador seguía decidiendo.
-- Y además: un invitado con rol de administración no cambia ajustes, y un grupo archivado no se mueve.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-00aa-' || lpad(i::text, 12, '0'))::uuid, n || '@example.com', jsonb_build_object('display_name', n)
from (values (1, 'Ana'), (2, 'Bruno'), (3, 'Carla')) as x(i, n);

create function pg_temp.soy(i int, anonima boolean default false) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00aa-' || lpad(i::text, 12, '0'), true),
         set_config('request.jwt.claims', json_build_object('is_anonymous', anonima)::text, true);
$$;
create function pg_temp.g() returns uuid language sql as $$ select current_setting('t.g')::uuid $$;
create function pg_temp.m(n text) returns uuid language sql as $$
  select id from public.group_members where group_id = pg_temp.g() and display_name = n $$;
create function pg_temp.partes(variadic nombres text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('member_id', pg_temp.m(n), 'amount_cents', 9000 / cardinality(nombres))) from unnest(nombres) n $$;
-- 90 € que paga Ana entre las tres.
create function pg_temp.gasto(pre uuid default null, editar uuid default null) returns uuid language sql as $$
  select public.guardar_gasto(pg_temp.g(), 'Dentista', 9000, pg_temp.partes('Ana'), pg_temp.partes('Ana', 'Bruno', 'Carla'),
    p_preapproval => pre, p_expense => editar) $$;
create function pg_temp.estado(e uuid) returns text language sql as $$ select status::text from public.expenses where id = e $$;
create function pg_temp.aceptado() returns uuid language plpgsql as $$
declare e uuid;
begin
  perform pg_temp.soy(1); e := pg_temp.gasto();
  perform pg_temp.soy(2); perform public.decidir_gasto(e, true);
  perform pg_temp.soy(3); perform public.decidir_gasto(e, true);
  assert pg_temp.estado(e) = 'accepted', 'preparación';
  return e;
end $$;
create function pg_temp.falla(q text, que text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when insufficient_privilege or invalid_parameter_value or no_data_found then return;
  end;
  raise exception 'Se ha podido: %', que;
end $$;

select pg_temp.soy(1);
select set_config('t.g', public.crear_grupo('Casa', 'coparentalidad')::text, true);
insert into public.group_members (group_id, user_id, display_name, role) values
  (pg_temp.g(), '00000000-0000-0000-00aa-000000000002', 'Bruno', 'member'),
  (pg_temp.g(), '00000000-0000-0000-00aa-000000000003', 'Carla', 'member');
set local role authenticated;

-- 1 y 2. Una disputa solo la retira quien la abrió.
do $$
declare e uuid := pg_temp.aceptado();
begin
  perform pg_temp.soy(3); perform public.disputar_gasto(e, 'No estaba acordado');
  perform pg_temp.soy(1);
  perform pg_temp.falla(format('select public.responder_informacion(%L, %L)', e, 'Pues sí'), 'cerrar una disputa ajena respondiendo');
  perform pg_temp.soy(2);
  perform pg_temp.falla(format('select public.decidir_gasto(%L, true)', e), 'cerrar una disputa ajena aceptando');
  assert pg_temp.estado(e) = 'disputed', 'la disputa sigue abierta';
  perform pg_temp.soy(3); perform public.retirar_disputa(e);
  assert pg_temp.estado(e) = 'accepted', 'quien la abrió sí la retira';
end $$;

-- Preguntar no borra el rechazo de otra persona, y responder sigue funcionando cuando hay una pregunta.
do $$
declare e uuid;
begin
  perform pg_temp.soy(1); e := pg_temp.gasto();
  perform pg_temp.soy(2); perform public.decidir_gasto(e, false, 'No me corresponde');
  perform pg_temp.soy(3); perform public.pedir_informacion(e, '¿De qué fecha es?');
  assert pg_temp.estado(e) = 'rejected', 'una pregunta borra un rechazo';
  perform pg_temp.soy(1); perform public.responder_informacion(e, 'De ayer');
  assert pg_temp.estado(e) = 'rejected', 'una respuesta borra un rechazo';
  perform pg_temp.falla(format('select public.responder_informacion(%L, %L)', e, 'Otra vez'), 'responder sin pregunta');
end $$;

-- 3. Corregir un gasto en disputa vuelve a pedir permiso, aunque estuviera preaprobado.
do $$
declare p uuid; e uuid;
begin
  perform pg_temp.soy(1); p := public.pedir_preaprobacion(pg_temp.g(), 'Dentista', 10000);
  perform pg_temp.soy(2); perform public.decidir_preaprobacion(p, true);
  perform pg_temp.soy(1); e := pg_temp.gasto(p);
  assert pg_temp.estado(e) = 'accepted', 'preaprobado cuenta';
  perform pg_temp.soy(3); perform public.disputar_gasto(e, 'No estaba acordado');
  perform pg_temp.soy(1); perform pg_temp.gasto(p, e);
  assert pg_temp.estado(e) = 'pending', 'volver a guardarlo cierra la disputa sin preguntar: ' || pg_temp.estado(e);
end $$;

-- 4. A quien observa no se le carga nada: ni a mano, ni con un recurrente.
do $$
declare e uuid; antes uuid; r uuid;
begin
  perform pg_temp.soy(1);
  antes := pg_temp.gasto();
  r := public.guardar_recurrente(pg_temp.g(), 'Comedor', 9000, pg_temp.m('Ana'),
    array[pg_temp.m('Ana'), pg_temp.m('Bruno'), pg_temp.m('Carla')], 'monthly', current_date);
  perform public.cambiar_rol(pg_temp.m('Carla'), 'observer');
  perform pg_temp.falla('select pg_temp.gasto()', 'cargar un gasto a quien observa');
  perform pg_temp.falla(format('select public.guardar_recurrente(%L, %L, 9000, %L, array[%L, %L]::uuid[], %L, current_date)',
    pg_temp.g(), 'Otro', pg_temp.m('Ana'), pg_temp.m('Ana'), pg_temp.m('Carla'), 'monthly'), 'recurrente a quien observa');
  perform public.generar_recurrentes(pg_temp.g());
  assert not exists (select 1 from public.expense_shares s join public.expenses x on x.id = s.expense_id
    where x.recurring_id = r and s.member_id = pg_temp.m('Carla')), 'un recurrente carga a quien observa';
  -- 5. Y quien observa no decide, aunque se le preguntara antes. Sin su decisión, no cuenta.
  perform pg_temp.soy(3);
  perform pg_temp.falla(format('select public.decidir_gasto(%L, true)', antes), 'decidir observando');
  perform pg_temp.falla(format('select public.pedir_informacion(%L, %L)', antes, '¿Qué es?'), 'preguntar observando');
  perform pg_temp.soy(2); perform public.decidir_gasto(antes, true);
  assert pg_temp.estado(antes) = 'pending', 'cuenta sin la decisión de quien pasó a observar';
  perform pg_temp.soy(1); perform public.cambiar_rol(pg_temp.m('Carla'), 'member');
end $$;

-- Un invitado sin cuenta con rol de administración no cambia los ajustes del grupo.
do $$
declare n int;
begin
  perform pg_temp.soy(1); perform public.cambiar_rol(pg_temp.m('Bruno'), 'admin');
  perform pg_temp.soy(2, true);
  update public.groups set auto_accept = true where id = pg_temp.g();
  get diagnostics n = row_count;
  assert n = 0, 'un invitado ha activado la aceptación automática';
  perform pg_temp.soy(2);
  update public.groups set decision_days = 5 where id = pg_temp.g();
  get diagnostics n = row_count;
  assert n = 1, 'quien administra con cuenta sí cambia ajustes';
end $$;

-- Un grupo archivado es de solo lectura también para decidir y disputar.
do $$
declare pend uuid; ok uuid := pg_temp.aceptado();
begin
  perform pg_temp.soy(1); pend := pg_temp.gasto(); perform public.archivar_grupo(pg_temp.g(), true);
  perform pg_temp.soy(3);
  perform pg_temp.falla(format('select public.decidir_gasto(%L, true)', pend), 'decidir en un grupo archivado');
  perform pg_temp.falla(format('select public.disputar_gasto(%L, %L)', ok, 'No cuadra'), 'disputar en un grupo archivado');
  perform pg_temp.falla(format('select public.pedir_informacion(%L, %L)', pend, '¿Qué es?'), 'preguntar en un grupo archivado');
end $$;
rollback;
