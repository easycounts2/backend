-- =====================================================================
-- Quien subió un recibo puede borrarlo siempre, también aceptado, cambiado o fuera del grupo; el gasto sigue como estaba
-- y el historial dice quién fue. Nadie borra el de otra persona. La descarga llega a los dispositivos y a los grupos
-- dejados, y ahí solo a la parte propia.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-00ad-' || lpad(i::text, 12, '0'))::uuid, n || '@example.com', jsonb_build_object('display_name', n)
from (values (1, 'Ana'), (2, 'Bruno'), (3, 'Carla')) as x(i, n);
create function pg_temp.soy(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00ad-' || lpad(i::text, 12, '0'), true) $$;
create function pg_temp.g() returns uuid language sql as $$ select current_setting('t.g')::uuid $$;
create function pg_temp.m(n text) returns uuid language sql security definer as $$
  select id from public.group_members where group_id = pg_temp.g() and display_name = n $$;
create function pg_temp.falla(q text, que text) returns void language plpgsql as $$
begin
  begin execute q; exception when insufficient_privilege or invalid_parameter_value or no_data_found then return; end;
  raise exception 'Se ha podido: %', que;
end $$;
-- Sube un recibo a un gasto de Ana, a medias con Bruno.
create function pg_temp.sube(i int, e uuid, f text) returns text language plpgsql as $$
declare p text := pg_temp.g() || '/' || e || '/' || f;
begin
  perform pg_temp.soy(i);
  insert into storage.objects (bucket_id, name, owner) values ('receipts', p, auth.uid());
  perform public.adjuntar_recibo(e, p);
  return p;
end $$;
create function pg_temp.gasto(que text) returns uuid language plpgsql as $$
begin
  perform pg_temp.soy(1);
  return public.guardar_gasto(pg_temp.g(), que, 1000, jsonb_build_array(jsonb_build_object('member_id', pg_temp.m('Ana'), 'amount_cents', 1000)),
    jsonb_build_array(jsonb_build_object('member_id', pg_temp.m('Ana'), 'amount_cents', 400), jsonb_build_object('member_id', pg_temp.m('Bruno'), 'amount_cents', 600)));
end $$;
create function pg_temp.borra(p text) returns int language plpgsql as $$
declare n int; begin delete from storage.objects where name = p; get diagnostics n = row_count; return n; end $$;
grant delete on storage.objects to authenticated;

select pg_temp.soy(1);
select set_config('t.g', public.crear_grupo('Casa', 'coparentalidad')::text, true);
insert into public.group_members (group_id, user_id, display_name, role) values
  (pg_temp.g(), '00000000-0000-0000-00ad-000000000002', 'Bruno', 'admin'),
  (pg_temp.g(), '00000000-0000-0000-00ad-000000000003', 'Carla', 'member');

set local role authenticated;
do $$
declare e uuid := pg_temp.gasto('Dentista'); p1 text; p2 text; pb text; antes jsonb; x public.expenses; r record; n int;
begin
  -- Aceptado por Bruno, y cambiado después por Ana: hay dos archivos.
  p1 := pg_temp.sube(1, e, 'uno.jpg');
  perform pg_temp.soy(2); perform public.decidir_gasto(e, true);
  -- El registro encadenado se escribe al confirmar; aquí todo es una sola transacción.
  set constraints all immediate; set constraints all deferred;
  p2 := pg_temp.sube(1, e, 'dos.jpg');
  set constraints all immediate; set constraints all deferred;
  select jsonb_build_object('s', status, 'a', group_amount_cents) into antes from public.expenses where id = e;
  assert pg_temp.borra(p1) = 0, 'Sin pedirlo se ha borrado un recibo aceptado';
  assert (select count(*) from public.mis_recibos(e)) = 2 and (select path from public.mis_recibos(e) where current) = p2,
    'Ana no ve sus dos recibos';

  -- Bruno administra, pero no lo subió.
  perform pg_temp.soy(2);
  assert (select count(*) from public.mis_recibos()) = 0, 'Bruno ve como suyos los recibos de Ana';
  perform pg_temp.falla(format('select public.borrar_recibo(%L, %L)', e, p2), 'borrar el recibo de otra persona');
  assert pg_temp.borra(p2) = 0, 'Bruno ha borrado el archivo de Ana';

  perform pg_temp.soy(1);
  perform pg_temp.falla(format('select public.borrar_recibo(%L, %L)', gen_random_uuid(), p2), 'borrar con el gasto cambiado');
  -- El anterior: el gasto no lo enseña y no se entera.
  assert public.borrar_recibo(e, p1) = p1 and pg_temp.borra(p1) = 1, 'No borra el recibo anterior';
  assert (select receipt_path from public.expenses where id = e) = p2, 'Borrar el anterior ha quitado el actual';
  -- El actual, ya aceptado.
  assert public.borrar_recibo(e, p2) = p2 and pg_temp.borra(p2) = 1, 'No borra el recibo aceptado';
  select * into x from public.expenses where id = e;
  assert x.receipt_path is null, 'El gasto sigue enseñando el recibo';
  assert jsonb_build_object('s', x.status, 'a', x.group_amount_cents) = antes, 'Ha cambiado el estado o el importe';
  assert (select count(*) from public.expense_messages where expense_id = e and kind = 'system'
          and member_id = pg_temp.m('Ana') and body = 'Ha borrado el recibo que subió.') = 1, 'No consta quién lo borró';
  perform pg_temp.falla(format('select public.borrar_recibo(%L, %L)', e, p2), 'borrar dos veces');
  set constraints all immediate; set constraints all deferred;
  assert (public.comprobar_registro(pg_temp.g()) ->> 'intact')::boolean, 'El registro no cuadra';
  -- Quien lo aceptó puede ponerlo en disputa.
  perform pg_temp.soy(2); perform public.disputar_gasto(e, 'Sin recibo no lo veo');

  -- Bruno sube uno al gasto de Ana y deja el grupo: sigue viendo y pudiendo borrar el suyo, y solo el suyo.
  e := pg_temp.gasto('Libros'); p1 := pg_temp.sube(1, e, 'ana.jpg'); pb := pg_temp.sube(2, e, 'bruno.jpg');
  perform public.decidir_gasto(e, true);
  perform public.salir_del_grupo(pg_temp.g());
  assert (select array_agg(name) from storage.objects) = array[pb], 'Fuera del grupo no ve justo lo que subió';
  assert (select count(*) from public.expenses) = 0, 'Fuera del grupo sigue leyendo gastos';
  perform set_config('t.pb', pb, true); perform set_config('t.pa', p1, true); perform set_config('t.libros', e::text, true);
end $$;

-- ---------- La descarga ----------
do $$
declare d jsonb; g jsonb;
begin
  perform pg_temp.soy(2);
  perform public.guardar_token_push('ExponentPushToken[abcdefghWXYZ]', 'ios');
  d := public.mis_otros_datos();
  assert d -> 'devices' -> 0 ->> 'token_ending' = 'WXYZ' and d::text not like '%abcdefgh%', 'El dispositivo sale mal o entero';
  assert jsonb_array_length(d -> 'groups_i_left') = 1, 'Falta el grupo que ha dejado';
  g := d -> 'groups_i_left' -> 0;
  assert g -> 'group' ->> 'name' = 'Casa' and jsonb_array_length(g -> 'expenses') = 2, 'Faltan sus gastos';
  assert (select bool_and((x ->> 'my_share_cents')::int = 600 and (x ->> 'i_paid_cents')::int = 0) from jsonb_array_elements(g -> 'expenses') x),
    'Su parte no cuadra';
  assert jsonb_array_length(g -> 'my_messages') = 1 and jsonb_array_length(g -> 'my_decisions') = 2, 'Faltan sus mensajes o decisiones';
  -- Ni los nombres ni la parte de los demás.
  assert d::text not like '%Ana%' and d::text not like '%Carla%' and d::text not like '%"400"%' and d::text not like '%: 400%', 'Sale algo de otra persona';
  -- A quien sigue en el grupo no se le repite, y a quien no participa no le sale nada.
  perform pg_temp.soy(1);
  assert public.mis_otros_datos() -> 'groups_i_left' = '[]'::jsonb and public.mis_otros_datos() -> 'devices' = '[]'::jsonb, 'Ana recibe datos de más';
  perform pg_temp.soy(3); perform public.salir_del_grupo(pg_temp.g());
  assert public.mis_otros_datos() -> 'groups_i_left' -> 0 -> 'expenses' = '[]'::jsonb, 'Carla ve gastos en los que no participa';
end $$;

-- ---------- Todos de una vez, antes de borrar la cuenta ----------
do $$
declare rutas text[];
begin
  perform pg_temp.soy(2);
  rutas := public.borrar_mis_recibos();
  assert rutas = array[current_setting('t.pb')], 'No devuelve justo los suyos';
  assert pg_temp.borra(current_setting('t.pb')) = 1, 'Fuera del grupo no puede borrar el suyo';
  perform pg_temp.soy(1);
  assert (select receipt_path is null from public.expenses where id = current_setting('t.libros')::uuid), 'El gasto enseña un recibo borrado';
  -- Ana lo pide pero su móvil se queda sin red: el archivo sigue ahí.
  perform public.borrar_recibo(current_setting('t.libros')::uuid, current_setting('t.pa'));
end $$;
reset role;
do $$
begin
  perform private.tareas_diarias();
  assert not exists (select 1 from private.outbox where kind = 'borrar_archivo'), 'Se encarga sin dar tiempo a la app';
  assert (select array_agg(path) from private.receipt_removals) = array[current_setting('t.pa')], 'Quedan peticiones ya cumplidas';
  update private.receipt_removals set asked_at = now() - interval '2 hours';
  perform private.tareas_diarias(); perform private.tareas_diarias();
  assert (select count(*) from private.outbox where kind = 'borrar_archivo' and payload ->> 'path' = current_setting('t.pa')) = 1,
    'El archivo que la app no pudo borrar no se encarga una sola vez';
  assert not has_function_privilege('anon', 'public.borrar_recibo(uuid, text)', 'execute')
     and not has_function_privilege('anon', 'public.mis_recibos(uuid)', 'execute')
     and not has_function_privilege('anon', 'public.mis_otros_datos()', 'execute')
     and not has_function_privilege('anon', 'public.borrar_mis_recibos()', 'execute')
     and not has_function_privilege('authenticated', 'private.pedir_borrado(text)', 'execute')
     and not has_table_privilege('authenticated', 'private.receipt_removals', 'select'), 'Permisos de más';
end $$;
rollback;
