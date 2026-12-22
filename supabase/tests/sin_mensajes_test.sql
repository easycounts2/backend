-- Modo «sin mensajes»: lo hace cumplir el servidor y solo lo quita quien lo activó.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000006a0', 'ana6@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000006b0', 'bruno6@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0000-0000000006c0', 'olga6@example.com', '{"display_name":"Olga"}');
set local role authenticated;
-- Bruno administra el grupo; quien pide protegerse es Ana, que no administra.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006b0';
select set_config('t.g', public.crear_grupo('Los peques', 'coparentalidad')::text, true);
reset role;
insert into public.group_members (group_id, user_id, display_name, role) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000006a0', 'Ana', 'member'),
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000006c0', 'Olga', 'observer');
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);
select set_config('t.bruno', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno')::text, true);
create function pg_temp.gasto(p_note text) returns uuid language sql as $$
  select public.guardar_gasto(current_setting('t.g')::uuid, 'Dentista', 9000,
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 9000)),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 4500),
                      jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 4500)),
    'equal', 'salud', current_date, p_note, false, null, null);
$$;
-- falla(sql): la orden tiene que rechazarse por el modo sin mensajes.
create function pg_temp.falla(q text) returns void language plpgsql as $$ begin
  begin execute q; exception when invalid_parameter_value then
    if sqlerrm not like '%sin mensajes%' then raise; end if; return; end;
  raise exception 'se ha colado texto libre: %', q; end $$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006b0';
select set_config('t.e', pg_temp.gasto('Una nota de antes')::text, true);
-- La observadora no lo toca; Ana sí.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006c0';
do $$ begin perform public.cambiar_sin_mensajes(current_setting('t.g')::uuid, true); raise exception 'observadora';
exception when insufficient_privilege then null; end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006a0';
select public.cambiar_sin_mensajes(current_setting('t.g')::uuid, true);

select pg_temp.falla(format('select public.decidir_gasto(%L, false, %L)', current_setting('t.e'), 'Eres un desastre'));
select pg_temp.falla(format('select public.pedir_informacion(%L, %L)', current_setting('t.e'), '¿Dónde estabas el martes?'));
select public.pedir_informacion(current_setting('t.e')::uuid, '¿Puedes añadir el recibo?');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006b0';
do $$ begin
  begin perform public.cambiar_sin_mensajes(current_setting('t.g')::uuid, false); raise exception 'Bruno lo ha quitado';
  exception when insufficient_privilege then null; end;
  begin update public.group_safety set no_messages = false; if found then raise exception 'escritura directa'; end if;
  exception when insufficient_privilege then null; end;
  -- Ni la tabla ni la auditoría dicen quién fue.
  assert not exists (select 1 from public.audit_log where entity like 'group_safety%'), 'la auditoría lo cuenta';
  begin perform 1 from private.group_safety_owner; raise exception 'se ve quién lo activó';
  exception when insufficient_privilege then null; end;
end $$;
select public.cambiar_sin_mensajes(current_setting('t.g')::uuid, true); -- repetir no se lo apropia
select pg_temp.falla(format('select public.responder_informacion(%L, %L)', current_setting('t.e'), 'Llámame y lo hablamos'));
select public.responder_informacion(current_setting('t.e')::uuid, 'Recibo añadido');
select pg_temp.falla('select pg_temp.gasto(''Nota nueva'')');
select pg_temp.gasto(null);
select pg_temp.falla(format('select public.borrar_gasto(%L, %L)', current_setting('t.e'), 'Por tu culpa'));

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000006a0';
select public.decidir_gasto(current_setting('t.e')::uuid, true, null);
select pg_temp.falla(format('select public.disputar_gasto(%L, %L)', current_setting('t.e'), 'Mientes'));
select pg_temp.falla(format('select public.registrar_liquidacion(%L, %L, %L, 100, %L, current_date, %L)', current_setting('t.g'),
  current_setting('t.ana'), current_setting('t.bruno'), 'bizum', 'para que calles'));
select public.disputar_gasto(current_setting('t.e')::uuid, 'El importe no es correcto');
select public.retirar_disputa(current_setting('t.e')::uuid);
-- Quitarlo: quien lo activó. Después el texto vuelve a ser libre.
select public.cambiar_sin_mensajes(current_setting('t.g')::uuid, false);
select public.disputar_gasto(current_setting('t.e')::uuid, 'Vamos a revisarlo juntos');
\echo 'sin_mensajes OK'
rollback;
