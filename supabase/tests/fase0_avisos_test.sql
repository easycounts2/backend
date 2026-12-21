-- =====================================================================
-- Pruebas de avisos por grupo y tipo:
--   · Por defecto se quieren todos los avisos.
--   · Silenciar un tipo o el grupo entero se respeta; reactivar vuelve atrás.
--   · Las preferencias son privadas y solo se cambian las propias.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a3', 'ana-n@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'bruno-n@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'xavi-n@example.com', '{"display_name":"Xavi"}');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
select set_config('t.g', public.crear_grupo('Viaje', 'viaje')::text, true);
reset role;
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000000b3', 'Bruno', 'member');
select set_config('t.ana', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Ana')::text, true);
select set_config('t.bruno', (select id from public.group_members where group_id = current_setting('t.g')::uuid and display_name = 'Bruno')::text, true);

do $$
begin
  if not private.quiere_aviso(current_setting('t.ana')::uuid, 'expense_to_decide') then
    raise exception 'Por defecto se deberían querer los avisos';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
select public.guardar_avisos(current_setting('t.g')::uuid, false, array['recurring', 'reminder', 'reminder']::public.notice_kind[]);

reset role;
do $$
begin
  if private.quiere_aviso(current_setting('t.ana')::uuid, 'recurring') then raise exception 'Recurrentes silenciados y sigue avisando'; end if;
  if not private.quiere_aviso(current_setting('t.ana')::uuid, 'settlement') then raise exception 'Pagos no silenciados y no avisa'; end if;
  if not private.quiere_aviso(current_setting('t.bruno')::uuid, 'recurring') then raise exception 'Lo de Ana ha afectado a Bruno'; end if;
  if (select cardinality(muted_kinds) from public.notification_prefs where member_id = current_setting('t.ana')::uuid) <> 2 then
    raise exception 'Tipos repetidos guardados dos veces';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
select public.guardar_avisos(current_setting('t.g')::uuid, true, '{}');
reset role;
do $$
begin
  if private.quiere_aviso(current_setting('t.ana')::uuid, 'expense_to_decide') then raise exception 'Grupo silenciado y sigue avisando'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a3';
select public.guardar_avisos(current_setting('t.g')::uuid, false, '{}');
reset role;
do $$
begin
  if not private.quiere_aviso(current_setting('t.ana')::uuid, 'expense_to_decide') then raise exception 'Reactivar no ha funcionado'; end if;
end $$;

-- Privacidad: Bruno no ve las preferencias de Ana; Xavi (de fuera) no puede guardar
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b3';
do $$
begin
  if exists (select 1 from public.notification_prefs) then raise exception 'Bruno ve las preferencias de Ana'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e3';
do $$
begin
  begin
    perform public.guardar_avisos(current_setting('t.g')::uuid, true, '{}');
    raise exception 'Xavi ha guardado avisos en un grupo ajeno';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$
begin
  if has_function_privilege('authenticated', 'private.quiere_aviso(uuid, public.notice_kind)', 'execute') then
    raise exception 'La app puede llamar a quiere_aviso directamente';
  end if;
end $$;

rollback;
\echo 'fase0_avisos: OK'
