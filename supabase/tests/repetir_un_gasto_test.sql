-- =====================================================================
-- Marcar un gasto como recurrente (hacer_recurrente, guardar_gasto_recurrente) y sus reglas:
--   · Se repite exactamente lo guardado, al céntimo y a las mismas personas, en las cuatro formas de repartir.
--   · Aceptar uno no acepta los siguientes. El de origen no se vuelve a apuntar ni cambia de estado.
--   · Reenviar no duplica; una regla borrada no resucita.
--   · Quien no puede, no puede: sin sesión, de fuera, quien observa, quien no lo apuntó.
--   · Queda constancia en el historial del gasto y en audit_log, y el registro encadenado sigue cuadrando.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
set local timezone = 'Europe/Madrid';
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a9', 'ana-r@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000b9', 'bruno-r@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0000-0000000000c9', 'olga-r@example.com', '{"display_name":"Olga"}'),
  ('00000000-0000-0000-0000-0000000000d9', 'xavi-r@example.com', '{"display_name":"Xavi"}');
create function pg_temp.soy(quien text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || quien, true); $$;
create function pg_temp.v(n text) returns uuid language sql as $$ select current_setting('t.' || n)::uuid $$;
create function pg_temp.partes(variadic x text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('member_id', pg_temp.v(split_part(p, ' ', 1)), 'amount_cents', split_part(p, ' ', 2)::bigint)
    || case when split_part(p, ' ', 3) = '' then '{}' else jsonb_build_object('weight', split_part(p, ' ', 3)::int) end) from unnest(x) p $$;
create function pg_temp.fecha(d date, f public.recurrence, n int) returns date language sql security definer as $$ select private.recurring_date(d, f, n) $$;
create function pg_temp.falla(q text, codigo text, que text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlstate <> codigo then raise exception '%: esperaba % y da % (%)', que, codigo, sqlstate, sqlerrm; end if;
    return;
  end;
  raise exception 'Ha dejado: %', que;
end $$;

set local role authenticated;
select pg_temp.soy('a9');
select set_config('t.g', public.crear_grupo('Piso', 'piso')::text, true);
reset role;
insert into public.group_members (group_id, user_id, display_name, role) values
  (pg_temp.v('g'), '00000000-0000-0000-0000-0000000000b9', 'Bruno', 'member'),
  (pg_temp.v('g'), '00000000-0000-0000-0000-0000000000c9', 'Olga', 'observer'),
  (pg_temp.v('g'), null, 'Carla', 'member');
select set_config('t.' || lower(display_name), id::text, true) from public.group_members where group_id = pg_temp.v('g');
insert into public.group_children (group_id, name) values (pg_temp.v('g'), 'Peque');
select set_config('t.hijo', id::text, true) from public.group_children where group_id = pg_temp.v('g');

-- Marca el gasto, hace llegar la fecha y compara: mismo importe, pagador, reparto, pesos, categoría e hijo.
create function pg_temp.igual_al_repetir(p_expense uuid, que text) returns uuid language plpgsql security definer as $$
declare rid uuid; o public.expenses; r public.recurring_expenses; c public.expenses;
begin
  rid := public.hacer_recurrente(p_expense, 'monthly');
  select * into r from public.recurring_expenses where id = rid;
  select * into o from public.expenses where id = p_expense;
  if r.next_on <= current_date or r.generated_count < 1 then raise exception '%: volvería a apuntar el de origen', que; end if;
  if o.recurring_id <> rid or r.source_expense <> o.id then raise exception '%: sin enlazar', que; end if;
  -- Llega la fecha: se retrasa la regla y su origen lo mismo.
  update public.expenses set spent_at = spent_at - 40 where id = o.id;
  update public.recurring_expenses set anchor_on = anchor_on - 40, next_on = private.recurring_date(anchor_on - 40, frequency, generated_count) where id = rid;
  if private.generar_recurrentes_de(o.group_id) <> 1 then raise exception '%: no se ha apuntado una sola vez', que; end if;
  select * into c from public.expenses where recurring_id = rid and id <> o.id;
  if (c.group_amount_cents, c.description, c.category, c.child_id, c.created_by, c.is_extraordinary)
     is distinct from (o.group_amount_cents, o.description, o.category, o.child_id, o.created_by, false) then
    raise exception '%: el repetido no es el mismo gasto', que; end if;
  if exists (select 1 from (select member_id, amount_cents from public.expense_shares where expense_id = o.id and amount_cents <> 0) a
             full join (select member_id, amount_cents from public.expense_shares where expense_id = c.id) b using (member_id)
             where a.amount_cents is distinct from b.amount_cents) then
    raise exception '%: el reparto no es el mismo al céntimo', que; end if;
  if (select array_agg(member_id::text || amount_cents) from public.expense_payers where expense_id = o.id)
     <> (select array_agg(member_id::text || amount_cents) from public.expense_payers where expense_id = c.id) then
    raise exception '%: no paga la misma persona', que; end if;
  if c.status <> 'pending' then raise exception '%: ha entrado como % sin preguntar', que, c.status; end if;
  perform public.pausar_recurrente(rid, false);
  return rid;
end $$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------- 1. Las cuatro formas de repartir, con céntimos sueltos ----------
set local role authenticated;
do $$
declare g uuid := pg_temp.v('g'); e uuid; r uuid; quien text;
begin
  -- 100,00 € entre tres: el céntimo suelto, por turno, a cada persona. Tiene que tocarle siempre a la misma.
  foreach quien in array array['ana', 'bruno', 'carla'] loop
    e := public.guardar_gasto(g, 'Luz', 10000, pg_temp.partes('ana 10000'),
      pg_temp.partes('ana ' || 3333 + (quien = 'ana')::int, 'bruno ' || 3333 + (quien = 'bruno')::int, 'carla ' || 3333 + (quien = 'carla')::int), 'equal', 'casa');
    r := pg_temp.igual_al_repetir(e, 'a partes iguales, céntimo de ' || quien);
    if (select split from public.recurring_expenses where id = r) <> 'equal' then raise exception 'Ha dejado de ser a partes iguales'; end if;
  end loop;
  e := public.guardar_gasto(g, 'Alquiler', 70001, pg_temp.partes('bruno 70001'), pg_temp.partes('ana 45501 6500', 'bruno 24500 3500'), 'percent');
  r := pg_temp.igual_al_repetir(e, 'por porcentaje');
  if (select split from public.recurring_expenses where id = r) <> 'percent' then raise exception 'Ha perdido los porcentajes'; end if;
  -- Todo de una persona, con la otra al 0 %.
  e := public.guardar_gasto(g, 'Todo tuyo', 70000, pg_temp.partes('ana 70000'), pg_temp.partes('ana 0 0', 'bruno 70000 10000'), 'percent');
  perform pg_temp.igual_al_repetir(e, '100 % de una persona');
  e := public.guardar_gasto(g, 'Internet', 1000, pg_temp.partes('ana 1000'), pg_temp.partes('ana 667 2', 'bruno 333 1'), 'shares');
  perform pg_temp.igual_al_repetir(e, 'por partes');
  e := public.guardar_gasto(g, 'Gimnasio', 1001, pg_temp.partes('ana 1001'), pg_temp.partes('ana 1', 'bruno 1000'), 'exact');
  perform pg_temp.igual_al_repetir(e, 'por importes');
  -- Un cliente manipulado dice «50 %» y guarda 90/10: mandan los importes, que es lo que se vio.
  e := public.guardar_gasto(g, 'Raro', 1000, pg_temp.partes('ana 1000'), pg_temp.partes('ana 900 5000', 'bruno 100 5000'), 'percent');
  r := pg_temp.igual_al_repetir(e, 'pesos que no cuadran');
  if (select split from public.recurring_expenses where id = r) <> 'exact' then raise exception 'Se ha fiado de unos pesos falsos'; end if;
  e := public.guardar_gasto(g, 'Raro 2', 1000, pg_temp.partes('ana 1000'), pg_temp.partes('ana 990', 'bruno 10'), 'equal');
  perform pg_temp.igual_al_repetir(e, '«iguales» que no lo son');
end $$;

-- ---------- 2. Apuntar y marcar a la vez; reenviar no duplica ----------
do $$
declare g uuid := pg_temp.v('g'); k uuid := gen_random_uuid(); e uuid; e2 uuid; r public.recurring_expenses; n int;
begin
  for i in 1..2 loop
    e2 := public.guardar_gasto_recurrente(g, 'Comedor', 9000, pg_temp.partes('ana 9000'), pg_temp.partes('ana 4500', 'bruno 4500'),
      'equal', current_date, k, 'weekly', 'ninos', 'Nota', pg_temp.v('hijo'));
    if e is not null and e <> e2 then raise exception 'El reenvío ha creado otro gasto'; end if;
    e := e2;
  end loop;
  select count(*) into n from public.recurring_expenses where source_expense = e;
  if n <> 1 then raise exception 'Hay % reglas', n; end if;
  select * into r from public.recurring_expenses where source_expense = e;
  if r.next_on <> current_date + 7 or r.child_id is distinct from pg_temp.v('hijo') or r.category <> 'ninos' then
    raise exception 'Regla mal: %', r; end if;
  if public.generar_recurrentes(g) <> 0 then raise exception 'Se ha apuntado dos veces el mismo día'; end if;
  if public.hacer_recurrente(e, 'weekly') <> r.id then raise exception 'Marcar dos veces crea otra regla'; end if;
  perform pg_temp.falla(format('select public.hacer_recurrente(%L, %L)', e, 'yearly'), '22023', 'marcar otra vez con otra frecuencia');
  -- Aunque el gasto entre, si no se puede repetir no queda ninguno de los dos.
  perform pg_temp.falla(format('select public.guardar_gasto_recurrente(%L, %L, 1000, %L, %L, %L, current_date, gen_random_uuid(), %L)',
    g, 'Entre dos', pg_temp.partes('ana 500', 'bruno 500'), pg_temp.partes('ana 500', 'bruno 500'), 'equal', 'monthly'), '22023', 'varios pagadores');
  if exists (select 1 from public.expenses where description = 'Entre dos') then raise exception 'Ha dejado el gasto a medias'; end if;
  perform pg_temp.falla(format('select public.guardar_gasto_recurrente(%L, %L, 1000, %L, %L, %L, current_date, null, %L)',
    g, 'Sin clave', pg_temp.partes('ana 1000'), pg_temp.partes('ana 1000'), 'equal', 'monthly'), '22023', 'sin clave');

  -- Bruno acepta el de hoy: los siguientes se le preguntan igual.
  perform pg_temp.soy('b9');
  perform public.decidir_gasto(e, true);
  if (select status from public.expenses where id = e) <> 'accepted' then raise exception 'Marcarlo ha estropeado la aceptación'; end if;
  perform pg_temp.soy('a9');
  perform set_config('t.e', e::text, true); perform set_config('t.r', r.id::text, true); perform set_config('t.k', k::text, true);
end $$;
reset role;
update public.expenses set spent_at = spent_at - 7 where id = pg_temp.v('e');
update public.recurring_expenses set anchor_on = anchor_on - 7, next_on = current_date where id = pg_temp.v('r');
set local role authenticated;
do $$
begin
  if public.generar_recurrentes(pg_temp.v('g')) <> 1 then raise exception 'No ha llegado la segunda vez'; end if;
  if (select status from public.expenses where recurring_id = pg_temp.v('r') and id <> pg_temp.v('e')) <> 'pending' then
    raise exception 'Aceptar uno ha aceptado el siguiente'; end if;
end $$;

-- ---------- 3. Fechas: un gasto antiguo no recupera lo pasado; fin de mes ----------
do $$
declare g uuid := pg_temp.v('g'); e uuid; rid uuid; r public.recurring_expenses;
begin
  e := public.guardar_gasto(g, 'Viejo', 500, pg_temp.partes('ana 500'), pg_temp.partes('bruno 500'), 'exact', p_spent_at => current_date - 100);
  rid := public.hacer_recurrente(e, 'monthly', gen_random_uuid(), 1);
  select * into r from public.recurring_expenses where id = rid;
  if r.next_on < current_date or r.next_on <> pg_temp.fecha(current_date - 100, 'monthly', r.generated_count)
     or pg_temp.fecha(current_date - 100, 'monthly', r.generated_count - 1) >= current_date then
    raise exception 'La próxima fecha no es la primera desde hoy: %', r.next_on; end if;
  perform public.borrar_recurrente(r.id);
end $$;

-- ---------- 4. Lo que no se puede ----------
do $$
declare g uuid := pg_temp.v('g'); e uuid; k uuid := gen_random_uuid(); r uuid; r2 uuid;
begin
  perform pg_temp.falla(format('select public.hacer_recurrente(%L, %L, null, 99)', pg_temp.v('e'), 'weekly'), '22023', 'una versión que no es la vista');
  e := public.guardar_gasto(g, 'Extra', 500, pg_temp.partes('ana 500'), pg_temp.partes('bruno 500'), 'exact', p_is_extraordinary => true);
  perform pg_temp.falla(format('select public.hacer_recurrente(%L, %L)', e, 'monthly'), '22023', 'un extraordinario');
  e := public.guardar_gasto(g, 'Cena', 500, pg_temp.partes('ana 500'), pg_temp.partes('bruno 500'), 'exact');
  perform pg_temp.falla(format('select public.hacer_recurrente(%L, null)', e), '22023', 'sin frecuencia');
  -- De otros: Bruno lo ve y participa, pero no lo apuntó. Olga observa. Xavi ni lo ve.
  perform pg_temp.soy('b9');
  perform pg_temp.falla(format('select public.hacer_recurrente(%L, %L)', e, 'monthly'), '42501', 'quien no lo apuntó');
  perform pg_temp.soy('c9');
  perform pg_temp.falla(format('select public.hacer_recurrente(%L, %L)', e, 'monthly'), '42501', 'quien observa');
  perform pg_temp.falla(format('select public.guardar_gasto_recurrente(%L, %L, 1000, %L, %L, %L, current_date, gen_random_uuid(), %L)',
    g, 'Olga', pg_temp.partes('ana 1000'), pg_temp.partes('ana 1000'), 'equal', 'monthly'), '42501', 'apuntar quien observa');
  perform pg_temp.soy('d9');
  perform pg_temp.falla(format('select public.hacer_recurrente(%L, %L)', e, 'monthly'), 'P0002', 'alguien de fuera');
  perform pg_temp.falla(format('select public.guardar_gasto_recurrente(%L, %L, 1000, %L, %L, %L, current_date, gen_random_uuid(), %L)',
    g, 'Xavi', pg_temp.partes('ana 1000'), pg_temp.partes('ana 1000'), 'equal', 'monthly'), '42501', 'apuntar alguien de fuera');
  perform pg_temp.soy('b9');
  perform public.decidir_gasto(e, false, 'No fui');
  perform pg_temp.soy('a9');
  perform pg_temp.falla(format('select public.hacer_recurrente(%L, %L)', e, 'monthly'), '22023', 'un gasto rechazado');

  -- Dejar de repetir y reenviar el toque de antes: no vuelve. Marcarlo de nuevo a propósito, sí.
  e := public.guardar_gasto(g, 'Agua', 500, pg_temp.partes('ana 500'), pg_temp.partes('bruno 500'), 'exact');
  r := public.hacer_recurrente(e, 'monthly', k);
  perform public.borrar_recurrente(r);
  if public.hacer_recurrente(e, 'monthly', k) <> r or exists (select 1 from public.recurring_expenses where source_expense = e and deleted_at is null) then
    raise exception 'Un reenvío ha resucitado la regla'; end if;
  perform pg_temp.falla(format('select public.hacer_recurrente(%L, %L, %L)', pg_temp.v('e'), 'weekly', k), '22023', 'la clave de otro gasto');
  r2 := public.hacer_recurrente(e, 'monthly', gen_random_uuid());
  if r2 = r then raise exception 'No se puede volver a marcar'; end if;
  perform public.pausar_recurrente(r2, false); perform public.pausar_recurrente(r2, false); perform public.pausar_recurrente(r2, true);

  -- Editar: la regla antigua se puede cambiar, y cambiar solo cada cuánto no pisa ni recupera nada.
  perform public.guardar_recurrente(g, 'Agua', 700, pg_temp.v('ana'), array[pg_temp.v('ana'), pg_temp.v('bruno')], 'yearly',
    current_date, 'casa', r2, null, array[1, 2], 'shares');
  if (select (next_on, split, category)::text from public.recurring_expenses where id = r2)
     <> ((current_date + interval '1 year')::date, 'shares'::public.split_kind, 'casa')::text then raise exception 'Cambio mal guardado'; end if;
  if public.generar_recurrentes(g) <> 0 then raise exception 'Cambiar cada cuánto ha vuelto a apuntar'; end if;
  perform pg_temp.falla(format('select public.guardar_recurrente(%L, %L, 700, %L, array[%L, %L]::uuid[], %L, current_date, p_weights => array[1, 698], p_split => %L)',
    g, 'Mal', pg_temp.v('ana'), pg_temp.v('ana'), pg_temp.v('bruno'), 'monthly', 'exact'), '22023', 'importes que no suman');
  perform pg_temp.falla(format('select public.guardar_recurrente(%L, %L, 700, %L, array[%L, %L]::uuid[], %L, current_date, p_split => %L)',
    g, 'Mal', pg_temp.v('ana'), pg_temp.v('ana'), pg_temp.v('bruno'), 'monthly', 'shares'), '22023', 'partes sin pesos');
  perform set_config('t.agua', e::text, true); perform set_config('t.r2', r2::text, true);
end $$;
reset role;
update public.recurring_expenses set anchor_on = current_date - 800 where id = pg_temp.v('r2');
set local role authenticated;
select public.guardar_recurrente(pg_temp.v('g'), 'Agua', 800, pg_temp.v('ana'), array[pg_temp.v('ana'), pg_temp.v('bruno')], 'yearly',
  current_date - 800, 'casa', pg_temp.v('r2'), null, array[1, 2], 'shares');
select public.guardar_recurrente(pg_temp.v('g'), 'Agua', 800, pg_temp.v('ana'), array[pg_temp.v('ana'), pg_temp.v('bruno')], 'yearly',
  current_date - 800, 'casa', pg_temp.v('r2'), null, array[1, 2], 'shares');

-- ---------- 5. Constancia ----------
reset role;
do $$
declare t text;
begin
  select string_agg(body, ' ' order by created_at, ctid) into t from public.expense_messages where expense_id = pg_temp.v('agua') and kind = 'system';
  if t is distinct from 'Se repite cada mes. Ya no se repite. Se repite cada mes. Repetición en pausa. Vuelve a repetirse. '
    || 'Ha cambiado lo que se apuntará en las próximas fechas. Ha cambiado lo que se apuntará en las próximas fechas.' then
    raise exception 'Historial del gasto: %', t; end if;
  if (select count(*) from public.audit_log where entity = 'recurring_expenses' and entity_id = pg_temp.v('r2') and action = 'insert'
      and actor = '00000000-0000-0000-0000-0000000000a9') <> 1 then raise exception 'La creación no está en audit_log'; end if;
  if (select count(*) from public.audit_log where entity = 'recurring_expenses' and entity_id = pg_temp.v('r')) <> 1 + 1 then
    raise exception 'Avanzar la fecha llena el historial, o falta el cambio'; end if;
  if has_function_privilege('anon', 'public.hacer_recurrente(uuid, public.recurrence, uuid, integer)', 'execute')
     or has_function_privilege('authenticated', 'private.anotar_repeticion(public.recurring_expenses, text)', 'execute')
     or has_function_privilege('authenticated', 'private.repartir(bigint, uuid[], integer[])', 'execute')
     or has_table_privilege('authenticated', 'public.recurring_expenses', 'insert') then raise exception 'Permisos de más'; end if;
end $$;
set constraints all immediate;

-- ---------- 6. Alguien se va ----------
update public.group_members set left_at = now() where id = pg_temp.v('bruno');
set local role authenticated;
select pg_temp.falla(format('select public.hacer_recurrente(%L, %L)',
  (select id from public.expenses where description = 'Internet' and recurring_id is not null limit 1), 'yearly'), '22023', 'con alguien que salió');
rollback;
\echo 'repetir_un_gasto: OK'
