-- Fase 1 · Invitado que aprueba sin crear cuenta (prompt, 4.2 y 4.4).
--
-- Con el inicio de sesión anónimo de Supabase, quien abre un enlace de invitación puede entrar sin
-- email ni contraseña. Esta migración hace que una sesión anónima SOLO pueda:
--   · unirse con un enlace válido (public.unirse_como_invitado),
--   · aceptar o rechazar con motivo los gastos que le tocan (public.decidir_gasto_invitado),
--   · registrar sus consentimientos, ver lo de sus grupos y borrar su acceso (public.borrar_mi_cuenta_invitado).
-- Todo lo demás (crear grupos, apuntar gastos o pagos, invitar, subir recibos…) se rechaza en el
-- servidor. Si después crea su cuenta con email, la sesión deja de ser anónima y conserva sus grupos.
--
-- Se aplica ANTES de activar «Allow anonymous sign-ins» en Supabase.

create or replace function private.is_anonymous()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
$$;

-- Todas las funciones de escritura empiezan por require_uid(): a partir de ahora rechaza las
-- sesiones anónimas salvo dentro de las tres funciones de invitado de abajo.
create or replace function private.require_uid()
returns uuid language plpgsql stable set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Hace falta iniciar sesión' using errcode = '42501'; end if;
  if private.is_anonymous() and coalesce(current_setting('easycounts.guest_ok', true), '') <> 'on' then
    raise exception 'Crea tu cuenta para hacer esto' using errcode = '42501';
  end if;
  return uid;
end;
$$;

-- Un invitado nunca escribe en el grupo (esto también cierra la subida de recibos a Storage).
create or replace function private.can_write_group(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not private.is_anonymous() and exists (
    select 1 from public.group_members m join public.groups g on g.id = m.group_id
    where m.group_id = gid and m.user_id = (select auth.uid()) and m.left_at is null
      and m.role in ('owner', 'admin', 'member') and g.archived_at is null
  );
$$;

-- Unirse sin cuenta. p_member: el miembro sin cuenta que ya creó quien invita (recomendado).
-- p_name: cómo verán al invitado si no reclama ningún miembro.
create or replace function public.unirse_como_invitado(p_token text, p_member uuid default null, p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  v_name text;
  gid uuid;
begin
  if uid is null or not private.is_anonymous() then
    raise exception 'Esta forma de entrar es solo para invitados sin cuenta' using errcode = '42501';
  end if;
  if p_member is not null then
    select display_name into v_name from public.group_members where id = p_member and user_id is null and left_at is null;
  end if;
  v_name := left(coalesce(nullif(trim(v_name), ''), nullif(trim(p_name), ''), 'Invitado'), 60);
  update public.profiles set display_name = v_name where id = uid;

  perform set_config('easycounts.guest_ok', 'on', true);
  gid := public.unirse_con_invitacion(p_token, p_member);
  perform set_config('easycounts.guest_ok', 'off', true);
  return gid;
end;
$$;

create or replace function public.decidir_gasto_invitado(p_expense uuid, p_accept boolean, p_reason text default null)
returns public.expense_status language plpgsql security definer set search_path = '' as $$
declare
  r public.expense_status;
begin
  if not private.is_anonymous() then
    raise exception 'Usa la función normal de decidir' using errcode = '42501';
  end if;
  perform set_config('easycounts.guest_ok', 'on', true);
  r := public.decidir_gasto(p_expense, p_accept, p_reason);
  perform set_config('easycounts.guest_ok', 'off', true);
  return r;
end;
$$;

create or replace function public.borrar_mi_cuenta_invitado()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_anonymous() then
    raise exception 'Usa la función normal de borrar cuenta' using errcode = '42501';
  end if;
  perform set_config('easycounts.guest_ok', 'on', true);
  perform public.borrar_mi_cuenta();
  perform set_config('easycounts.guest_ok', 'off', true);
end;
$$;

revoke execute on function private.is_anonymous() from public, anon;
grant execute on function private.is_anonymous() to authenticated;
revoke execute on function public.unirse_como_invitado(text, uuid, text) from public, anon;
revoke execute on function public.decidir_gasto_invitado(uuid, boolean, text) from public, anon;
revoke execute on function public.borrar_mi_cuenta_invitado() from public, anon;
grant execute on function public.unirse_como_invitado(text, uuid, text) to authenticated;
grant execute on function public.decidir_gasto_invitado(uuid, boolean, text) to authenticated;
grant execute on function public.borrar_mi_cuenta_invitado() to authenticated;
