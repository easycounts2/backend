-- =====================================================================
-- Bandeja de salida: se apunta con el cambio y se deshace con él, no lleva datos, se entrega solo a quien sigue
-- en el grupo, reintenta con espera, aparta lo que no sale y nadie la toca desde la app.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-00cc-000000000001', 'ana@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-00cc-000000000002', 'bruno@example.com', '{"display_name":"Bruno"}');
create function pg_temp.soy(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00cc-' || lpad(i::text, 12, '0'), true) $$;
select pg_temp.soy(1);
select set_config('t.g', public.crear_grupo('Casa')::text, true);
insert into public.group_members (group_id, user_id, display_name) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-00cc-000000000002', 'Bruno');
create function pg_temp.m(n text) returns uuid language sql as $$ select id from public.group_members where display_name = n $$;
create function pg_temp.gasto() returns uuid language sql as $$
  select public.guardar_gasto(current_setting('t.g')::uuid, 'Psicóloga', 9000,
    jsonb_build_array(jsonb_build_object('member_id', pg_temp.m('Ana'), 'amount_cents', 9000)),
    jsonb_build_array(jsonb_build_object('member_id', pg_temp.m('Bruno'), 'amount_cents', 9000)), 'exact') $$;

do $$
declare e uuid; r record; n int;
begin
  -- Sin avisos activados no se apunta nada.
  perform pg_temp.gasto();
  assert (select count(*) from private.outbox) = 0, 'se acumula sin nadie a quien avisar';
  perform pg_temp.soy(2); perform public.guardar_token_push('ExponentPushToken[bruno]', 'ios');
  perform pg_temp.soy(1); perform public.guardar_token_push('ExponentPushToken[ana]', 'android');

  -- Si el cambio se deshace, el encargo también.
  begin
    perform pg_temp.gasto();
    assert (select count(*) from private.outbox) = 1, 'no se ha apuntado';
    raise exception using errcode = 'ZZ001';
  exception when sqlstate 'ZZ001' then null;
  end;
  assert (select count(*) from private.outbox) = 0, 'queda un aviso de algo que no pasó';

  e := pg_temp.gasto();
  assert (select payload::text !~ 'Psic|9000|Ana|Bruno|Casa' from private.outbox), 'el encargo lleva datos';
  select * into r from public.bandeja_tomar();
  assert r.kind = 'aviso' and r.payload ->> 'text' = 'decidir' and r.payload #>> '{to,0,token}' = 'ExponentPushToken[bruno]',
    format('a Bruno, y solo a Bruno: %s', r.payload);
  assert jsonb_array_length(r.payload -> 'to') = 1 and r.payload::text !~ 'Psic|9000|Casa', 'el aviso lleva datos';
  assert not exists (select 1 from public.bandeja_tomar()), 'dos trabajadores cogen lo mismo';

  -- Falla: espera y vuelve. Un trabajador con un intento viejo no cierra nada.
  assert public.bandeja_cerrar(r.id, r.intento, false, 'http_500'), 'cierra con fallo';
  assert not exists (select 1 from public.bandeja_tomar()), 'reintenta sin esperar';
  update private.outbox set available_at = now();
  select * into r from public.bandeja_tomar();
  assert r.intento = 2 and not public.bandeja_cerrar(r.id, 1, true), 'un trabajador lento cierra lo de otro';
  -- Se cae sin cerrar: se retoma al pasar el plazo.
  update private.outbox set lease_until = now() - interval '1 second';
  select * into r from public.bandeja_tomar();
  assert r.intento = 3, 'lo que se cae no se retoma';
  assert public.bandeja_cerrar(r.id, 3, true), 'no se cierra';
  assert (select payload = '{}' and done_at is not null from private.outbox), 'hecho, pero deja rastro';

  -- Aceptar avisa a quien lo apuntó; quien decide no se avisa a sí mismo.
  perform pg_temp.soy(2); perform public.decidir_gasto(e, true);
  select * into r from public.bandeja_tomar();
  assert r.payload ->> 'text' = 'accepted' and r.payload #>> '{to,0,token}' = 'ExponentPushToken[ana]', format('%s', r.payload);
  assert public.bandeja_cerrar(r.id, r.intento, false, 'x', array['ExponentPushToken[ana]']), 'token muerto';
  assert not exists (select 1 from public.push_tokens where token like '%ana%'), 'el token muerto se borra';
  delete from private.outbox;

  -- Entre apuntar y entregar, Bruno sale del grupo: no recibe nada.
  perform pg_temp.soy(1); perform pg_temp.gasto();
  perform pg_temp.soy(2); perform public.salir_del_grupo(current_setting('t.g')::uuid);
  assert not exists (select 1 from public.bandeja_tomar()), 'se avisa a quien ya no está';
  update public.group_members set left_at = null where display_name = 'Bruno';
  -- Y si lo silencia, tampoco.
  perform pg_temp.soy(1); perform pg_temp.gasto();
  perform pg_temp.soy(2); perform public.guardar_avisos(current_setting('t.g')::uuid, true, '{}');
  assert not exists (select 1 from public.bandeja_tomar()), 'se avisa a quien ha silenciado el grupo';

  -- Ocho intentos y se aparta: ni se pierde ni se repite para siempre.
  delete from private.outbox; perform private.encolar('borrar_archivo', 'x', '{"bucket":"receipts","path":"x"}');
  for n in 1..8 loop
    update private.outbox set available_at = now(), lease_until = null;
    select * into r from public.bandeja_tomar(); perform public.bandeja_cerrar(r.id, r.intento, false, 'http_500');
  end loop;
  update private.outbox set available_at = now();
  assert not exists (select 1 from public.bandeja_tomar()) and (select dead_at is not null from private.outbox), 'no se aparta';
end $$;

-- Un recibo nuevo se manda revisar; si no es lo que dice ser, se retira y queda dicho.
do $$
declare e uuid; ruta text;
begin
  delete from private.outbox;
  perform pg_temp.soy(1); e := pg_temp.gasto();
  ruta := current_setting('t.g') || '/' || e || '/foto.jpg';
  insert into storage.buckets (id, name) values ('receipts', 'receipts') on conflict do nothing;
  insert into storage.objects (bucket_id, name) values ('receipts', ruta);
  perform public.adjuntar_recibo(e, ruta);
  assert exists (select 1 from public.bandeja_tomar() where kind = 'revisar_recibo' and payload ->> 'path' = ruta), 'no se revisa';
  perform public.bandeja_retirar_recibo(ruta);
  assert (select receipt_path is null from public.expenses where id = e)
     and exists (select 1 from public.expense_messages where expense_id = e and kind = 'system'), 'no se retira';
end $$;

do $$
begin
  assert not has_function_privilege('authenticated', 'public.bandeja_tomar(integer)', 'execute')
     and not has_function_privilege('anon', 'public.bandeja_tomar(integer)', 'execute')
     and not has_function_privilege('authenticated', 'public.bandeja_cerrar(uuid,integer,boolean,text,text[])', 'execute')
     and not has_function_privilege('authenticated', 'public.bandeja_retirar_recibo(text)', 'execute')
     and not has_table_privilege('authenticated', 'private.outbox', 'select'), 'la app toca la bandeja';
end $$;
rollback;
