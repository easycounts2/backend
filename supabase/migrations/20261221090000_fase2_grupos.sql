-- =====================================================================
-- EasyCounts · Fase 2: grupos, invitaciones por enlace/QR, miembros y roles
--
-- Arregla además dos fallos de la auditoría del 21/12:
--   1. Crear un grupo con insert ... returning fallaba por RLS (el owner se añade
--      después, en un trigger AFTER). Ahora se crea con la función crear_grupo().
--   2. Un admin podía meter en su grupo a cualquier cuenta sin su permiso
--      (insert directo en group_members con un user_id ajeno). Ahora los miembros
--      solo cambian a través de funciones que lo comprueban todo.
-- =====================================================================

-- ---------- Índices en claves ajenas (aviso de rendimiento de Supabase) ----------
create index if not exists audit_log_actor_idx on public.audit_log (actor);
create index if not exists expense_payers_member_idx on public.expense_payers (member_id);
create index if not exists expense_shares_member_idx on public.expense_shares (member_id);
create index if not exists expenses_created_by_idx on public.expenses (created_by);
create index if not exists group_invitations_created_by_idx on public.group_invitations (created_by);
create index if not exists group_invitations_group_idx on public.group_invitations (group_id) where revoked_at is null;
create index if not exists groups_created_by_idx on public.groups (created_by);
create index if not exists settlements_created_by_idx on public.settlements (created_by);
create index if not exists settlements_from_member_idx on public.settlements (from_member);
create index if not exists settlements_to_member_idx on public.settlements (to_member);
create index if not exists settlements_group_idx on public.settlements (group_id, created_at desc);

-- ---------- Políticas: una sola política permisiva por acción ----------
-- Perfiles: se lee el tuyo y los de tus grupos; solo se edita el tuyo (columnas limitadas en la fase 1).
drop policy "perfil propio" on public.profiles;
drop policy "perfiles de mis grupos" on public.profiles;
create policy "ver perfiles" on public.profiles for select using (
  id = (select auth.uid())
  or exists (
    select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
    where a.user_id = (select auth.uid()) and a.left_at is null and b.user_id = profiles.id
  )
);
create policy "editar mi perfil" on public.profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Miembros: lectura para el grupo. Escribir, solo con las funciones de abajo.
drop policy "gestionar miembros (admin)" on public.group_members;
revoke insert, update, delete on public.group_members from anon, authenticated;

-- Invitaciones: los admins las ven; crear y revocar, solo con funciones (el token nunca se guarda).
drop policy "invitaciones (admin)" on public.group_invitations;
create policy "ver invitaciones (admin)" on public.group_invitations for select
  using (private.is_group_admin(group_id));
revoke insert, update, delete on public.group_invitations from anon, authenticated;

-- Grupos: se crean con crear_grupo(); los admins editan nombre, tipo, aprobación y divisa.
drop policy "crear grupos" on public.groups;
revoke insert, update, delete on public.groups from anon, authenticated;
grant update (name, kind, currency, requires_approval) on public.groups to authenticated;
drop policy "editar grupo (admin)" on public.groups;
create policy "editar grupo (admin)" on public.groups for update
  using (private.is_group_admin(id)) with check (private.is_group_admin(id));

-- Pagadores y repartos: separar lectura y escritura (antes "for all" duplicaba el select).
drop policy "escribir pagadores" on public.expense_payers;
drop policy "escribir repartos" on public.expense_shares;
create policy "crear pagadores" on public.expense_payers for insert
  with check (exists (select 1 from public.expenses e where e.id = expense_id and private.can_write_group(e.group_id)));
create policy "editar pagadores" on public.expense_payers for update
  using (exists (select 1 from public.expenses e where e.id = expense_id and private.can_write_group(e.group_id)));
create policy "borrar pagadores" on public.expense_payers for delete
  using (exists (select 1 from public.expenses e where e.id = expense_id and private.can_write_group(e.group_id)));
create policy "crear repartos" on public.expense_shares for insert
  with check (exists (select 1 from public.expenses e where e.id = expense_id and private.can_write_group(e.group_id)));
create policy "editar repartos" on public.expense_shares for update
  using (exists (select 1 from public.expenses e where e.id = expense_id and private.can_write_group(e.group_id)));
create policy "borrar repartos" on public.expense_shares for delete
  using (exists (select 1 from public.expenses e where e.id = expense_id and private.can_write_group(e.group_id)));

-- ---------- Reglas que la base de datos hace cumplir siempre ----------
-- La divisa del grupo no se cambia si ya hay gastos (los saldos están en esa divisa).
create or replace function private.guard_group_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.currency is distinct from old.currency then
    if new.currency !~ '^[A-Z]{3}$' then raise exception 'Divisa no válida' using errcode = '22023'; end if;
    if exists (select 1 from public.expenses e where e.group_id = old.id and e.deleted_at is null) then
      raise exception 'No se puede cambiar la divisa de un grupo con gastos' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_group_update() from public, anon, authenticated;
create trigger t_groups_guard before update on public.groups for each row execute function private.guard_group_update();

alter table public.groups add constraint groups_currency_iso check (currency ~ '^[A-Z]{3}$');

-- Un único owner activo por grupo.
create unique index group_members_one_owner on public.group_members (group_id) where role = 'owner' and left_at is null;

-- Auditoría también de grupos y miembros (altas, bajas, cambios de rol).
create or replace function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  who uuid := (select u.id from auth.users u where u.id = (select auth.uid()));
  gid uuid := coalesce((rec ->> 'group_id')::uuid, case when tg_table_name = 'groups' then (rec ->> 'id')::uuid end);
begin
  insert into public.audit_log (group_id, actor, action, entity, entity_id, data)
  values (gid, who, lower(tg_op), tg_table_name, (rec ->> 'id')::uuid, rec);
  return coalesce(new, old);
end;
$$;
revoke execute on function private.audit_row() from public, anon, authenticated;
create trigger t_groups_audit after insert or update on public.groups for each row execute function private.audit_row();
create trigger t_members_audit after insert or update on public.group_members for each row execute function private.audit_row();

-- ---------- Ayudas internas ----------
create or replace function private.require_uid()
returns uuid language plpgsql stable set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Hace falta iniciar sesión' using errcode = '42501'; end if;
  return uid;
end;
$$;

-- Rol activo de la persona con sesión en un grupo (null si no es miembro).
create or replace function private.my_role(gid uuid)
returns public.member_role language sql stable security definer set search_path = '' as $$
  select m.role from public.group_members m
  where m.group_id = gid and m.user_id = (select auth.uid()) and m.left_at is null;
$$;

create or replace function private.hash_token(p_token text)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;

revoke execute on function private.require_uid() from public, anon;
revoke execute on function private.my_role(uuid) from public, anon;
revoke execute on function private.hash_token(text) from public, anon;
grant execute on function private.require_uid() to authenticated;
grant execute on function private.my_role(uuid) to authenticated;
grant execute on function private.hash_token(text) to authenticated;

-- =====================================================================
-- Funciones de la API (rpc)
-- =====================================================================

-- Crea un grupo; quien lo crea entra como owner (trigger add_group_owner). Devuelve el id.
create or replace function public.crear_grupo(
  p_name text, p_kind public.group_kind default 'otro', p_currency text default 'EUR',
  p_requires_approval boolean default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  gid uuid;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'El grupo necesita un nombre' using errcode = '22023'; end if;
  insert into public.groups (name, kind, currency, requires_approval, created_by)
  values (left(trim(p_name), 60), coalesce(p_kind, 'otro'), upper(coalesce(p_currency, 'EUR')),
          coalesce(p_requires_approval, p_kind = 'coparentalidad'), uid)
  returning id into gid;
  return gid;
end;
$$;

-- Crea un enlace de invitación. Devuelve el token UNA sola vez: en la base solo queda su hash.
-- Solo el owner puede invitar como admin; nadie puede invitar como owner.
create or replace function public.crear_invitacion(
  p_group uuid, p_role public.member_role default 'member', p_days integer default 7, p_max_uses integer default 20
) returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  mine public.member_role := private.my_role(p_group);
  raw text;
begin
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'Solo quien administra el grupo puede invitar' using errcode = '42501';
  end if;
  if p_role = 'owner' or (p_role = 'admin' and mine <> 'owner') then
    raise exception 'No puedes invitar con ese rol' using errcode = '42501';
  end if;
  if exists (select 1 from public.groups g where g.id = p_group and g.archived_at is not null) then
    raise exception 'El grupo está archivado' using errcode = '22023';
  end if;
  -- 24 bytes aleatorios (dos UUID v4) en base64 apto para URL: 32 caracteres.
  raw := rtrim(translate(encode(decode(left(replace(gen_random_uuid()::text, '-', '') ||
           replace(gen_random_uuid()::text, '-', ''), 48), 'hex'), 'base64'), '+/', '-_'), '=');
  return query
  insert into public.group_invitations as i (group_id, token_hash, role, created_by, expires_at, max_uses)
  values (p_group, private.hash_token(raw), coalesce(p_role, 'member'), uid,
          now() + make_interval(days => least(greatest(coalesce(p_days, 7), 1), 30)),
          least(greatest(coalesce(p_max_uses, 20), 1), 100))
  returning i.id, raw, i.expires_at;
end;
$$;

create or replace function public.revocar_invitacion(p_invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  gid uuid;
begin
  perform private.require_uid();
  select i.group_id into gid from public.group_invitations i where i.id = p_invitation;
  if gid is null or not private.is_group_admin(gid) then
    raise exception 'Invitación no encontrada' using errcode = '42501';
  end if;
  update public.group_invitations set revoked_at = coalesce(revoked_at, now()) where id = p_invitation;
end;
$$;

-- Qué hay detrás de un enlace, para enseñarlo antes de unirse (también sin sesión).
-- Con un token inválido no devuelve nada, sin decir por qué.
create or replace function public.ver_invitacion(p_token text)
returns table (
  group_id uuid, group_name text, group_kind public.group_kind, currency text, role public.member_role,
  invited_by text, members integer, status text, already_member boolean,
  unclaimed jsonb
) language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.kind, g.currency::text, i.role,
         coalesce((select m.display_name from public.group_members m
                   where m.group_id = g.id and m.user_id = i.created_by limit 1), 'Alguien'),
         (select count(*)::integer from public.group_members m where m.group_id = g.id and m.left_at is null),
         case
           when i.revoked_at is not null then 'revocada'
           when i.expires_at <= now() then 'caducada'
           when i.uses >= i.max_uses then 'agotada'
           when g.archived_at is not null then 'archivado'
           else 'valida'
         end,
         exists (select 1 from public.group_members m
                 where m.group_id = g.id and m.user_id = (select auth.uid()) and m.left_at is null),
         -- Miembros sin cuenta que la persona puede reclamar ("soy yo"), solo si hay sesión.
         case when (select auth.uid()) is null then '[]'::jsonb else coalesce((
           select jsonb_agg(jsonb_build_object('id', m.id, 'display_name', m.display_name) order by m.display_name)
           from public.group_members m
           where m.group_id = g.id and m.user_id is null and m.left_at is null and i.role <> 'observer'
         ), '[]'::jsonb) end
  from public.group_invitations i
  join public.groups g on g.id = i.group_id
  where length(coalesce(p_token, '')) between 20 and 64
    and i.token_hash = private.hash_token(p_token);
$$;

-- Unirse con un enlace. Si la persona ya estaba, no gasta un uso. Si había salido, vuelve.
-- p_member: miembro sin cuenta que la persona reclama como suyo (p. ej. "Bruno" creado por Ana),
-- para quedarse con sus gastos anteriores.
create or replace function public.unirse_con_invitacion(p_token text, p_member uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  inv public.group_invitations%rowtype;
  g public.groups%rowtype;
  existing public.group_members%rowtype;
  v_name text;
begin
  select * into inv from public.group_invitations
   where token_hash = private.hash_token(coalesce(p_token, '')) for update;
  if inv.id is null then raise exception 'El enlace no es válido' using errcode = 'P0002'; end if;
  select * into g from public.groups where id = inv.group_id;

  select * into existing from public.group_members where group_id = inv.group_id and user_id = uid;
  if existing.id is not null and existing.left_at is null then return inv.group_id; end if;

  if inv.revoked_at is not null or inv.expires_at <= now() or inv.uses >= inv.max_uses or g.archived_at is not null then
    raise exception 'El enlace ha caducado o ya no está activo' using errcode = '22023';
  end if;

  select left(p.display_name, 60) into v_name from public.profiles p where p.id = uid;
  v_name := coalesce(v_name, 'Miembro');

  if existing.id is not null then
    -- Había salido del grupo: vuelve con el rol de la invitación.
    update public.group_members set left_at = null, role = inv.role, display_name = v_name where id = existing.id;
  elsif p_member is not null then
    update public.group_members set user_id = uid, role = inv.role, display_name = v_name
     where id = p_member and group_id = inv.group_id and user_id is null and left_at is null;
    if not found then raise exception 'Ese miembro ya no está disponible' using errcode = '22023'; end if;
  else
    insert into public.group_members (group_id, user_id, display_name, role) values (inv.group_id, uid, v_name, inv.role);
  end if;

  update public.group_invitations set uses = uses + 1 where id = inv.id;
  return inv.group_id;
end;
$$;

-- Añadir a alguien sin cuenta (un hijo, alguien que aún no se ha unido). Podrá reclamarlo luego.
create or replace function public.anadir_miembro_sin_cuenta(p_group uuid, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  mid uuid;
begin
  perform private.require_uid();
  if not private.can_write_group(p_group) then
    raise exception 'No puedes añadir miembros a este grupo' using errcode = '42501';
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Escribe un nombre' using errcode = '22023'; end if;
  insert into public.group_members (group_id, user_id, display_name, role)
  values (p_group, null, left(trim(p_name), 60), 'member') returning id into mid;
  return mid;
end;
$$;

-- Cambiar el nombre de un miembro sin cuenta (los que tienen cuenta usan el de su perfil).
create or replace function public.renombrar_miembro(p_member uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.group_members%rowtype;
begin
  perform private.require_uid();
  select * into m from public.group_members where id = p_member;
  if m.id is null or not private.can_write_group(m.group_id) then
    raise exception 'Miembro no encontrado' using errcode = '42501';
  end if;
  if m.user_id is not null then raise exception 'Solo se renombran miembros sin cuenta' using errcode = '22023'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Escribe un nombre' using errcode = '22023'; end if;
  update public.group_members set display_name = left(trim(p_name), 60) where id = p_member;
end;
$$;

-- Cambiar el rol de alguien.
--   owner: puede dar cualquier rol; si nombra a otro owner, él pasa a admin (traspaso).
--   admin: puede pasar a member/observer a miembros y observadores, nunca tocar a owner/admin.
create or replace function public.cambiar_rol(p_member uuid, p_role public.member_role)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  m public.group_members%rowtype;
  mine public.member_role;
begin
  select * into m from public.group_members where id = p_member and left_at is null;
  if m.id is null then raise exception 'Miembro no encontrado' using errcode = 'P0002'; end if;
  mine := private.my_role(m.group_id);
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'Solo quien administra el grupo puede cambiar roles' using errcode = '42501';
  end if;
  if m.user_id = uid then raise exception 'No puedes cambiar tu propio rol' using errcode = '42501'; end if;
  if p_role in ('owner', 'admin') and m.user_id is null then
    raise exception 'Un miembro sin cuenta no puede administrar' using errcode = '22023';
  end if;
  if mine = 'admin' and (m.role in ('owner', 'admin') or p_role in ('owner', 'admin')) then
    raise exception 'Solo el propietario puede gestionar administradores' using errcode = '42501';
  end if;
  if p_role = 'owner' then
    update public.group_members set role = 'admin' where group_id = m.group_id and user_id = uid and left_at is null;
  end if;
  update public.group_members set role = p_role where id = m.id;
end;
$$;

-- Quitar a alguien del grupo. No se borra la fila: sus gastos siguen cuadrando.
create or replace function public.quitar_miembro(p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  m public.group_members%rowtype;
  mine public.member_role;
begin
  select * into m from public.group_members where id = p_member and left_at is null;
  if m.id is null then raise exception 'Miembro no encontrado' using errcode = 'P0002'; end if;
  mine := private.my_role(m.group_id);
  if m.user_id = uid then raise exception 'Para irte usa "Salir del grupo"' using errcode = '22023'; end if;
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'Solo quien administra el grupo puede quitar miembros' using errcode = '42501';
  end if;
  if m.role = 'owner' or (m.role = 'admin' and mine <> 'owner') then
    raise exception 'No puedes quitar a esta persona' using errcode = '42501';
  end if;
  update public.group_members set left_at = now() where id = m.id;
end;
$$;

-- Salir de un grupo. El owner tiene que traspasarlo antes si quedan otras personas con cuenta;
-- si es la única, el grupo se archiva.
create or replace function public.salir_del_grupo(p_group uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  mine public.member_role := private.my_role(p_group);
begin
  if mine is null then raise exception 'No estás en este grupo' using errcode = 'P0002'; end if;
  if mine = 'owner' then
    if exists (select 1 from public.group_members m
               where m.group_id = p_group and m.user_id is not null and m.user_id <> uid and m.left_at is null
                 and m.role <> 'observer') then
      raise exception 'Antes de salir, nombra a otra persona propietaria del grupo' using errcode = '22023';
    end if;
    update public.groups set archived_at = coalesce(archived_at, now()) where id = p_group;
  end if;
  update public.group_members set left_at = now() where group_id = p_group and user_id = uid and left_at is null;
end;
$$;

-- Archivar o recuperar un grupo (solo owner). Archivado: solo lectura y sin invitaciones nuevas.
create or replace function public.archivar_grupo(p_group uuid, p_archived boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_uid();
  if private.my_role(p_group) is distinct from 'owner' then
    raise exception 'Solo el propietario puede archivar el grupo' using errcode = '42501';
  end if;
  update public.groups set archived_at = case when p_archived then coalesce(archived_at, now()) end where id = p_group;
  if p_archived then
    update public.group_invitations set revoked_at = coalesce(revoked_at, now()) where group_id = p_group;
  end if;
end;
$$;

-- Un grupo archivado es de solo lectura: nadie escribe gastos ni liquidaciones.
create or replace function private.can_write_group(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m join public.groups g on g.id = m.group_id
    where m.group_id = gid and m.user_id = (select auth.uid()) and m.left_at is null
      and m.role in ('owner', 'admin', 'member') and g.archived_at is null
  );
$$;

-- Pagadores, repartos y liquidaciones solo pueden apuntar a miembros del mismo grupo.
create or replace function private.guard_member_in_group()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  gid uuid;
  ok boolean;
begin
  if tg_table_name = 'settlements' then
    select count(*) = 2 into ok from public.group_members m
     where m.group_id = new.group_id and m.id in (new.from_member, new.to_member);
  else
    select e.group_id into gid from public.expenses e where e.id = new.expense_id;
    ok := exists (select 1 from public.group_members m where m.id = new.member_id and m.group_id = gid);
  end if;
  if not coalesce(ok, false) then
    raise exception 'Ese miembro no pertenece al grupo' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_member_in_group() from public, anon, authenticated;
create trigger t_payers_member before insert or update on public.expense_payers
  for each row execute function private.guard_member_in_group();
create trigger t_shares_member before insert or update on public.expense_shares
  for each row execute function private.guard_member_in_group();
create trigger t_settlements_member before insert or update on public.settlements
  for each row execute function private.guard_member_in_group();

-- Borrar cuenta (fase 1) sin dejar grupos huérfanos: si era owner, el grupo pasa a la persona
-- con cuenta que lleve más tiempo (admins primero); si no queda nadie, se archiva.
create or replace function public.borrar_mi_cuenta()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  r record;
  heir uuid;
begin
  for r in select m.id, m.group_id from public.group_members m
           where m.user_id = uid and m.role = 'owner' and m.left_at is null loop
    select m.id into heir from public.group_members m
     where m.group_id = r.group_id and m.user_id is not null and m.user_id <> uid and m.left_at is null
       and m.role in ('admin', 'member')
     order by (m.role = 'admin') desc, m.joined_at limit 1;
    update public.group_members set role = 'member' where id = r.id;
    if heir is not null then
      update public.group_members set role = 'owner' where id = heir;
    else
      update public.groups set archived_at = coalesce(archived_at, now()) where id = r.group_id;
    end if;
  end loop;
  update public.group_members set display_name = 'Cuenta borrada', left_at = coalesce(left_at, now()) where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

-- ---------- Permisos de las funciones ----------
revoke execute on function public.crear_grupo(text, public.group_kind, text, boolean) from public, anon;
revoke execute on function public.crear_invitacion(uuid, public.member_role, integer, integer) from public, anon;
revoke execute on function public.revocar_invitacion(uuid) from public, anon;
revoke execute on function public.ver_invitacion(text) from public;
revoke execute on function public.unirse_con_invitacion(text, uuid) from public, anon;
revoke execute on function public.anadir_miembro_sin_cuenta(uuid, text) from public, anon;
revoke execute on function public.renombrar_miembro(uuid, text) from public, anon;
revoke execute on function public.cambiar_rol(uuid, public.member_role) from public, anon;
revoke execute on function public.quitar_miembro(uuid) from public, anon;
revoke execute on function public.salir_del_grupo(uuid) from public, anon;
revoke execute on function public.archivar_grupo(uuid, boolean) from public, anon;

grant execute on function public.crear_grupo(text, public.group_kind, text, boolean) to authenticated;
grant execute on function public.crear_invitacion(uuid, public.member_role, integer, integer) to authenticated;
grant execute on function public.revocar_invitacion(uuid) to authenticated;
grant execute on function public.ver_invitacion(text) to anon, authenticated;
grant execute on function public.unirse_con_invitacion(text, uuid) to authenticated;
grant execute on function public.anadir_miembro_sin_cuenta(uuid, text) to authenticated;
grant execute on function public.renombrar_miembro(uuid, text) to authenticated;
grant execute on function public.cambiar_rol(uuid, public.member_role) to authenticated;
grant execute on function public.quitar_miembro(uuid) to authenticated;
grant execute on function public.salir_del_grupo(uuid) to authenticated;
grant execute on function public.archivar_grupo(uuid, boolean) to authenticated;
