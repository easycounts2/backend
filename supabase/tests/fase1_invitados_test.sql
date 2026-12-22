-- =====================================================================
-- Pruebas del invitado sin cuenta (sesión anónima):
--   · Solo puede unirse con un enlace válido y decidir los gastos que le tocan.
--   · No puede crear grupos, apuntar gastos, invitar ni escribir en el grupo.
--   · Rechazar sigue exigiendo motivo; aceptar hace que el gasto cuente.
--   · El permiso de invitado no se queda activo después de la llamada.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a7', 'ana-i@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000f7', null, '{}');

-- Ana crea el grupo, añade a Bruno sin cuenta e invita.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a7';
set local request.jwt.claims = '{"is_anonymous": false}';
select set_config('t.g', public.crear_grupo('Coparentalidad', 'coparentalidad')::text, true);
select set_config('t.bruno', public.anadir_miembro_sin_cuenta(current_setting('t.g')::uuid, 'Bruno')::text, true);
select set_config('t.tok', token, true) from public.crear_invitacion(current_setting('t.g')::uuid, p_needs_approval => false);
reset role;
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);

-- El invitado (sesión anónima).
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f7';
set local request.jwt.claims = '{"is_anonymous": true}';
do $$
begin
  begin
    perform public.crear_grupo('Mío', 'otro');
    raise exception 'Un invitado no debería poder crear grupos';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.unirse_con_invitacion(current_setting('t.tok'), null);
    raise exception 'Un invitado debe usar unirse_como_invitado';
  exception when insufficient_privilege then null;
  end;
  if public.unirse_como_invitado(current_setting('t.tok'), current_setting('t.bruno')::uuid) <> current_setting('t.g')::uuid then
    raise exception 'El invitado debería entrar en el grupo';
  end if;
  if not exists (select 1 from public.group_members where id = current_setting('t.bruno')::uuid
                 and user_id = '00000000-0000-0000-0000-0000000000f7' and display_name = 'Bruno') then
    raise exception 'El invitado debería quedar como Bruno';
  end if;
  if current_setting('easycounts.guest_ok', true) = 'on' then
    raise exception 'El permiso de invitado no debe quedar activo';
  end if;
  begin
    perform public.crear_invitacion(current_setting('t.g')::uuid);
    raise exception 'Un invitado no debería poder invitar';
  exception when insufficient_privilege then null;
  end;
  if private.can_write_group(current_setting('t.g')::uuid) then
    raise exception 'Un invitado no debería poder escribir en el grupo';
  end if;
end $$;
reset role;

-- Ana apunta 90 € pagados por ella, a medias: queda pendiente de Bruno (el invitado).
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a7';
set local request.jwt.claims = '{"is_anonymous": false}';
select set_config('t.e', public.guardar_gasto(current_setting('t.g')::uuid, 'Dentista', 9000,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 9000)),
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 4500),
                    jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 4500)))::text, true);
do $$
begin
  begin
    perform public.unirse_como_invitado(current_setting('t.tok'), null, 'Otro');
    raise exception 'Una cuenta normal no debería usar la entrada de invitado';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f7';
set local request.jwt.claims = '{"is_anonymous": true}';
do $$
begin
  if (select status from public.expenses where id = current_setting('t.e')::uuid) <> 'pending' then
    raise exception 'El gasto debería esperar al invitado';
  end if;
  begin
    perform public.decidir_gasto(current_setting('t.e')::uuid, true);
    raise exception 'El invitado debe decidir con decidir_gasto_invitado';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.decidir_gasto_invitado(current_setting('t.e')::uuid, false, '  ');
    raise exception 'Rechazar sin motivo no debería ser posible';
  exception when others then
    if sqlerrm like 'Rechazar sin motivo%' then raise; end if;
  end;
  if public.decidir_gasto_invitado(current_setting('t.e')::uuid, true) <> 'accepted' then
    raise exception 'Al aceptar el invitado, el gasto debería contar';
  end if;
  begin
    perform public.guardar_gasto(current_setting('t.g')::uuid, 'Colegio', 1000,
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 1000)),
      jsonb_build_array(jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 1000)));
    raise exception 'Un invitado no debería poder apuntar gastos';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

rollback;
\echo 'fase1_invitados_test: OK'
