-- =====================================================================
-- Metas del grupo: algo para lo que se aparta dinero entre todos (un viaje, un colchón).
-- Solo es una cuenta de lo que cada cual dice haber apartado: no mueve dinero, no es un gasto y no toca los saldos.
-- Las tablas viven en private: la app no las lee ni las escribe a mano, solo con estas funciones, que comprueban
-- permisos. Nadie ve cuánto ha puesto cada persona: se ve el total y lo propio.
-- =====================================================================
create table private.goals (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  target_cents bigint not null check (target_cents between 1 and 100000000000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  client_key uuid
);
create index goals_group on private.goals (group_id);
create unique index goals_client_key on private.goals (created_by, client_key) where client_key is not null;

create table private.goal_entries (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references private.goals (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  amount_cents bigint not null check (amount_cents <> 0 and abs(amount_cents) <= 100000000000),
  created_at timestamptz not null default now(),
  client_key uuid
);
create index goal_entries_goal on private.goal_entries (goal_id);
create index goal_entries_member on private.goal_entries (member_id);
create unique index goal_entries_client_key on private.goal_entries (member_id, client_key) where client_key is not null;

alter table private.goals enable row level security;
alter table private.goal_entries enable row level security;
revoke all on private.goals, private.goal_entries from public, anon, authenticated;

-- Quién crea, cambia o quita una meta queda en el registro del grupo. Lo que aparta cada cual, no: es suyo.
create trigger t_goals_audit after insert or update or delete on private.goals
  for each row execute function private.audit_row();

create or replace function public.metas(p_group uuid)
returns table (id uuid, name text, target_cents bigint, saved_cents bigint, mine_cents bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid;
begin
  if not private.is_group_member(p_group) then
    raise exception 'No perteneces a este grupo' using errcode = '42501';
  end if;
  me := private.my_member(p_group);
  return query
    select g.id, g.name, g.target_cents,
           coalesce(sum(e.amount_cents), 0)::bigint,
           coalesce(sum(e.amount_cents) filter (where e.member_id = me), 0)::bigint,
           g.created_at
    from private.goals g left join private.goal_entries e on e.goal_id = g.id
    where g.group_id = p_group and g.archived_at is null
    group by g.id order by g.created_at, g.id;
end;
$$;

create or replace function public.guardar_meta(
  p_group uuid, p_name text, p_amount_cents bigint, p_id uuid default null, p_client_key uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  n text := btrim(coalesce(p_name, ''));
  gid uuid;
begin
  if not private.can_write_group(p_group) then
    raise exception 'No puedes cambiar las metas de este grupo' using errcode = '42501';
  end if;
  if char_length(n) not between 1 and 40 then
    raise exception 'Escribe un nombre de hasta 40 caracteres' using errcode = '22023';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 100000000000 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  if p_id is not null then
    update private.goals g set name = n, target_cents = p_amount_cents
     where g.id = p_id and g.group_id = p_group and g.archived_at is null returning g.id into gid;
    if gid is null then raise exception 'Esa meta ya no existe' using errcode = 'P0002'; end if;
    return gid;
  end if;
  -- El mismo intento repetido devuelve la misma meta.
  insert into private.goals (group_id, name, target_cents, created_by, client_key)
  values (p_group, n, p_amount_cents, uid, p_client_key)
  on conflict (created_by, client_key) where client_key is not null do nothing returning id into gid;
  if gid is null then
    select g.id into gid from private.goals g
     where g.created_by = uid and g.client_key = p_client_key and g.group_id = p_group;
    if gid is null then raise exception 'Esa meta ya no existe' using errcode = 'P0002'; end if;
  end if;
  return gid;
end;
$$;

-- Cada cual apunta solo lo suyo. En negativo, quita de lo que había puesto y nunca más de eso.
create or replace function public.apuntar_en_meta(p_id uuid, p_amount_cents bigint, p_client_key uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  g private.goals;
  me uuid;
  mine bigint;
begin
  select * into g from private.goals x where x.id = p_id and x.archived_at is null for update;
  -- Lo mismo si no existe que si es de otro grupo: no se dice cuál de las dos.
  if g.id is null or not private.can_write_group(g.group_id) then
    raise exception 'Esa meta ya no existe' using errcode = 'P0002';
  end if;
  if p_amount_cents is null or p_amount_cents = 0 or abs(p_amount_cents) > 100000000000 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  me := private.my_member(g.group_id);
  if p_client_key is not null and exists (
    select 1 from private.goal_entries e where e.member_id = me and e.client_key = p_client_key) then
    return;
  end if;
  select coalesce(sum(e.amount_cents), 0) into mine from private.goal_entries e where e.goal_id = g.id and e.member_id = me;
  if mine + p_amount_cents < 0 then
    raise exception 'No puedes quitar más de lo que has puesto' using errcode = '22023';
  end if;
  insert into private.goal_entries (goal_id, member_id, amount_cents, client_key) values (g.id, me, p_amount_cents, p_client_key);
end;
$$;

-- Quitar una meta la guarda aparte: lo apuntado no se borra.
create or replace function public.archivar_meta(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
begin
  update private.goals g set archived_at = now()
   where g.id = p_id and g.archived_at is null and private.can_write_group(g.group_id);
  if not found then raise exception 'Esa meta ya no existe' using errcode = 'P0002'; end if;
end;
$$;

-- Para «Descargar mis datos»: todo lo que he apartado, también en grupos que he dejado y en metas quitadas.
create or replace function public.mis_metas()
returns table (goal text, group_id uuid, amount_cents bigint, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select g.name, g.group_id, e.amount_cents, e.created_at
  from private.goal_entries e
  join private.goals g on g.id = e.goal_id
  join public.group_members m on m.id = e.member_id
  where m.user_id = (select auth.uid()) order by e.created_at, e.id;
$$;

revoke execute on function public.metas(uuid) from public, anon;
revoke execute on function public.guardar_meta(uuid, text, bigint, uuid, uuid) from public, anon;
revoke execute on function public.apuntar_en_meta(uuid, bigint, uuid) from public, anon;
revoke execute on function public.archivar_meta(uuid) from public, anon;
revoke execute on function public.mis_metas() from public, anon;
grant execute on function public.metas(uuid) to authenticated;
grant execute on function public.guardar_meta(uuid, text, bigint, uuid, uuid) to authenticated;
grant execute on function public.apuntar_en_meta(uuid, bigint, uuid) to authenticated;
grant execute on function public.archivar_meta(uuid) to authenticated;
grant execute on function public.mis_metas() to authenticated;
