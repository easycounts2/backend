-- =====================================================================
-- Que un gasto cuente sin preguntar no lo decide una persona sola: ni con el interruptor, ni con una regla, ni quitando
-- la excepción que lo frenaba. Hace falta el sí de todas las personas con cuenta, y cualquiera lo retira.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-00ac-' || lpad(i::text, 12, '0'))::uuid, n || '@example.com', jsonb_build_object('display_name', n)
from (values (1, 'Ana'), (2, 'Bruno'), (3, 'Carla'), (4, 'Olga'), (5, 'Nadie')) as x(i, n);
create function pg_temp.soy(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00ac-' || lpad(i::text, 12, '0'), true) $$;
create function pg_temp.g() returns uuid language sql as $$ select current_setting('t.g')::uuid $$;
create function pg_temp.m(n text) returns uuid language sql as $$
  select id from public.group_members where group_id = pg_temp.g() and display_name = n $$;
-- Ana apunta un gasto a medias con Bruno. Devuelve si ya cuenta y con qué modo.
create function pg_temp.gasto(cat text default null, cents int default 1000) returns text language plpgsql as $$
declare e uuid;
begin
  perform pg_temp.soy(1);
  e := public.guardar_gasto(pg_temp.g(), 'Compra', cents, jsonb_build_array(jsonb_build_object('member_id', pg_temp.m('Ana'), 'amount_cents', cents)),
    jsonb_build_array(jsonb_build_object('member_id', pg_temp.m('Ana'), 'amount_cents', cents / 2), jsonb_build_object('member_id', pg_temp.m('Bruno'), 'amount_cents', cents / 2)),
    p_category => cat);
  return (select status || ' ' || approval_mode || case when rule_id is null then '' else ' regla' end from public.expenses where id = e);
end $$;
create function pg_temp.ver(i int) returns jsonb language plpgsql as $$ begin perform pg_temp.soy(i); return public.acuerdo_reglas(pg_temp.g()); end $$;
create function pg_temp.si(i int) returns void language plpgsql as $$
begin perform public.acordar_reglas(pg_temp.g(), true, pg_temp.ver(i) ->> 'hash'); end $$;
create function pg_temp.no(i int) returns void language plpgsql as $$
begin perform pg_temp.soy(i); perform public.acordar_reglas(pg_temp.g(), false, null); end $$;
create function pg_temp.falla(q text, que text) returns void language plpgsql as $$
begin
  begin execute q; exception when insufficient_privilege or invalid_parameter_value or no_data_found then return; end;
  raise exception 'Se ha podido: %', que;
end $$;

select pg_temp.soy(1);
select set_config('t.g', public.crear_grupo('Casa', 'coparentalidad')::text, true);
insert into public.group_members (group_id, user_id, display_name, role) values
  (pg_temp.g(), '00000000-0000-0000-00ac-000000000002', 'Bruno', 'member'),
  (pg_temp.g(), '00000000-0000-0000-00ac-000000000004', 'Olga', 'observer'),
  (pg_temp.g(), null, 'Sin cuenta', 'member');

-- Apagado: como hasta ahora, y así se dice.
update public.groups set auto_accept = true where id = pg_temp.g();
do $$ begin
  assert pg_temp.gasto() = 'accepted preapproved', 'apagado cambia algo';
  assert pg_temp.ver(1) @> '{"required": false}' and not pg_temp.ver(1) @? '$.items[*].missing[*]', 'apagado, dice que falta alguien';
end $$;
update public.groups set auto_accept = false where id = pg_temp.g();
select private.exigir_acuerdo(true);
set local role authenticated;

do $$
declare r uuid; r2 uuid; h text;
begin
  -- 1. El interruptor, con un update directo como el de una versión antigua de la app.
  perform pg_temp.soy(1);
  update public.groups set auto_accept = true where id = pg_temp.g();
  assert pg_temp.gasto() = 'pending ask', 'el interruptor lo activa una persona sola';
  assert pg_temp.ver(2) -> 'items' = jsonb_build_array(jsonb_build_object('rule', null, 'missing', jsonb_build_array(pg_temp.m('Bruno')))),
    format('tiene que faltar solo Bruno, no quien observa ni quien no tiene cuenta: %s', pg_temp.ver(2));
  -- Cambiar el tipo de grupo no lo salta.
  perform pg_temp.soy(1); update public.groups set kind = 'piso' where id = pg_temp.g();
  assert pg_temp.gasto() = 'pending ask', 'cambiar el tipo de grupo lo salta';
  update public.groups set kind = 'coparentalidad' where id = pg_temp.g();
  -- Con el sí de Bruno, cuenta. Y dos veces es lo mismo.
  perform pg_temp.si(2); perform pg_temp.si(2);
  assert pg_temp.gasto() = 'accepted preapproved', 'con el sí de todos no cuenta';
  -- Cualquiera lo retira, y se nota al momento.
  perform pg_temp.no(2);
  assert pg_temp.gasto() = 'pending ask', 'retirar el acuerdo no lo apaga';
  perform pg_temp.si(2);

  -- 2. Una regla nueva que no pregunta espera, y mientras tanto se pregunta. Lo ya acordado sigue.
  perform pg_temp.soy(1); r := public.guardar_regla(pg_temp.g(), 'preapproved', 'supermercado', 5000::bigint);
  assert pg_temp.gasto('supermercado') = 'pending ask', 'una regla que no pregunta la activa una persona sola';
  assert pg_temp.gasto('ocio') = 'accepted preapproved', 'proponer una regla para lo ya acordado';
  perform pg_temp.si(2);
  assert pg_temp.gasto('supermercado') = 'accepted preapproved regla', 'regla acordada';
  -- Subirle el importe es otra regla: vuelve a preguntar.
  perform pg_temp.soy(1); perform public.guardar_regla(pg_temp.g(), 'preapproved', 'supermercado', 90000::bigint, null, r);
  assert pg_temp.gasto('supermercado', 60000) = 'pending ask', 'subir el importe de una regla acordada';
  perform pg_temp.si(2);
  -- «Solo informar» y «urgente» también cuentan sin preguntar.
  perform pg_temp.soy(1); perform public.guardar_regla(pg_temp.g(), 'inform', 'viajes'); r2 := public.guardar_regla(pg_temp.g(), 'urgent', 'salud', null, 7::smallint);
  assert pg_temp.gasto('viajes') = 'pending ask' and pg_temp.gasto('salud') = 'pending ask', 'informar o urgente sin acuerdo';
  perform pg_temp.si(2);
  assert pg_temp.gasto('viajes') = 'accepted inform regla' and pg_temp.gasto('salud') = 'accepted urgent regla', 'informar y urgente, acordados';

  -- 3. Pedir permiso no necesita acuerdo. Quitar esa excepción, sí: Bruno dijo que sí con ella puesta.
  perform pg_temp.soy(1); r := public.guardar_regla(pg_temp.g(), 'ask', 'educacion');
  assert pg_temp.gasto('educacion') = 'pending ask regla' and pg_temp.gasto('ocio') = 'accepted preapproved', 'añadir una excepción lo para todo';
  perform pg_temp.si(2);
  perform pg_temp.soy(1); perform public.borrar_regla(r);
  assert pg_temp.gasto('educacion') = 'pending ask', 'quitar la excepción lo abre una persona sola';
  perform pg_temp.si(2);
  assert pg_temp.gasto('educacion') = 'accepted preapproved', 'aceptar de nuevo sin la excepción';
  -- Igual con el recibo obligatorio: sin esa regla contaría sin recibo.
  perform pg_temp.soy(1); perform public.borrar_regla(r2);
  assert pg_temp.gasto('salud') = 'pending ask', 'quitar el recibo obligatorio lo abre una persona sola';
  perform pg_temp.si(2);

  -- 4. Se acepta lo que se ha visto, no lo que haya cambiado entre medias.
  h := pg_temp.ver(2) ->> 'hash';
  perform pg_temp.soy(1); perform public.guardar_regla(pg_temp.g(), 'preapproved', 'ropa');
  perform pg_temp.soy(2);
  perform pg_temp.falla(format('select public.acordar_reglas(%L, true, %L)', pg_temp.g(), h), 'aceptar una versión que ya no es');
  perform pg_temp.falla(format('select public.acordar_reglas(%L, true, null)', pg_temp.g()), 'aceptar sin decir qué');
  perform pg_temp.si(2);

  -- 5. Quien observa, quien no está y escribir a mano: nada.
  h := pg_temp.ver(2) ->> 'hash';
  perform pg_temp.soy(4);
  perform pg_temp.falla(format('select public.acordar_reglas(%L, true, %L)', pg_temp.g(), h), 'aceptar como observadora');
  perform pg_temp.soy(5);
  perform pg_temp.falla(format('select public.acordar_reglas(%L, true, %L)', pg_temp.g(), h), 'aceptar desde fuera');
  perform pg_temp.falla(format('select public.acuerdo_reglas(%L)', pg_temp.g()), 'verlo desde fuera');
  perform pg_temp.soy(1);
  perform pg_temp.falla(format('insert into public.group_agreements (group_id, member_id, kind) values (%L, %L, ''rules'')', pg_temp.g(), pg_temp.m('Bruno')), 'firmar por otro');
  perform pg_temp.falla('select private.exigir_acuerdo(false)', 'apagarlo desde la app');
  -- El silencio pactado va aparte: aceptar las reglas no lo activa.
  assert not private.silence_active(pg_temp.g()), 'aceptar las reglas activa el silencio';
end $$;
reset role;

-- 6. Quien entra no ha aceptado nada: se para hasta que lo haga. Si se va, vuelve.
insert into public.group_members (group_id, user_id, display_name) values (pg_temp.g(), '00000000-0000-0000-00ac-000000000003', 'Carla');
do $$ begin
  assert pg_temp.gasto() = 'pending ask', 'sigue contando sin preguntar a quien acaba de entrar';
  assert pg_temp.ver(3) @? '$.items[*].missing[*]', 'no dice que falta Carla';
  perform pg_temp.si(3); assert pg_temp.gasto() = 'accepted preapproved', 'Carla ha aceptado';
  perform pg_temp.no(3); assert pg_temp.gasto() = 'pending ask', 'Carla lo ha retirado';
  update public.group_members set left_at = now() where id = pg_temp.m('Carla');
  assert pg_temp.gasto() = 'accepted preapproved', 'se fue quien faltaba';
end $$;

-- 7. Queda en el registro encadenado quién aceptó y qué, sin nombres, y la cadena sigue entera.
set constraints all immediate;
do $$
declare h jsonb;
begin
  perform pg_temp.soy(2); h := public.historial_permisos(pg_temp.g());
  assert (h ->> 'intact')::boolean, format('la cadena no cuadra: %s', h - 'list');
  assert h @? '$.list[*] ? (@.what == "agreement" && @.state.terms[*] like_regex "supermercado")', 'no consta quién aceptó qué';
  assert h::text !~ 'Ana|Bruno|Carla|00ac-', 'lleva nombres o cuentas';
end $$;
-- Borrar el grupo con todo dentro sigue funcionando.
delete from public.expenses where group_id = pg_temp.g();
delete from public.groups where id = pg_temp.g();
rollback;
