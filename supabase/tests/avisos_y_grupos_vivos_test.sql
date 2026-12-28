-- =====================================================================
-- Avisos con motivo y grupos vivos:
--   · Saldo pendiente: solo a quien paga, uno por persona y semana, nunca en coparentalidad ni con «sin mensajes».
--   · Resumen del mes: uno por persona aunque tenga varios grupos, y se puede silenciar por separado.
--   · Grupos vivos: hacen falta 3 gastos y 2 personas. Nadie llama a nada de esto desde la app.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-00dd-000000000001', 'ana@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-00dd-000000000002', 'bruno@example.com', '{"display_name":"Bruno"}');
create function pg_temp.soy(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00dd-' || lpad(i::text, 12, '0'), true) $$;
create function pg_temp.grupo(n text, k public.group_kind) returns uuid language plpgsql as $$
declare g uuid; begin
  perform pg_temp.soy(1);
  g := public.crear_grupo(n, k);
  insert into public.group_members (group_id, user_id, display_name) values (g, '00000000-0000-0000-00dd-000000000002', 'Bruno');
  return g;
end $$;
create function pg_temp.m(g uuid, n text) returns uuid language sql as $$
  select id from public.group_members where group_id = g and display_name = n $$;
-- Ana paga 10 € que son de Bruno, y Bruno lo acepta.
create function pg_temp.gasto(g uuid) returns uuid language plpgsql as $$
declare e uuid; begin
  perform pg_temp.soy(1);
  e := public.guardar_gasto(g, 'Psicóloga', 1000,
    jsonb_build_array(jsonb_build_object('member_id', pg_temp.m(g, 'Ana'), 'amount_cents', 1000)),
    jsonb_build_array(jsonb_build_object('member_id', pg_temp.m(g, 'Bruno'), 'amount_cents', 1000)), 'exact');
  perform pg_temp.soy(2); perform public.decidir_gasto(e, true);
  return e;
end $$;

do $$
declare piso uuid; viaje uuid; hijos uuid; callado uuid; n int; r jsonb;
begin
  piso := pg_temp.grupo('Piso', 'piso'); viaje := pg_temp.grupo('Viaje', 'viaje');
  hijos := pg_temp.grupo('Hijos', 'coparentalidad'); callado := pg_temp.grupo('Callado', 'piso');
  perform pg_temp.gasto(piso); perform pg_temp.gasto(viaje); perform pg_temp.gasto(hijos); perform pg_temp.gasto(callado);
  insert into public.group_safety (group_id, no_messages) values (callado, true)
    on conflict (group_id) do update set no_messages = true;
  perform pg_temp.soy(1); perform public.guardar_token_push('ExponentPushToken[ana]', 'android');
  delete from private.outbox;

  -- Sin avisos activados en su móvil, a Bruno no se le apunta nada.
  update public.expenses set created_at = now() - interval '4 days';
  assert private.recordar_saldos() = 0, 'se apunta sin nadie a quien avisar';
  perform pg_temp.soy(2); perform public.guardar_token_push('ExponentPushToken[bruno]', 'ios');
  perform set_config('request.jwt.claim.sub', '', true);

  -- Un gasto reciente: aún no toca.
  update public.expenses set created_at = now() - interval '1 day';
  assert private.recordar_saldos() = 0, 'recuerda antes de tres días';
  update public.expenses set created_at = now() - interval '4 days';
  assert private.recordar_saldos() = 1, 'Bruno debe en dos grupos: un solo aviso, y a Ana, que cobra, ninguno';
  assert (select payload ->> 'text' = 'saldo' and payload::text !~ 'Psic|1000|Bruno|Piso|Viaje' from private.outbox),
    'el aviso lleva datos o no es el suyo';
  assert (select (payload ->> 'member')::uuid in (pg_temp.m(piso, 'Bruno'), pg_temp.m(viaje, 'Bruno')) from private.outbox),
    'sale de coparentalidad o de un grupo sin mensajes';
  assert private.recordar_saldos() = 0, 'dos avisos en la misma semana';

  -- Solo quedan coparentalidad y el grupo sin mensajes: silencio.
  delete from private.outbox;
  update public.groups set archived_at = now() where id in (piso, viaje);
  assert private.recordar_saldos() = 0, 'presiona donde no debe';
  update public.groups set archived_at = null where id in (piso, viaje);

  -- Silenciado por tipo.
  perform pg_temp.soy(2);
  perform public.guardar_avisos(piso, false, array['reminder']::public.notice_kind[]);
  perform public.guardar_avisos(viaje, false, array['reminder']::public.notice_kind[]);
  perform set_config('request.jwt.claim.sub', '', true);
  assert private.recordar_saldos() = 0, 'no respeta lo silenciado';

  -- Resumen del mes: nada si no hubo gastos el mes pasado; si los hubo, uno por persona.
  update public.expenses set spent_at = (now() at time zone 'Europe/Madrid')::date;
  assert private.avisar_mes() = 0, 'anuncia un mes vacío';
  update public.expenses set spent_at = (date_trunc('month', now() at time zone 'Europe/Madrid') - interval '1 day')::date;
  assert private.avisar_mes() = 2, 'uno a Ana y otro a Bruno';
  assert private.avisar_mes() = 0, 'se repite';
  select count(*) into n from public.bandeja_tomar();
  assert n = 2, 'silenciar los recordatorios no silencia el resumen';

  -- Grupos vivos.
  update public.expenses set created_at = now() - interval '2 days';
  r := private.grupos_vivos();
  assert (r ->> 'vivos')::int = 0, 'un gasto no hace un grupo vivo';
  perform pg_temp.gasto(piso); perform pg_temp.gasto(piso);
  r := private.grupos_vivos(now() + interval '1 second');
  assert (r ->> 'vivos')::int = 1 and (r ->> 'personas_en_vivos')::int = 2, r::text;
  -- Tres gastos de una sola persona, sin que nadie más haga nada, no cuentan.
  update public.expense_approvals set decided_at = now() - interval '40 days' where group_id = piso;
  r := private.grupos_vivos(now() + interval '1 second');
  assert (r ->> 'vivos')::int = 0, 'una persona sola no es un grupo vivo';
  update public.groups set created_at = now() - interval '10 days' where id = piso;
  update public.group_members set joined_at = now() - interval '9 days' where group_id = piso;
  update public.expenses set created_at = now() - interval '8 days' where group_id = piso;
  r := private.grupos_vivos();
  assert (r ->> 'nuevos')::int = 1 and (r ->> 'nuevos_activados')::int = 1, r::text;
end $$;

do $$
declare f text;
begin
  foreach f in array array['recordar_saldos()', 'avisar_mes()', 'grupos_vivos(timestamptz)', 'grupo_vivo(uuid,timestamptz,timestamptz)'] loop
    assert not has_function_privilege('authenticated', 'private.' || f, 'execute')
       and not has_function_privilege('anon', 'private.' || f, 'execute'), f || ' se puede llamar desde la app';
  end loop;
end $$;
rollback;
