-- =====================================================================
-- easycounts · Fase 0 (prompt «mejor app global»): avisos controlables por grupo y tipo.
--
-- Cada persona decide, en cada grupo, qué avisos quiere: todos, ninguno (grupo silenciado)
-- o solo algunos tipos. Las preferencias son privadas: solo las ve su dueño.
-- Hoy no se envía ningún aviso push (faltan credenciales de Apple/Google/EAS); cuando se
-- active, el envío tiene que preguntar a private.quiere_aviso() antes de mandar nada.
-- Silenciar NUNCA oculta lo que te toca decidir dentro de la app: un gasto sin aceptar sigue
-- sin contar, y sigue apareciendo en Actividad.
-- =====================================================================

create type public.notice_kind as enum (
  'expense_to_decide',  -- alguien apunta un gasto que tienes que aceptar o rechazar
  'expense_decided',    -- aceptan o rechazan un gasto tuyo
  'settlement',         -- te registran un pago o confirman uno tuyo
  'recurring',          -- se apunta un gasto recurrente
  'reminder'            -- recordatorio amable de algo pendiente
);

create table public.notification_prefs (
  member_id uuid primary key references public.group_members (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  muted boolean not null default false,
  muted_kinds public.notice_kind[] not null default '{}',
  updated_at timestamptz not null default now()
);
create index on public.notification_prefs (user_id);
create index on public.notification_prefs (group_id);

alter table public.notification_prefs enable row level security;
create policy "avisos: solo los míos" on public.notification_prefs
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.notification_prefs to authenticated;

-- Guarda mis preferencias de avisos en un grupo.
create or replace function public.guardar_avisos(p_group uuid, p_muted boolean, p_muted_kinds public.notice_kind[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  me uuid := private.my_member(p_group);
begin
  if me is null then
    raise exception 'No eres de este grupo' using errcode = '42501';
  end if;
  insert into public.notification_prefs (member_id, group_id, user_id, muted, muted_kinds, updated_at)
  values (me, p_group, uid, coalesce(p_muted, false),
          coalesce((select array_agg(distinct k order by k) from unnest(p_muted_kinds) k), '{}'), now())
  on conflict (member_id) do update
    set muted = excluded.muted, muted_kinds = excluded.muted_kinds, updated_at = now();
end;
$$;

-- Para el futuro envío de avisos: ¿quiere este miembro este tipo de aviso? Por defecto, sí.
create or replace function private.quiere_aviso(p_member uuid, p_kind public.notice_kind)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select not p.muted and not (p_kind = any (p.muted_kinds))
                   from public.notification_prefs p where p.member_id = p_member), true);
$$;

revoke execute on function public.guardar_avisos(uuid, boolean, public.notice_kind[]) from public, anon;
grant execute on function public.guardar_avisos(uuid, boolean, public.notice_kind[]) to authenticated;
revoke execute on function private.quiere_aviso(uuid, public.notice_kind) from public, anon, authenticated;
