-- =====================================================================
-- Pruebas de la fase 2 del prompt: informe legal con huella y acceso temporal para mediador.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000007a0', 'ana7@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000007b0', 'bruno7@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0000-0000000007c0', 'olga7@example.com', '{"display_name":"Olga"}');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007a0';
select set_config('t.g', public.crear_grupo('Lucas y Marta', 'coparentalidad')::text, true);

reset role;
insert into public.group_members (group_id, user_id, display_name, role) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000007b0', 'Bruno', 'member'),
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000007c0', 'Olga', 'observer');
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);
select set_config('t.bruno', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno')::text, true);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007a0';
select set_config('t.e1', public.guardar_gasto(current_setting('t.g')::uuid, 'Dentista', 9000,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 9000)),
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 4500),
                    jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 4500)),
  'equal', 'salud', current_date, null, false, null, null)::text, true);
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007b0';
select public.decidir_gasto(current_setting('t.e1')::uuid, false, 'No lo hablamos antes');

-- ---------- Informe legal ----------
do $$ begin
  begin
    perform public.generar_informe(current_setting('t.g')::uuid, current_date, current_date - 1);
    raise exception 'Periodo al revés aceptado';
  exception when invalid_parameter_value then null;
  end;
end $$;
select set_config('t.r', public.generar_informe(current_setting('t.g')::uuid, current_date - 30, current_date)::text, true);
do $$ declare r public.legal_reports; d jsonb; begin
  select * into r from public.legal_reports where id = current_setting('t.r')::uuid;
  if jsonb_array_length(r.content->'expenses') <> 1 then raise exception 'Faltan gastos en el informe'; end if;
  d := r.content->'expenses'->0->'decisions';
  if not exists (select 1 from jsonb_array_elements(d) x where x->>'name' = 'Bruno' and x->>'decision' = 'rejected'
                 and x->>'reason' = 'No lo hablamos antes') then
    raise exception 'El informe no recoge el rechazo con motivo: %', d; end if;
  if jsonb_array_length(r.content->'members') <> 3 then raise exception 'Faltan personas'; end if;
  if not public.verificar_informe(r.id) then raise exception 'Informe intacto no verifica'; end if;
  begin
    update public.legal_reports set content = '{}'::jsonb where id = r.id;
    if found then raise exception 'La app ha podido cambiar un informe'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;
-- Los gastos borrados también salen (con su motivo).
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007a0';
select public.borrar_gasto(current_setting('t.e1')::uuid, 'Lo apunté mal');
do $$ declare c jsonb; rid uuid; begin
  rid := public.generar_informe(current_setting('t.g')::uuid, current_date - 30, current_date);
  c := (select content from public.legal_reports where id = rid);
  if c->'expenses'->0->>'deleted_reason' is distinct from 'Lo apunté mal' then
    raise exception 'El informe oculta el gasto borrado: %', c->'expenses'; end if;
end $$;
reset role;
update public.legal_reports set content = jsonb_set(content, '{group,name}', '"Otro"') where id = current_setting('t.r')::uuid;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007b0';
do $$ begin
  if public.verificar_informe(current_setting('t.r')::uuid) then raise exception 'No detecta un informe manipulado'; end if;
end $$;

-- ---------- Acceso para mediador ----------
-- La observadora no propone.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007c0';
do $$ begin
  begin
    perform public.proponer_mediador(current_setting('t.g')::uuid, 'Mediadora Laura', 7);
    raise exception 'Una observadora ha propuesto un acceso';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007a0';
select set_config('t.tok', token, true), set_config('t.m', grant_id::text, true)
  from public.proponer_mediador(current_setting('t.g')::uuid, 'Mediadora Laura', 7);
do $$ begin
  begin
    perform public.proponer_mediador(current_setting('t.g')::uuid, 'Otro', 7);
    raise exception 'Dos accesos a la vez';
  exception when unique_violation then null;
  end;
  if length(current_setting('t.tok')) < 30 then raise exception 'Token corto'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.mediator_grants where token_hash = current_setting('t.tok')) then
    raise exception 'Se guarda el token en claro'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007a0';
-- La app no puede leer el hash del token.
do $$ begin
  begin
    perform token_hash from public.mediator_grants;
    raise exception 'token_hash legible';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Sin la aprobación de Bruno, el enlace no funciona.
reset role;
set local role anon;
do $$ begin
  begin
    perform public.ver_como_mediador(current_setting('t.tok'));
    raise exception 'El enlace funciona sin la aprobación de todos';
  exception when no_data_found then null;
  end;
end $$;

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007c0';
do $$ begin
  begin
    perform public.aprobar_mediador(current_setting('t.m')::uuid);
    raise exception 'Una observadora ha aprobado';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007b0';
do $$ begin
  if public.aprobar_mediador(current_setting('t.m')::uuid) <> 0 then raise exception 'Debería quedar activo'; end if;
  if (select expires_at from public.mediator_grants where id = current_setting('t.m')::uuid)
     not between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour' then
    raise exception 'Caducidad mal'; end if;
end $$;

reset role;
set local role anon;
do $$ declare v jsonb; begin
  v := public.ver_como_mediador(current_setting('t.tok'));
  if v->'access'->>'label' <> 'Mediadora Laura' or v->'group'->>'name' <> 'Lucas y Marta' then
    raise exception 'El mediador no ve el grupo: %', v; end if;
  begin
    perform public.ver_como_mediador('token-falso');
    raise exception 'Token falso aceptado';
  exception when no_data_found then null;
  end;
  begin
    perform public.generar_informe(current_setting('t.g')::uuid, current_date - 1, current_date);
    raise exception 'anon genera informes';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$ begin
  if (select count(*) from public.mediator_access_log where grant_id = current_setting('t.m')::uuid) <> 1 then
    raise exception 'No se registra la consulta'; end if;
end $$;

-- Cualquiera puede revocar; después el enlace deja de funcionar.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000007c0';
select public.revocar_mediador(current_setting('t.m')::uuid);
reset role;
set local role anon;
do $$ begin
  begin
    perform public.ver_como_mediador(current_setting('t.tok'));
    raise exception 'El enlace revocado sigue funcionando';
  exception when no_data_found then null;
  end;
end $$;

-- Ajenos no ven nada.
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009f8';
do $$ begin
  if exists (select 1 from public.legal_reports) or exists (select 1 from public.mediator_grants) then
    raise exception 'Un ajeno ve informes o accesos'; end if;
  if public.verificar_informe(current_setting('t.r')::uuid) is not null then raise exception 'Un ajeno verifica'; end if;
end $$;

\echo 'fase2_mediador OK'
rollback;
