-- =====================================================================
-- Denunciar no deja rastro en el grupo; se consulta con una referencia; ocultar quita textos y recibo sin mover un
-- céntimo ni romper la cadena; una cuenta bloqueada mira y se marcha, pero no cambia nada; y todo nace cerrado.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-00de-' || lpad(i::text, 12, '0'))::uuid, n || '@example.com', jsonb_build_object('display_name', n)
from (values (1, 'Ana'), (2, 'Bruno'), (3, 'Carla')) as x(i, n);
create function pg_temp.soy(i int) returns uuid language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00de-' || lpad(i::text, 12, '0'), true)::uuid $$;
create function pg_temp.g() returns uuid language sql as $$ select current_setting('t.g')::uuid $$;
create function pg_temp.e() returns uuid language sql as $$ select current_setting('t.e')::uuid $$;
create function pg_temp.m(i int) returns uuid language sql security definer as $$
  select id from public.group_members where group_id = pg_temp.g() and user_id = ('00000000-0000-0000-00de-' || lpad(i::text, 12, '0'))::uuid $$;
create function pg_temp.falla(q text, que text) returns void language plpgsql as $$
begin
  begin execute q; exception when insufficient_privilege or invalid_parameter_value or no_data_found then return; end;
  raise exception 'Se ha podido: %', que;
end $$;
create function pg_temp.pide(ruta text, lee boolean default false) returns text language plpgsql as $$
begin
  perform set_config('request.path', ruta, true);
  if lee then set local transaction_read_only = on; end if;
  perform private.antes_de_peticion();
  return 'pasa';
exception when sqlstate 'PGRST' then return sqlerrm::jsonb ->> 'code';
end $$;
-- Lo que el grupo puede notar: cualquier fila suya, de cualquier tabla con historial.
create function pg_temp.rastro() returns text language sql as $$
  select concat_ws('/', (select count(*) from public.audit_log), (select count(*) from public.ledger_chain), (select count(*) from public.expense_messages),
    (select count(*) from private.outbox), (select count(*) from private.access_chain), (select md5(string_agg(e::text, '')) from public.expenses e)) $$;

select pg_temp.soy(1);
select set_config('t.g', public.crear_grupo('Piso', 'piso')::text, true);
insert into public.group_members (group_id, user_id, display_name) values (pg_temp.g(), pg_temp.soy(2), 'Bruno');
insert into public.group_members (group_id, display_name) values (pg_temp.g(), 'Sin cuenta');
select pg_temp.soy(2);
select set_config('t.e', public.guardar_gasto(pg_temp.g(), 'Insulto en el concepto', 1000, jsonb_build_array(jsonb_build_object('member_id', pg_temp.m(2), 'amount_cents', 1000)),
  jsonb_build_array(jsonb_build_object('member_id', pg_temp.m(1), 'amount_cents', 333), jsonb_build_object('member_id', pg_temp.m(2), 'amount_cents', 667)),
  'exact', null, current_date, 'Insulto en la nota')::text, true);
insert into storage.objects (bucket_id, name, owner) values ('receipts', pg_temp.g() || '/' || pg_temp.e() || '/foto.jpg', pg_temp.soy(2));
select public.adjuntar_recibo(pg_temp.e(), pg_temp.g() || '/' || pg_temp.e() || '/foto.jpg');
set constraints all immediate; set constraints all deferred;
select pg_temp.soy(1);
select public.decidir_gasto(pg_temp.e(), false, 'Insulto en el motivo');
set constraints all immediate; set constraints all deferred;

-- ---------- Nace cerrado, y no se abre con un correo de ejemplo ----------
do $$
declare c text;
begin
  assert public.canal_de_denuncias() = '{"abierto": false, "correo": null}', 'nace abierto';
  perform pg_temp.falla(format('select public.denunciar(''acoso'', gen_random_uuid(), %L)', pg_temp.e()), 'denunciar con el canal cerrado');
  perform pg_temp.falla($q$select public.denunciar_sin_cuenta('acoso', 'Grupo Piso', 'Hay insultos en un gasto', gen_random_uuid())$q$, 'el formulario público cerrado');
  foreach c in array array['', 'nadie', 'denuncias@easycounts.example', 'a@example.com', 'a@b.test'] loop
    perform pg_temp.falla(format('select private.abrir_denuncias(true, %L)', c), 'abrir con ' || c);
  end loop;
  perform private.abrir_denuncias(true, 'pruebas@correo-real.es');
  assert public.canal_de_denuncias() ->> 'correo' = 'pruebas@correo-real.es', 'no dice a quién escribir';
end $$;

-- ---------- Denunciar desde la app ----------
create temp table refs (n text primary key, r text) on commit drop;
grant all on refs to authenticated, anon;
select set_config('t.antes', pg_temp.rastro(), true);
set local role authenticated;
do $$
declare k uuid := gen_random_uuid(); a text;
begin
  perform pg_temp.soy(1);
  a := public.denunciar('acoso', k, pg_temp.e(), null, 'Me insulta');
  assert a ~ '^[0-9A-F]{5}-[0-9A-F]{5}$', 'sin referencia: ' || a;
  assert public.denunciar('acoso', k, pg_temp.e()) = a, 'con dos toques salen dos denuncias';
  insert into refs values ('gasto', a), ('persona', public.denunciar('amenazas', gen_random_uuid(), null, pg_temp.m(2)));
  assert (select count(*) from public.mis_denuncias()) = 2, 'no salen en «Descargar mis datos»';
  perform pg_temp.falla(format('select public.denunciar(''acoso'', gen_random_uuid(), null, %L)', pg_temp.m(1)), 'denunciarse a una misma');
  perform pg_temp.falla(format('select public.denunciar(''porque sí'', gen_random_uuid(), %L)', pg_temp.e()), 'un motivo inventado');
  perform pg_temp.falla('select public.denunciar(''acoso'', gen_random_uuid())', 'no decir qué');
  perform pg_temp.soy(3);
  perform pg_temp.falla(format('select public.denunciar(''acoso'', gen_random_uuid(), %L)', pg_temp.e()), 'denunciar desde fuera del grupo');
  -- Ni la clave de envío de otra persona devuelve su referencia.
  perform pg_temp.falla(format('select public.denunciar(''acoso'', %L, %L)', k, pg_temp.e()), 'usar la clave de otra persona');
  assert (select count(*) from public.mis_denuncias()) = 0, 'Carla ve las denuncias de Ana';
  perform pg_temp.falla('select * from private.reports', 'leer la tabla de denuncias');
  perform pg_temp.falla('select * from private.denuncias_pendientes()', 'leer las pendientes');
  perform pg_temp.falla('select private.resolver_denuncia(''x'', ''nada'', ''porque quiero'', ''yo'')', 'resolver desde la app');
end $$;
reset role;
do $$ begin assert pg_temp.rastro() = current_setting('t.antes'), 'el grupo puede enterarse de la denuncia'; end $$;

-- ---------- Sin cuenta ----------
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
do $$
declare k uuid := gen_random_uuid(); a text;
begin
  a := public.denunciar_sin_cuenta('oponerse', 'Grupo Piso, me llaman Sin cuenta', 'No quiero que guardéis mi nombre', k, 'alguien@example.com');
  assert public.denunciar_sin_cuenta('oponerse', 'Grupo Piso, me llaman Sin cuenta', 'No quiero que guardéis mi nombre', k) = a, 'se repite al reintentar';
  insert into refs values ('publica', a);
  perform pg_temp.falla($q$select public.denunciar_sin_cuenta('acoso', '', 'Hay insultos en un gasto', gen_random_uuid())$q$, 'sin decir dónde');
  perform pg_temp.falla($q$select public.denunciar_sin_cuenta('acoso', 'Grupo', 'mal', gen_random_uuid())$q$, 'sin contar qué pasa');
  perform pg_temp.falla($q$select public.denunciar_sin_cuenta('acoso', 'Grupo', 'Hay insultos en un gasto', gen_random_uuid(), 'no es un correo')$q$, 'un correo que no lo es');
  assert public.consultar_denuncia(lower(replace(a, '-', ' '))) ->> 'status' = 'recibida', 'no se encuentra escrita de otra forma';
  assert not public.consultar_denuncia(a) ?| array['body', 'contact', 'place', 'reason'], 'la consulta cuenta de más';
  assert public.consultar_denuncia('00000-00000') is null and public.consultar_denuncia('') is null and public.consultar_denuncia(null) is null, 'inventa una respuesta';
end $$;
reset role;

-- ---------- Responder ----------
create function pg_temp.r(que text) returns text language sql as $$ select r from refs where n = que $$;
do $$
begin
  assert (select count(*) from private.denuncias_pendientes()) = 3, 'faltan pendientes';
  assert (select reference from private.denuncias_pendientes() limit 1) = pg_temp.r('persona'), 'lo urgente no va primero';
  assert (select como_estaba ->> 'description' from private.denuncias_pendientes() where reference = pg_temp.r('gasto')) = 'Insulto en el concepto', 'no guarda cómo estaba';
  perform pg_temp.falla(format('select private.resolver_denuncia(%L, ''nada'', '''', ''Prueba'')', pg_temp.r('gasto')), 'decidir sin motivo');
  perform pg_temp.falla(format('select private.resolver_denuncia(%L, ''nada'', ''Motivo suficiente'', '''')', pg_temp.r('gasto')), 'decidir sin decir quién');
  perform pg_temp.falla(format('select private.resolver_denuncia(%L, ''ocultar'', ''Motivo suficiente'', ''Prueba'')', pg_temp.r('publica')), 'ocultar sin decir qué');
end $$;
create temp table antes on commit drop as
  select (select jsonb_agg(b order by b.member_id) from private.group_balances(pg_temp.g()) b) as saldos,
         (select row(e.amount_cents, e.group_amount_cents, e.status, e.version)::text from public.expenses e where e.id = pg_temp.e()) as gasto;
select private.resolver_denuncia(pg_temp.r('gasto'), 'ocultar', 'Insultos en el concepto y en la nota', 'Prueba', 'Hemos retirado los textos.');
set constraints all immediate; set constraints all deferred;
do $$
begin
  assert not exists (select 1 from public.expenses e where e::text like '%Insulto%'), 'el gasto sigue enseñándolo';
  assert not exists (select 1 from public.expense_messages x where x.body like '%Insulto%'), 'el historial sigue enseñándolo';
  assert not exists (select 1 from public.expense_approvals x where x.reason like '%Insulto%'), 'la decisión sigue enseñándolo';
  assert (select saldos from antes) is not distinct from (select jsonb_agg(b order by b.member_id) from private.group_balances(pg_temp.g()) b), 'se han movido los saldos';
  assert (select gasto from antes) = (select row(e.amount_cents, e.group_amount_cents, e.status, e.version)::text from public.expenses e where e.id = pg_temp.e()), 'ha cambiado el gasto';
  assert (private.ledger_check(pg_temp.g()) ->> 'intact')::boolean, 'la cadena se rompe';
  assert exists (select 1 from private.receipt_removals where path like '%/foto.jpg'), 'el recibo no se manda borrar';
end $$;
set local role authenticated;
do $$
begin
  perform pg_temp.soy(1);
  assert (select count(*) from public.expenses) = 1, 'el gasto desaparece y sus importes con él';
  assert not exists (select 1 from public.ledger_chain where snapshot::text like '%Insulto%'), 'se lee en el registro encadenado';
  assert not exists (select 1 from public.audit_log where data::text like '%Insulto%'), 'se lee en la auditoría';
  assert exists (select 1 from public.audit_log), 'tapa toda la auditoría';
  assert not exists (select 1 from storage.objects where name like '%/foto.jpg'), 'el recibo se abre';
  assert public.consultar_denuncia((select r from refs where n = 'gasto')) ->> 'answer' = 'Hemos retirado los textos.', 'no se ve la respuesta';
end $$;
reset role;
-- Si fue un error, vuelve.
select private.resolver_denuncia(pg_temp.r('gasto'), 'mostrar', 'Revisado: no era un insulto', 'Prueba');
set constraints all immediate; set constraints all deferred;
do $$
begin
  assert (select description = 'Insulto en el concepto' and note = 'Insulto en la nota' from public.expenses where id = pg_temp.e()), 'los textos no vuelven';
  assert (select reason from public.expense_approvals where expense_id = pg_temp.e() and member_id = pg_temp.m(1)) = 'Insulto en el motivo', 'el motivo no vuelve';
  assert (private.ledger_check(pg_temp.g()) ->> 'intact')::boolean, 'la cadena se rompe al volver';
  assert (select count(*) from private.report_decisions) = 2, 'no quedan escritas las dos decisiones';
  perform pg_temp.falla('update private.report_decisions set why = ''otra cosa''', 'cambiar una decisión');
end $$;

-- Quien no quiere salir: su nombre se quita y sus cuentas siguen.
do $$
declare s uuid := (select id from public.group_members where group_id = pg_temp.g() and user_id is null);
begin
  perform private.resolver_denuncia(pg_temp.r('publica'), 'ocultar', 'Se opone a que guardemos su nombre', 'Prueba', null, s);
  assert (select display_name from public.group_members where id = s) = 'Persona', 'su nombre sigue';
end $$;

-- También en un grupo sin mensajes, donde nadie puede escribir texto libre.
insert into public.group_safety (group_id, no_messages) values (pg_temp.g(), true) on conflict (group_id) do update set no_messages = true;
select private.resolver_denuncia(pg_temp.r('gasto'), 'ocultar', 'Revisado otra vez: sí lo era', 'Prueba');

-- ---------- Bloquear ----------
select private.resolver_denuncia(pg_temp.r('persona'), 'bloquear', 'Amenazas en varios gastos', 'Prueba');
do $$
declare ruta text;
begin
  perform pg_temp.soy(2);
  foreach ruta in array array['/rpc/guardar_gasto', '/rpc/decidir_gasto', '/rpc/crear_grupo', '/profiles', '/rpc/unirse_con_invitacion', '/rpc/pedir_informacion'] loop
    assert pg_temp.pide(ruta) = 'cuenta_bloqueada', 'bloqueada y puede: ' || ruta;
  end loop;
  foreach ruta in array array['/rpc/borrar_mi_cuenta', '/rpc/denunciar_sin_cuenta', '/rpc/consultar_denuncia', '/rpc/salir_del_grupo', '/rpc/generar_recurrentes'] loop
    assert pg_temp.pide(ruta) = 'pasa', 'bloqueada y sin salida: ' || ruta;
  end loop;
  perform pg_temp.soy(1);
  assert pg_temp.pide('/rpc/guardar_gasto') = 'pasa', 'frena a quien no debe';
end $$;
savepoint lectura;
do $$ begin perform pg_temp.soy(2); assert pg_temp.pide('/expenses', true) = 'pasa', 'bloqueada y no ve lo suyo'; end $$;
rollback to savepoint lectura;
set local role authenticated;
do $$
begin
  perform pg_temp.soy(2);
  perform pg_temp.falla(format('insert into storage.objects (bucket_id, name, owner) values (''avatars'', %L, auth.uid())', auth.uid() || '/a.jpg'), 'subir una foto con la cuenta bloqueada');
end $$;
reset role;
select private.resolver_denuncia(pg_temp.r('persona'), 'desbloquear', 'Recurso aceptado tras revisarlo', 'Prueba');
do $$ begin perform pg_temp.soy(2); assert pg_temp.pide('/rpc/guardar_gasto') = 'pasa', 'no se puede desbloquear'; end $$;

-- ---------- Vigilancia, plazos y borrado de cuenta ----------
select set_config('t.x', private.tareas_diarias()::text, true);
do $$
declare viejas int;
begin
  assert (public.salud() #>> '{denuncias,pendientes}') = '0', 'cuenta las contestadas';
  update private.reports set status = 'recibida', created_at = now() - interval '80 hours' where reference = pg_temp.r('gasto');
  assert not (public.salud() ->> 'bien')::boolean, 'una denuncia de hace tres días sin contestar y todo «bien»';
  update private.reports set created_at = now() - interval '2 years';
  update private.reports set decided_at = now() - interval '13 months' where reference <> pg_temp.r('gasto');
  perform private.tareas_diarias();
  select count(*) into viejas from private.reports;
  assert viejas = 1, format('quedan %s: se borran las contestadas de hace un año y se conserva la que nadie ha contestado', viejas);
  perform pg_temp.soy(1); perform public.borrar_mi_cuenta();
  assert (select reporter is null from private.reports), 'tras borrar la cuenta se sabe quién denunció';
end $$;
rollback;
