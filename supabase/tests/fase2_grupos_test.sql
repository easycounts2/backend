-- =====================================================================
-- Pruebas de la fase 2: grupos, invitaciones, miembros y roles.
-- Historia: Ana crea "Piso Malasaña", invita a Bruno por enlace, añade a Carla sin cuenta
-- y Carla se une después reclamando su miembro. Una abogada entra como observadora.
-- Un extraño (Xavi) intenta colarse de todas las formas posibles.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000002a0', 'ana@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000002b0', 'bruno@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0000-0000000002c0', 'carla@example.com', '{"display_name":"Carla"}'),
  ('00000000-0000-0000-0000-0000000002d0', 'abogada@example.com', '{"display_name":"Abogada"}'),
  ('00000000-0000-0000-0000-0000000002e0', 'xavi@example.com', '{"display_name":"Xavi"}');

-- ---------- Sin sesión no se crea nada ----------
set local role anon;
do $$ begin
  begin
    perform public.crear_grupo('Intruso');
    raise exception 'Un anónimo ha podido crear un grupo';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------- Ana crea el grupo ----------
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002a0';
select set_config('t.gid', (public.crear_grupo('  Piso Malasaña  ', 'piso', 'eur'))::text, true);

do $$ begin
  assert (select name from public.groups) = 'Piso Malasaña', 'El nombre se guarda sin espacios sobrantes';
  assert (select currency from public.groups) = 'EUR', 'La divisa se guarda en mayúsculas';
  assert (select requires_approval from public.groups) = false, 'Un piso no requiere aprobación por defecto';
  assert (select count(*) from public.group_members where role = 'owner' and display_name = 'Ana') = 1,
    'Ana entra como owner con el nombre de su perfil';
end $$;

-- Coparentalidad: aprobación previa activada por defecto
select set_config('t.gid_copa', (public.crear_grupo('Lucas', 'coparentalidad'))::text, true);
do $$ begin
  assert (select requires_approval from public.groups where kind = 'coparentalidad'), 'Coparentalidad requiere aprobación';
end $$;

-- Ya no se puede insertar grupos ni miembros a mano
do $$ begin
  begin
    insert into public.groups (name, created_by) values ('A mano', '00000000-0000-0000-0000-0000000002a0');
    raise exception 'Se ha podido insertar un grupo a mano';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.group_members (group_id, user_id, display_name)
    select id, '00000000-0000-0000-0000-0000000002e0', 'Xavi' from public.groups limit 1;
    raise exception 'Una admin ha podido meter a una cuenta ajena sin su permiso';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.group_members set role = 'observer';
    raise exception 'Se ha podido cambiar un rol a mano';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Ana añade a Carla, que aún no tiene la app
select set_config('t.carla_member', (public.anadir_miembro_sin_cuenta(current_setting('t.gid')::uuid, 'Carla'))::text, true);

-- Invitaciones
select set_config('t.tok_member', token, true) from public.crear_invitacion(current_setting('t.gid')::uuid) ;
select set_config('t.tok_obs', token, true) from public.crear_invitacion(current_setting('t.gid')::uuid, 'observer', 3) ;
select set_config('t.tok_one', token, true) from public.crear_invitacion(current_setting('t.gid')::uuid, 'member', 7, 1) ;

do $$ begin
  assert length(current_setting('t.tok_member')) = 32, 'El token tiene 32 caracteres';
  assert current_setting('t.tok_member') ~ '^[A-Za-z0-9_-]+$', 'El token es apto para una URL';
  assert not exists (select 1 from public.group_invitations where token_hash = current_setting('t.tok_member')),
    'El token no se guarda en claro';
  assert (select count(*) from public.group_invitations) = 3, 'Ana ve sus invitaciones';
  begin
    perform public.crear_invitacion(current_setting('t.gid')::uuid, 'owner');
    raise exception 'Se ha podido invitar como owner';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------- Sin sesión se puede ver la invitación, pero no unirse ----------
reset request.jwt.claim.sub;
set local role anon;
do $$ begin
  assert (select group_name from public.ver_invitacion(current_setting('t.tok_member'))) = 'Piso Malasaña', 'Se ve el grupo del enlace';
  assert (select invited_by from public.ver_invitacion(current_setting('t.tok_member'))) = 'Ana', 'Se ve quién invita';
  assert (select status from public.ver_invitacion(current_setting('t.tok_member'))) = 'valida', 'El enlace es válido';
  assert (select unclaimed from public.ver_invitacion(current_setting('t.tok_member'))) = '[]'::jsonb,
    'Sin sesión no se enseñan los nombres de los miembros sin cuenta';
  assert not exists (select 1 from public.ver_invitacion('token-que-no-existe-0000000000')), 'Token falso: nada';
  assert not exists (select 1 from public.ver_invitacion('corto')), 'Token corto: nada';
  begin
    perform public.unirse_con_invitacion(current_setting('t.tok_member'));
    raise exception 'Un anónimo ha podido unirse';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------- Un extraño no ve nada sin enlace ----------
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002e0';
do $$ begin
  assert (select count(*) from public.groups) = 0, 'Xavi no ve grupos';
  assert (select count(*) from public.group_invitations) = 0, 'Xavi no ve invitaciones';
  begin
    perform public.crear_invitacion(current_setting('t.gid')::uuid);
    raise exception 'Xavi ha podido crear una invitación';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.anadir_miembro_sin_cuenta(current_setting('t.gid')::uuid, 'Fantasma');
    raise exception 'Xavi ha podido añadir miembros';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------- Bruno se une con el enlace ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002b0';
do $$ begin
  assert (select already_member from public.ver_invitacion(current_setting('t.tok_member'))) = false, 'Bruno aún no es miembro';
  assert (select unclaimed from public.ver_invitacion(current_setting('t.tok_member'))) @> '[{"display_name":"Carla"}]'::jsonb,
    'Con sesión se ofrece reclamar a Carla';
  assert public.unirse_con_invitacion(current_setting('t.tok_member')) = current_setting('t.gid')::uuid, 'Devuelve el grupo';
  assert public.unirse_con_invitacion(current_setting('t.tok_member')) = current_setting('t.gid')::uuid, 'Unirse dos veces no falla';
  assert (select count(*) from public.group_members where group_id = current_setting('t.gid')::uuid and display_name = 'Bruno') = 1,
    'Bruno entra una sola vez';
  assert (select role from public.group_members where user_id = '00000000-0000-0000-0000-0000000002b0') = 'member',
    'Bruno es miembro';
  assert (select count(*) from public.groups) = 1, 'Bruno ve el grupo';
  assert (select count(*) from public.group_invitations) = 0, 'Un miembro normal no ve las invitaciones';
  begin
    perform public.crear_invitacion(current_setting('t.gid')::uuid);
    raise exception 'Un miembro normal ha podido invitar';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Un miembro puede añadir a alguien sin cuenta (p. ej. un invitado del viaje)
select set_config('t.primo', (public.anadir_miembro_sin_cuenta(current_setting('t.gid')::uuid, 'Primo de Bruno'))::text, true);

-- ---------- Carla se une reclamando su miembro ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002c0';
select set_config('t.joined', (public.unirse_con_invitacion(current_setting('t.tok_one'), current_setting('t.carla_member')::uuid))::text, true);
do $$ begin
  assert (select user_id from public.group_members where id = current_setting('t.carla_member')::uuid)
    = '00000000-0000-0000-0000-0000000002c0', 'Carla se queda con su miembro (y sus gastos)';
  assert (select count(*) from public.group_members where display_name = 'Carla') = 1, 'No se duplica Carla';
end $$;

-- El enlace de un solo uso ya está agotado
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002e0';
do $$ begin
  assert (select status from public.ver_invitacion(current_setting('t.tok_one'))) = 'agotada', 'El enlace de un uso se agota';
  begin
    perform public.unirse_con_invitacion(current_setting('t.tok_one'));
    raise exception 'Se ha podido usar un enlace agotado';
  exception when invalid_parameter_value then null;
  end;
  -- No se puede reclamar un miembro que ya tiene cuenta
  begin
    perform public.unirse_con_invitacion(current_setting('t.tok_member'), current_setting('t.carla_member')::uuid);
    raise exception 'Se ha podido reclamar el miembro de otra persona';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- ---------- La abogada entra como observadora: lee, no escribe ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002d0';
do $$ begin
  assert (select unclaimed from public.ver_invitacion(current_setting('t.tok_obs'))) = '[]'::jsonb,
    'Un enlace de observador no ofrece reclamar miembros';
  perform public.unirse_con_invitacion(current_setting('t.tok_obs'));
  assert (select role from public.group_members where user_id = '00000000-0000-0000-0000-0000000002d0') = 'observer',
    'Entra como observadora';
  begin
    perform public.anadir_miembro_sin_cuenta(current_setting('t.gid')::uuid, 'Nadie');
    raise exception 'La observadora ha podido añadir miembros';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---------- Roles ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002a0';
select set_config('t.bruno_member', id::text, true) from public.group_members where user_id = '00000000-0000-0000-0000-0000000002b0';
select set_config('t.ana_member', id::text, true) from public.group_members where user_id = '00000000-0000-0000-0000-0000000002a0' and group_id = current_setting('t.gid')::uuid;
select set_config('t.abogada_member', id::text, true) from public.group_members where user_id = '00000000-0000-0000-0000-0000000002d0';

select public.cambiar_rol(current_setting('t.bruno_member')::uuid, 'admin');
do $$ begin
  begin
    perform public.cambiar_rol(current_setting('t.primo')::uuid, 'admin');
    raise exception 'Un miembro sin cuenta ha pasado a admin';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.cambiar_rol(current_setting('t.ana_member')::uuid, 'member');
    raise exception 'Ana ha podido cambiar su propio rol';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Bruno (admin) puede gestionar miembros normales, pero no a Ana ni crear admins
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002b0';
do $$ begin
  assert (select count(*) from public.group_invitations) = 3, 'Un admin ve las invitaciones';
  begin
    perform public.cambiar_rol(current_setting('t.ana_member')::uuid, 'member');
    raise exception 'Un admin ha degradado a la propietaria';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.quitar_miembro(current_setting('t.ana_member')::uuid);
    raise exception 'Un admin ha echado a la propietaria';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.cambiar_rol(current_setting('t.carla_member')::uuid, 'admin');
    raise exception 'Un admin ha nombrado a otro admin';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.crear_invitacion(current_setting('t.gid')::uuid, 'admin');
    raise exception 'Un admin ha invitado como admin';
  exception when insufficient_privilege then null;
  end;
  perform public.cambiar_rol(current_setting('t.carla_member')::uuid, 'observer');
  perform public.cambiar_rol(current_setting('t.carla_member')::uuid, 'member');
  perform public.renombrar_miembro(current_setting('t.primo')::uuid, 'Primo Juan');
  begin
    perform public.renombrar_miembro(current_setting('t.carla_member')::uuid, 'Otra');
    raise exception 'Se ha renombrado a alguien con cuenta';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Ana revoca el enlace de observador
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002a0';
select set_config('t.inv_obs', id::text, true) from public.group_invitations where role = 'observer';
select public.revocar_invitacion(current_setting('t.inv_obs')::uuid);
do $$ begin
  assert (select status from public.ver_invitacion(current_setting('t.tok_obs'))) = 'revocada', 'El enlace queda revocado';
end $$;

-- Ana echa a la abogada; la abogada deja de ver el grupo
select public.quitar_miembro(current_setting('t.abogada_member')::uuid);
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002d0';
do $$ begin
  assert (select count(*) from public.groups) = 0, 'Tras salir no se ve el grupo';
  begin
    perform public.unirse_con_invitacion(current_setting('t.tok_obs'));
    raise exception 'Se ha vuelto a entrar con un enlace revocado';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- ---------- Divisa e integridad ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002a0';
update public.groups set currency = 'USD' where id = current_setting('t.gid')::uuid;
update public.groups set currency = 'EUR' where id = current_setting('t.gid')::uuid;
-- Desde la fase 3 los gastos solo se escriben con funciones: se preparan como superusuario.
reset role;
insert into public.expenses (id, group_id, description, amount_cents, currency, group_amount_cents, created_by)
values ('20000000-0000-0000-0000-0000000002a0', current_setting('t.gid')::uuid, 'Luz', 6000, 'EUR', 6000, '00000000-0000-0000-0000-0000000002a0');
do $$ begin
  begin
    update public.groups set currency = 'USD' where id = current_setting('t.gid')::uuid;
    raise exception 'Se ha cambiado la divisa de un grupo con gastos';
  exception when invalid_parameter_value then null;
  end;
  -- Un pagador de otro grupo no cuela
  begin
    insert into public.expense_payers (expense_id, member_id)
    select '20000000-0000-0000-0000-0000000002a0', m.id from public.group_members m
    where m.group_id = current_setting('t.gid_copa')::uuid limit 1;
    raise exception 'Se ha apuntado un pagador de otro grupo';
  exception when check_violation then null;
  end;
end $$;
insert into public.expense_payers (expense_id, member_id, amount_cents)
values ('20000000-0000-0000-0000-0000000002a0', current_setting('t.ana_member')::uuid, 6000);
set local role authenticated;

-- ---------- Salir y archivar ----------
do $$ begin
  begin
    perform public.salir_del_grupo(current_setting('t.gid')::uuid);
    raise exception 'La propietaria se ha ido sin traspasar el grupo';
  exception when invalid_parameter_value then null;
  end;
end $$;
select public.cambiar_rol(current_setting('t.bruno_member')::uuid, 'owner');
do $$ begin
  assert (select role from public.group_members where id = current_setting('t.ana_member')::uuid) = 'admin', 'Ana pasa a admin al traspasar';
  assert (select role from public.group_members where id = current_setting('t.bruno_member')::uuid) = 'owner', 'Bruno es el nuevo owner';
end $$;
select public.salir_del_grupo(current_setting('t.gid')::uuid);
do $$ begin
  assert (select count(*) from public.groups where id = current_setting('t.gid')::uuid) = 0, 'Ana ya no ve el grupo';
end $$;

-- Bruno archiva: nadie escribe y los enlaces quedan revocados
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000002b0';
select public.archivar_grupo(current_setting('t.gid')::uuid);
do $$ begin
  assert (select count(*) from public.group_invitations where revoked_at is null) = 0, 'Archivar revoca los enlaces';
  begin
    insert into public.expenses (group_id, description, amount_cents, currency, group_amount_cents, created_by)
    values (current_setting('t.gid')::uuid, 'Tras archivar', 100, 'EUR', 100, '00000000-0000-0000-0000-0000000002b0');
    raise exception 'Se ha escrito en un grupo archivado';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.crear_invitacion(current_setting('t.gid')::uuid);
    raise exception 'Se ha invitado a un grupo archivado';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- La auditoría recoge altas, cambios de rol y bajas
reset role;
do $$ begin
  assert (select count(*) from public.audit_log where group_id = current_setting('t.gid')::uuid and entity = 'group_members') >= 8,
    'La auditoría registra los cambios de miembros';
  assert (select count(*) from public.audit_log where group_id = current_setting('t.gid')::uuid and entity = 'groups') >= 1,
    'La auditoría registra los cambios del grupo';
end $$;

\echo 'Fase 2: todas las pruebas pasan'
rollback;
