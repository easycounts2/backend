-- =====================================================================
-- Entrar con aprobación. Ana lleva un grupo de coparentalidad; Bruno (con cuenta) y una invitada
-- sin cuenta piden entrar; Xavi tiene el enlace pero no debe ver ni conseguir nada por su cuenta.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000009a0', 'ana-e@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000009b0', 'bruno-e@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0000-0000000009c0', 'xavi-e@example.com', '{"display_name":"Xavi"}'),
  ('00000000-0000-0000-0000-0000000009d0', 'marta-e@example.com', '{"display_name":"Marta"}'),
  ('00000000-0000-0000-0000-0000000009f0', null, '{}');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009a0';
select set_config('t.g', public.crear_grupo('Los peques', 'coparentalidad')::text, true);
select set_config('t.piso', public.crear_grupo('Piso', 'familia')::text, true);
select set_config('t.m', public.anadir_miembro_sin_cuenta(current_setting('t.g')::uuid, 'Bruno (sin cuenta)')::text, true);
select set_config('t.tok', token, true), set_config('t.needs', needs_approval::text, true) from public.crear_invitacion(current_setting('t.g')::uuid);
select set_config('t.tok3', token, true) from public.crear_invitacion(current_setting('t.g')::uuid, 'member', 7, 3);
select set_config('t.tokadm', token, true) from public.crear_invitacion(current_setting('t.g')::uuid, 'admin');
do $$ begin
  assert current_setting('t.needs') = 'true', 'Coparentalidad: aprobación por defecto';
  assert (select needs_approval from public.crear_invitacion(current_setting('t.piso')::uuid)) = false, 'El resto: entrada directa';
  assert (select needs_approval from public.crear_invitacion(current_setting('t.piso')::uuid, p_needs_approval => true)), 'Se puede pedir en cualquiera';
  assert (select needs_approval from public.crear_invitacion(current_setting('t.g')::uuid, p_needs_approval => false)) = false, 'Y quitar';
end $$;

-- ---------- Bruno: el enlace no basta ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009b0';
do $$ begin
  assert (select unclaimed from public.ver_invitacion(current_setting('t.tok'))) = '[]'::jsonb, 'No se enseñan nombres antes de aprobar';
  assert (select request_status from public.ver_invitacion(current_setting('t.tok'))) is null, 'Aún no ha pedido nada';
  begin
    perform public.unirse_con_invitacion(current_setting('t.tok'));
    raise exception 'Ha entrado sin aprobación';
  exception when invalid_parameter_value then null; end;
  begin
    insert into public.group_join_requests (group_id, invitation_id, user_id, display_name, role, status)
    values (current_setting('t.g')::uuid, gen_random_uuid(), auth.uid(), 'Bruno', 'member', 'accepted');
    raise exception 'Ha escrito la tabla a mano';
  exception when insufficient_privilege then null; end;
  assert public.pedir_entrada(current_setting('t.tok')) = 'pending', 'Pide entrar';
  assert public.pedir_entrada(current_setting('t.tok')) = 'pending', 'Pedirlo dos veces no duplica';
  assert public.pedir_entrada(current_setting('t.tok3')) = 'pending', 'Ni con otro enlace del mismo grupo';
  assert (select count(*) from public.group_join_requests) = 1, 'Una sola petición';
  assert (select count(*) from public.groups) = 0, 'Pendiente: no ve el grupo';
  assert (select count(*) from public.group_members) = 0, 'Ni a sus miembros';
  assert (select request_status from public.ver_invitacion(current_setting('t.tok'))) = 'pending', 'La invitación dice que espera';
  begin
    perform public.decidir_entrada((select id from public.group_join_requests), true);
    raise exception 'Se ha aprobado a sí mismo';
  exception when insufficient_privilege then null; end;
end $$;

-- ---------- Xavi no ve las peticiones de otros ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009c0';
do $$ begin
  assert (select count(*) from public.group_join_requests) = 0, 'Xavi no ve peticiones ajenas';
  assert public.pedir_entrada(current_setting('t.tok3')) = 'pending', 'Xavi pide';
end $$;

-- ---------- La invitada sin cuenta tiene que decir quién es ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009f0';
set local request.jwt.claims = '{"is_anonymous": true}';
do $$ begin
  begin
    perform public.unirse_como_invitado(current_setting('t.tok3'));
    raise exception 'Una invitada ha entrado sin aprobación';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.pedir_entrada(current_setting('t.tok3'));
    raise exception 'Ha pedido entrar sin nombre';
  exception when invalid_parameter_value then null; end;
  assert public.pedir_entrada(current_setting('t.tok3'), '  Abuela  ') = 'pending', 'Con nombre, sí';
end $$;
set local request.jwt.claims = '{"is_anonymous": false}';

-- ---------- Ana decide ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009a0';
do $$ declare b uuid; x uuid; begin
  assert (select count(*) from public.group_join_requests where status = 'pending') = 3, 'Ana ve las tres';
  assert exists (select 1 from public.group_join_requests where display_name = 'Abuela'), 'Con su nombre';
  select id into b from public.group_join_requests where display_name = 'Bruno';
  select id into x from public.group_join_requests where display_name = 'Xavi';
  perform public.decidir_entrada(b, true, current_setting('t.m')::uuid);
  perform public.decidir_entrada(x, false);
  assert (select user_id from public.group_members where id = current_setting('t.m')::uuid) = '00000000-0000-0000-0000-0000000009b0',
    'Bruno se queda con el miembro que ya existía';
  begin
    perform public.decidir_entrada(x, true);
    raise exception 'Se ha decidido dos veces';
  exception when invalid_parameter_value then null; end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009b0';
do $$ begin
  assert (select count(*) from public.groups) = 1, 'Bruno ya está dentro';
  assert (select already_member from public.ver_invitacion(current_setting('t.tok'))), 'Y la invitación lo sabe';
  assert (select count(*) from public.group_join_requests) = 1, 'Un miembro no ve las peticiones de los demás';
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009c0';
do $$ begin
  assert public.pedir_entrada(current_setting('t.tok3')) = 'rejected', 'Rechazado: no insiste con el mismo enlace';
  assert (select count(*) from public.groups) = 0, 'Xavi sigue fuera';
end $$;

-- ---------- El enlace de 3 usos: gastados por Xavi y la invitada; queda uno y se acaba ----------
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009d0';
do $$ begin
  assert public.pedir_entrada(current_setting('t.tokadm')) = 'pending', 'Marta pide entrar como admin';
end $$;
reset role;
do $$ begin
  assert (select uses from public.group_invitations where token_hash = private.hash_token(current_setting('t.tok3'))) = 2, 'Pedir gasta uso';
  update public.group_members set role = 'admin' where id = current_setting('t.m')::uuid;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000009b0';
do $$ begin
  begin
    perform public.decidir_entrada((select id from public.group_join_requests where display_name = 'Marta'), true);
    raise exception 'Un admin ha aceptado a otro admin';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
  begin
    perform public.pedir_entrada(current_setting('t.tok'), 'Nadie');
    raise exception 'Sin sesión se ha pedido entrar';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
\echo 'aprobar_entradas_test: OK'
