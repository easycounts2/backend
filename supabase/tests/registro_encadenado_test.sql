-- Registro encadenado, informe verificable por cualquiera y detección de datos cambiados a mano.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000008a0', 'ana8@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000008b0', 'bruno8@example.com', '{"display_name":"Bruno"}');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000008a0';
select set_config('t.g', public.crear_grupo('Los peques', 'coparentalidad')::text, true);
reset role;
insert into public.group_members (group_id, user_id, display_name, role) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000008b0', 'Bruno', 'member');
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);
select set_config('t.bruno', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno')::text, true);

create function pg_temp.gasto(p_desc text, p_cents bigint) returns uuid language sql as $$
  select public.guardar_gasto(current_setting('t.g')::uuid, p_desc, p_cents,
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', p_cents)),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', p_cents / 2),
                      jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', p_cents - p_cents / 2)),
    'equal', 'salud', current_date, null, false, null, null);
$$;
-- Los disparadores son diferidos: esto hace lo que en la app hace el final de cada llamada.
create function pg_temp.fin() returns void language plpgsql as $$ begin
  set constraints all immediate; set constraints all deferred; end $$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000008a0';
-- Grupo sin movimientos: cuadra y está vacío.
do $$ declare k jsonb := public.comprobar_registro(current_setting('t.g')::uuid); begin
  assert (k->>'entries')::int = 0 and (k->>'intact')::boolean, format('vacío: %s', k);
end $$;

select set_config('t.e', pg_temp.gasto('Dentista', 9000)::text, true); select pg_temp.fin();
do $$ declare k jsonb := public.comprobar_registro(current_setting('t.g')::uuid); begin
  assert (k->>'entries')::int = 1, format('un gasto con su reparto es UN eslabón: %s', k);
  assert (k->>'intact')::boolean, 'recién creado no cuadra';
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000008b0';
select public.decidir_gasto(current_setting('t.e')::uuid, true, null); select pg_temp.fin();
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000008a0';
select set_config('t.s', public.registrar_liquidacion(current_setting('t.g')::uuid, current_setting('t.bruno')::uuid,
  current_setting('t.ana')::uuid, 2675, 'bizum', current_date, null)::text, true); select pg_temp.fin();
do $$ declare k jsonb := public.comprobar_registro(current_setting('t.g')::uuid); begin
  assert (k->>'entries')::int = 3 and (k->>'intact')::boolean, format('alta, decisión y pago: %s', k);
end $$;
-- La huella no depende de la zona horaria de la sesión.
set local timezone = 'Asia/Tokyo';
do $$ begin assert (public.comprobar_registro(current_setting('t.g')::uuid)->>'intact')::boolean, 'depende de la zona horaria'; end $$;
set local timezone = 'UTC';

-- Editar conserva la versión anterior, con quién la cambió y lo que se había decidido.
savepoint v;
select public.guardar_gasto(current_setting('t.g')::uuid, 'Dentista y placa', 9500,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 9500)),
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 4000),
                    jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 5500)),
  'exact', 'salud', current_date, null, false, null, current_setting('t.e')::uuid); select pg_temp.fin();
reset role;
do $$ declare e jsonb := private.legal_content(current_setting('t.g')::uuid, '2000-01-01', current_date) #> '{expenses,0}'; v jsonb := e -> 'versions'; begin
  assert jsonb_array_length(v) = 3, format('alta, decisión y edición: %s', v);
  assert (v #>> '{0,amount_cents}')::int = 9000 and v #>> '{0,description}' = 'Dentista' and v #>> '{0,by}' = 'Ana', format('versión 1: %s', v -> 0);
  assert v #>> '{1,by}' = 'Bruno' and v #>> '{1,status}' = 'accepted' and v @? '$[1].decisions[*] ? (@.name == "Bruno" && @.decision == "accepted")', format('versión 2: %s', v -> 1);
  assert (v #>> '{2,amount_cents}')::int = 9500 and v #> '{2,shares}' @> '[{"name":"Bruno","amount_cents":5500}]', format('versión 3: %s', v -> 2);
  -- Lo que ve la app sigue siendo lo último, y el dinero de cada versión cuadra.
  assert (e ->> 'amount_cents')::int = 9500, 'la última versión no es la vigente';
  assert (select bool_and((select sum((x ->> 'amount_cents')::int) from jsonb_array_elements(w -> 'shares') x) = (w ->> 'amount_cents')::int)
          from jsonb_array_elements(v) w), 'una versión no suma su total';
  -- Cambiar una versión antigua a mano se nota.
  update public.ledger_chain set snapshot = jsonb_set(snapshot, '{amount}', '1') where group_id = current_setting('t.g')::uuid and seq = 1;
  assert (private.ledger_check(current_setting('t.g')::uuid) ->> 'broken_at')::int = 1, 'no detecta la versión antigua cambiada';
end $$;
rollback to v;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000008a0';

-- Renombrarse no es tocar las cuentas.
reset role;
update public.group_members set display_name = 'Ana P.' where id = current_setting('t.ana')::uuid; select pg_temp.fin();
set local role authenticated;
do $$ begin assert (public.comprobar_registro(current_setting('t.g')::uuid)->>'entries')::int = 3, 'renombrarse altera el registro'; end $$;

-- ---------- Informe y verificación pública ----------
select set_config('t.r', public.generar_informe(current_setting('t.g')::uuid, '2000-01-01', current_date)::text, true);
select set_config('t.h', (select hash from public.legal_reports where id = current_setting('t.r')::uuid), true);
do $$ begin
  assert encode(sha256(convert_to(public.descargar_informe(current_setting('t.r')::uuid), 'UTF8')), 'hex') = current_setting('t.h'),
    'el archivo descargado no da la huella';
  begin
    update public.ledger_chain set digest = 'x'; raise exception 'la app escribe en el registro';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.ledger_chain; raise exception 'la app borra el registro';
  exception when insufficient_privilege then null; end;
end $$;
reset role; set local role anon;
do $$ declare v jsonb := public.verificar_huella(current_setting('t.h')); begin
  assert (v->>'found')::boolean and (v->>'intact')::boolean and (v->>'chain')::boolean, format('no verifica: %s', v);
  assert (v->>'accepted_cents')::bigint = 9000 and (v->>'expenses')::int = 1 and (v->>'settlements')::int = 1, format('recuentos: %s', v);
  assert v::text !~* 'ana|bruno|dentista|peques', format('la verificación pública enseña datos: %s', v);
  assert not (public.verificar_huella(repeat('0', 64))->>'found')::boolean, 'huella inventada';
  assert not (public.verificar_huella('%')->>'found')::boolean and not (public.verificar_huella(null)->>'found')::boolean, 'entrada rara';
  begin perform public.descargar_informe(current_setting('t.r')::uuid); raise exception 'anon descarga';
  exception when insufficient_privilege then null; end;
  begin perform public.comprobar_registro(current_setting('t.g')::uuid); raise exception 'anon comprueba';
  exception when insufficient_privilege then null; end;
end $$;
reset role; set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009f8';
do $$ begin
  assert public.descargar_informe(current_setting('t.r')::uuid) is null, 'un ajeno descarga';
  assert not exists (select 1 from public.ledger_chain), 'un ajeno ve el registro';
  begin perform public.comprobar_registro(current_setting('t.g')::uuid); raise exception 'un ajeno comprueba';
  exception when insufficient_privilege then null; end;
end $$;

-- ---------- Manipulaciones ----------
reset role;
-- a) Cambio a mano con disparadores: queda constancia (un eslabón más) y el informe antiguo sigue valiendo.
savepoint s;
update public.expenses set amount_cents = 9100, group_amount_cents = 9100 where id = current_setting('t.e')::uuid; select pg_temp.fin();
do $$ declare k jsonb := private.ledger_check(current_setting('t.g')::uuid); begin
  assert (k->>'entries')::int = 4 and (k->>'intact')::boolean, format('cambio a mano sin constancia: %s', k); end $$;
rollback to s;
-- b) Cambio saltándose los disparadores: no cuadra.
alter table public.expenses disable trigger user;
update public.expenses set description = 'Otra cosa' where id = current_setting('t.e')::uuid;
do $$ declare k jsonb := private.ledger_check(current_setting('t.g')::uuid); begin
  assert (k->>'altered')::int = 1 and not (k->>'intact')::boolean, format('no detecta el cambio: %s', k); end $$;
rollback to s;
-- c) Reparto cambiado sin disparadores (el total cuadra, el reparto no).
alter table public.expense_shares disable trigger user;
update public.expense_shares set amount_cents = case when member_id = current_setting('t.ana')::uuid then 1000 else 8000 end
  where expense_id = current_setting('t.e')::uuid;
do $$ begin assert not (private.ledger_check(current_setting('t.g')::uuid)->>'intact')::boolean, 'no detecta el reparto'; end $$;
rollback to s;
-- d) Un eslabón cambiado y e) uno borrado del medio.
update public.ledger_chain set digest = repeat('a', 64) where group_id = current_setting('t.g')::uuid and seq = 2;
do $$ begin assert (private.ledger_check(current_setting('t.g')::uuid)->>'broken_at')::int = 2, 'no detecta el eslabón cambiado'; end $$;
rollback to s;
delete from public.ledger_chain where group_id = current_setting('t.g')::uuid and seq = 2;
do $$ begin assert (private.ledger_check(current_setting('t.g')::uuid)->>'broken_at') is not null, 'no detecta el eslabón borrado'; end $$;
rollback to s;
-- f) Cadena rehecha entera tras cambiar un gasto: por dentro cuadra, pero el informe ya emitido la delata.
alter table public.expenses disable trigger user;
update public.expenses set description = 'Otra cosa' where id = current_setting('t.e')::uuid;
delete from public.ledger_chain where group_id = current_setting('t.g')::uuid;
do $$ declare k jsonb; begin
  perform private.ledger_append(current_setting('t.g')::uuid, 'expense', current_setting('t.e')::uuid);
  perform private.ledger_append(current_setting('t.g')::uuid, 'settlement', current_setting('t.s')::uuid);
  k := private.ledger_check(current_setting('t.g')::uuid);
  assert k->>'broken_at' is null and (k->>'altered')::int = 0, format('el caso no es el que se quería probar: %s', k);
  assert (k->>'anchors_broken')::int = 1 and not (k->>'intact')::boolean, format('no detecta la cadena rehecha: %s', k);
  assert not (public.verificar_huella(current_setting('t.h'))->>'chain')::boolean, 'la verificación pública no lo dice';
end $$;
rollback to s;
-- g) Informe guardado cambiado.
update public.legal_reports set content = jsonb_set(content, '{group,name}', '"Otro"') where id = current_setting('t.r')::uuid;
do $$ begin assert not (public.verificar_huella(current_setting('t.h'))->>'intact')::boolean, 'no detecta el informe cambiado'; end $$;
rollback to s;

-- Borrar la cuenta o el grupo no rompe nada.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000008b0';
select public.borrar_mi_cuenta(); select pg_temp.fin();
reset role;
do $$ begin assert (private.ledger_check(current_setting('t.g')::uuid)->>'intact')::boolean, 'borrar la cuenta rompe el registro'; end $$;
delete from public.settlements where group_id = current_setting('t.g')::uuid;
delete from public.expenses where group_id = current_setting('t.g')::uuid;
delete from public.groups where id = current_setting('t.g')::uuid; select pg_temp.fin();
do $$ begin assert not exists (select 1 from public.ledger_chain where group_id = current_setting('t.g')::uuid), 'quedan restos'; end $$;
\echo 'registro_encadenado OK'
rollback;
