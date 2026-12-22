-- =====================================================================
-- Entrar en un grupo con aprobación.
--
-- Un enlace se puede reenviar. En los grupos sensibles (coparentalidad, por defecto) tenerlo no
-- basta: quien lo abre PIDE entrar y quien administra decide. Hasta entonces no ve nada del grupo
-- más allá de lo que ya enseña la invitación, y tampoco los nombres de los miembros sin cuenta.
--
-- · crear_invitacion gana p_needs_approval (null = sí en coparentalidad, no en el resto).
-- · unirse_con_invitacion rechaza esos enlaces: es el único punto de entrada, también para invitados.
-- · pedir_entrada gasta un uso del enlace, se acepte o no: así un enlace no genera peticiones sin fin.
-- · Los enlaces ya creados siguen como estaban (sin aprobación).
-- =====================================================================

alter table public.group_invitations add column needs_approval boolean not null default false;

create table public.group_join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  invitation_id uuid not null references public.group_invitations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  role public.member_role not null check (role <> 'owner'),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  unique (invitation_id, user_id)
);
create unique index group_join_requests_one_pending on public.group_join_requests (group_id, user_id) where status = 'pending';
create index group_join_requests_user_idx on public.group_join_requests (user_id);
create index group_join_requests_decided_by_idx on public.group_join_requests (decided_by);

alter table public.group_join_requests enable row level security;
create policy "ver peticiones (admin o propia)" on public.group_join_requests for select to authenticated
  using (user_id = (select auth.uid()) or private.is_group_admin(group_id));
revoke all on public.group_join_requests from anon, authenticated;
grant select on public.group_join_requests to authenticated;

-- ---------- Crear la invitación ----------
drop function public.crear_invitacion(uuid, public.member_role, integer, integer);
create function public.crear_invitacion(
  p_group uuid, p_role public.member_role default 'member', p_days integer default 7, p_max_uses integer default 20,
  p_needs_approval boolean default null
) returns table (invitation_id uuid, token text, expires_at timestamptz, needs_approval boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  mine public.member_role := private.my_role(p_group);
  g public.groups%rowtype;
  raw text;
begin
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'Solo quien administra el grupo puede invitar' using errcode = '42501';
  end if;
  if p_role = 'owner' or (p_role = 'admin' and mine <> 'owner') then
    raise exception 'No puedes invitar con ese rol' using errcode = '42501';
  end if;
  select * into g from public.groups where id = p_group;
  if g.archived_at is not null then
    raise exception 'El grupo está archivado' using errcode = '22023';
  end if;
  -- 24 bytes aleatorios (dos UUID v4) en base64 apto para URL: 32 caracteres.
  raw := rtrim(translate(encode(decode(left(replace(gen_random_uuid()::text, '-', '') ||
           replace(gen_random_uuid()::text, '-', ''), 48), 'hex'), 'base64'), '+/', '-_'), '=');
  return query
  insert into public.group_invitations as i (group_id, token_hash, role, created_by, expires_at, max_uses, needs_approval)
  values (p_group, private.hash_token(raw), coalesce(p_role, 'member'), uid,
          now() + make_interval(days => least(greatest(coalesce(p_days, 7), 1), 30)),
          least(greatest(coalesce(p_max_uses, 20), 1), 100),
          coalesce(p_needs_approval, g.kind = 'coparentalidad'))
  returning i.id, raw, i.expires_at, i.needs_approval;
end;
$$;

-- ---------- Ver la invitación ----------
drop function public.ver_invitacion(text);
create function public.ver_invitacion(p_token text)
returns table (
  group_id uuid, group_name text, group_kind public.group_kind, currency text, role public.member_role,
  invited_by text, members integer, status text, already_member boolean,
  unclaimed jsonb, needs_approval boolean, request_status text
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
         -- Con aprobación no se enseñan: quién es cada cual lo dice quien administra.
         case when (select auth.uid()) is null or i.needs_approval then '[]'::jsonb else coalesce((
           select jsonb_agg(jsonb_build_object('id', m.id, 'display_name', m.display_name) order by m.display_name)
           from public.group_members m
           where m.group_id = g.id and m.user_id is null and m.left_at is null and i.role <> 'observer'
         ), '[]'::jsonb) end,
         i.needs_approval,
         -- La petición de ESTA persona: la que sigue pendiente en el grupo o la de este enlace.
         (select r.status from public.group_join_requests r
           where r.user_id = (select auth.uid()) and r.group_id = g.id
             and (r.status = 'pending' or r.invitation_id = i.id)
           order by (r.status = 'pending') desc limit 1)
  from public.group_invitations i
  join public.groups g on g.id = i.group_id
  where length(coalesce(p_token, '')) between 20 and 64
    and i.token_hash = private.hash_token(p_token);
$$;

-- ---------- Alta de una persona en un grupo (compartida por las dos formas de entrar) ----------
create function private.alta_miembro(p_group uuid, p_user uuid, p_role public.member_role, p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  existing public.group_members%rowtype;
  v_name text;
begin
  select * into existing from public.group_members where group_id = p_group and user_id = p_user;
  if existing.id is not null and existing.left_at is null then return; end if;
  select left(p.display_name, 60) into v_name from public.profiles p where p.id = p_user;
  v_name := coalesce(v_name, 'Miembro');
  if existing.id is not null then
    -- Había salido del grupo: vuelve con el rol de la invitación.
    update public.group_members set left_at = null, role = p_role, display_name = v_name where id = existing.id;
  elsif p_member is not null then
    update public.group_members set user_id = p_user, role = p_role, display_name = v_name
     where id = p_member and group_id = p_group and user_id is null and left_at is null;
    if not found then raise exception 'Ese miembro ya no está disponible' using errcode = '22023'; end if;
  else
    insert into public.group_members (group_id, user_id, display_name, role) values (p_group, p_user, v_name, p_role);
  end if;
end;
$$;
revoke all on function private.alta_miembro(uuid, uuid, public.member_role, uuid) from public, anon, authenticated;

create or replace function public.unirse_con_invitacion(p_token text, p_member uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  inv public.group_invitations%rowtype;
begin
  select * into inv from public.group_invitations
   where token_hash = private.hash_token(coalesce(p_token, '')) for update;
  if inv.id is null then raise exception 'El enlace no es válido' using errcode = 'P0002'; end if;
  if exists (select 1 from public.group_members where group_id = inv.group_id and user_id = uid and left_at is null) then
    return inv.group_id;
  end if;
  if inv.revoked_at is not null or inv.expires_at <= now() or inv.uses >= inv.max_uses
     or exists (select 1 from public.groups g where g.id = inv.group_id and g.archived_at is not null) then
    raise exception 'El enlace ha caducado o ya no está activo' using errcode = '22023';
  end if;
  if inv.needs_approval then
    raise exception 'Para entrar en este grupo hay que pedirlo. Actualiza la página e inténtalo de nuevo.' using errcode = '22023';
  end if;
  perform private.alta_miembro(inv.group_id, uid, inv.role, p_member);
  update public.group_invitations set uses = uses + 1 where id = inv.id;
  return inv.group_id;
end;
$$;

-- ---------- Pedir entrar ----------
-- p_name: solo para invitados sin cuenta, que si no llegarían como «Invitado» y no se sabría quién es.
create function public.pedir_entrada(p_token text, p_name text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  inv public.group_invitations%rowtype;
  v_name text := left(nullif(trim(p_name), ''), 60);
  v_status text;
begin
  if uid is null then raise exception 'Hace falta iniciar sesión' using errcode = '42501'; end if;
  select * into inv from public.group_invitations
   where token_hash = private.hash_token(coalesce(p_token, '')) for update;
  if inv.id is null then raise exception 'El enlace no es válido' using errcode = 'P0002'; end if;
  if exists (select 1 from public.group_members where group_id = inv.group_id and user_id = uid and left_at is null) then
    return 'accepted';
  end if;
  select r.status into v_status from public.group_join_requests r
   where r.user_id = uid and r.group_id = inv.group_id and (r.status = 'pending' or r.invitation_id = inv.id)
   order by (r.status = 'pending') desc limit 1;
  if v_status in ('pending', 'rejected') then return v_status; end if;
  if inv.revoked_at is not null or inv.expires_at <= now() or inv.uses >= inv.max_uses
     or exists (select 1 from public.groups g where g.id = inv.group_id and g.archived_at is not null) then
    raise exception 'El enlace ha caducado o ya no está activo' using errcode = '22023';
  end if;
  if not inv.needs_approval then raise exception 'Este enlace no necesita aprobación' using errcode = '22023'; end if;

  if private.is_anonymous() then
    if v_name is null then raise exception 'Escribe tu nombre para que sepan quién eres' using errcode = '22023'; end if;
    update public.profiles set display_name = v_name where id = uid;
  else
    select left(p.display_name, 60) into v_name from public.profiles p where p.id = uid;
  end if;

  insert into public.group_join_requests (group_id, invitation_id, user_id, display_name, role)
  values (inv.group_id, inv.id, uid, coalesce(nullif(v_name, ''), 'Miembro'), inv.role)
  on conflict (invitation_id, user_id) do update
    set status = 'pending', decided_at = null, decided_by = null, created_at = now(), display_name = excluded.display_name;
  update public.group_invitations set uses = uses + 1 where id = inv.id;
  return 'pending';
end;
$$;

-- ---------- Decidir ----------
-- p_member: «es Bruno», un miembro sin cuenta que ya tenía gastos apuntados.
create function public.decidir_entrada(p_request uuid, p_accept boolean, p_member uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  r public.group_join_requests%rowtype;
begin
  select * into r from public.group_join_requests where id = p_request for update;
  if r.id is null or not private.is_group_admin(r.group_id) then
    raise exception 'Petición no encontrada' using errcode = '42501';
  end if;
  if p_accept is null then raise exception 'Falta la decisión' using errcode = '22023'; end if;
  if r.status <> 'pending' then raise exception 'Esta petición ya está decidida' using errcode = '22023'; end if;
  if p_accept then
    if exists (select 1 from public.groups g where g.id = r.group_id and g.archived_at is not null) then
      raise exception 'El grupo está archivado' using errcode = '22023';
    end if;
    if r.role = 'admin' and private.my_role(r.group_id) <> 'owner' then
      raise exception 'Solo quien es propietario puede aceptar a alguien que administre' using errcode = '42501';
    end if;
    if p_member is not null and r.role = 'observer' then
      raise exception 'Quien observa no puede quedarse con los gastos de otra persona' using errcode = '22023';
    end if;
    perform private.alta_miembro(r.group_id, r.user_id, r.role, p_member);
  end if;
  update public.group_join_requests
     set status = case when p_accept then 'accepted' else 'rejected' end, decided_at = now(), decided_by = uid
   where id = r.id;
end;
$$;

revoke execute on function public.crear_invitacion(uuid, public.member_role, integer, integer, boolean) from public, anon;
grant execute on function public.crear_invitacion(uuid, public.member_role, integer, integer, boolean) to authenticated;
revoke execute on function public.ver_invitacion(text) from public;
grant execute on function public.ver_invitacion(text) to anon, authenticated;
revoke execute on function public.pedir_entrada(text, text) from public, anon;
grant execute on function public.pedir_entrada(text, text) to authenticated;
revoke execute on function public.decidir_entrada(uuid, boolean, uuid) from public, anon;
grant execute on function public.decidir_entrada(uuid, boolean, uuid) to authenticated;
