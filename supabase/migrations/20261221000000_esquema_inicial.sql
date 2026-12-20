-- =====================================================================
-- EasyCounts · Esquema inicial (fase 0)
-- Principios:
--   1. Dinero en céntimos enteros (bigint). Nunca numeric con decimales ni float.
--   2. Row Level Security en TODAS las tablas: cada persona solo ve sus grupos.
--   3. Registro de auditoría de solo-añadir: nadie (ni el dueño) puede editar el historial.
--   4. Borrado lógico en gastos (deleted_at), para que haya rastro ante un mediador o juez.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tipos ----------
create type public.group_kind as enum ('piso', 'pareja', 'viaje', 'coparentalidad', 'amigos', 'otro');
-- observer = tercero de solo lectura (abogado, mediador, juzgado)
create type public.member_role as enum ('owner', 'admin', 'member', 'observer');
create type public.split_kind as enum ('equal', 'percent', 'shares', 'exact');
create type public.expense_status as enum ('pending', 'accepted', 'rejected');

-- ---------- Perfiles (1:1 con auth.users) ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  avatar_url text,
  locale text not null default 'es-ES',
  default_currency char(3) not null default 'EUR',
  terms_accepted_at timestamptz,
  privacy_accepted_at timestamptz,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Grupos ----------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  kind public.group_kind not null default 'otro',
  currency char(3) not null default 'EUR',
  -- coparentalidad: los gastos extraordinarios requieren aprobación previa
  requires_approval boolean not null default false,
  created_by uuid not null references auth.users (id),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Miembros. user_id puede ser null: persona "sin cuenta" (p. ej. un niño o alguien que aún no se ha unido).
create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 60),
  role public.member_role not null default 'member',
  -- peso por defecto en repartos por partes / porcentaje por defecto en puntos básicos
  default_shares integer not null default 1 check (default_shares >= 0),
  default_basis_points integer check (default_basis_points between 0 and 10000),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (group_id, user_id)
);
create index on public.group_members (user_id) where left_at is null;

-- Invitaciones por enlace / QR. Solo se guarda el hash del token, nunca el token.
create table public.group_invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  token_hash text not null unique,
  role public.member_role not null default 'member',
  created_by uuid not null references auth.users (id),
  expires_at timestamptz not null default now() + interval '7 days',
  max_uses integer not null default 20 check (max_uses > 0),
  uses integer not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- Gastos ----------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 120),
  category text,
  -- importe original y su divisa
  amount_cents bigint not null check (amount_cents <> 0),
  currency char(3) not null,
  -- tipo de cambio aplicado y el importe en la divisa del grupo (lo que cuenta para saldos)
  fx_rate numeric(18, 8) not null default 1 check (fx_rate > 0),
  group_amount_cents bigint not null check (group_amount_cents <> 0),
  split public.split_kind not null default 'equal',
  status public.expense_status not null default 'accepted',
  is_extraordinary boolean not null default false,
  spent_at date not null default current_date,
  receipt_path text,
  -- movimiento bancario de origen (fase 4)
  bank_transaction_id text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.expenses (group_id, spent_at desc) where deleted_at is null;

-- Quién pagó (normalmente una fila) y cuánto le toca a cada uno. Ambas deben sumar group_amount_cents.
create table public.expense_payers (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  member_id uuid not null references public.group_members (id),
  amount_cents bigint not null,
  primary key (expense_id, member_id)
);

create table public.expense_shares (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  member_id uuid not null references public.group_members (id),
  -- dato de entrada según el modo (partes, puntos básicos o céntimos exactos)
  weight integer,
  amount_cents bigint not null,
  primary key (expense_id, member_id)
);

-- Pagos entre miembros para saldar deudas.
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  from_member uuid not null references public.group_members (id),
  to_member uuid not null references public.group_members (id),
  amount_cents bigint not null check (amount_cents > 0),
  note text,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  check (from_member <> to_member)
);

-- ---------- Auditoría (solo añadir) ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  group_id uuid references public.groups (id) on delete set null,
  actor uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (group_id, created_at desc);

-- =====================================================================
-- Funciones auxiliares (security definer, search_path fijo)
-- =====================================================================
create or replace function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.user_id = (select auth.uid()) and m.left_at is null
  );
$$;

-- Puede escribir: cualquier rol excepto observer.
create or replace function public.can_write_group(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.user_id = (select auth.uid()) and m.left_at is null
      and m.role in ('owner', 'admin', 'member')
  );
$$;

create or replace function public.is_group_admin(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.user_id = (select auth.uid()) and m.left_at is null
      and m.role in ('owner', 'admin')
  );
$$;

-- updated_at automático
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger t_profiles_updated before update on public.profiles for each row execute function public.touch_updated_at();
create trigger t_groups_updated before update on public.groups for each row execute function public.touch_updated_at();
create trigger t_expenses_updated before update on public.expenses for each row execute function public.touch_updated_at();

-- Al crear un grupo, su creador entra como owner.
create or replace function public.add_group_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  name text;
begin
  select p.display_name into name from public.profiles p where p.id = new.created_by;
  insert into public.group_members (group_id, user_id, display_name, role)
  values (new.id, new.created_by, coalesce(name, 'Yo'), 'owner');
  return new;
end;
$$;
create trigger t_groups_owner after insert on public.groups for each row execute function public.add_group_owner();

-- Perfil automático al registrarse.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1), 'Usuario'));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Auditoría automática de gastos y liquidaciones.
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_log (group_id, actor, action, entity, entity_id, data)
  values ((rec ->> 'group_id')::uuid, (select auth.uid()), lower(tg_op), tg_table_name, (rec ->> 'id')::uuid, rec);
  return coalesce(new, old);
end;
$$;
create trigger t_expenses_audit after insert or update or delete on public.expenses for each row execute function public.audit_row();
create trigger t_settlements_audit after insert or update or delete on public.settlements for each row execute function public.audit_row();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invitations enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_payers enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;
alter table public.audit_log enable row level security;

-- Perfiles: el tuyo, y el de quien comparte grupo contigo (solo lectura).
create policy "perfil propio" on public.profiles for all
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "perfiles de mis grupos" on public.profiles for select using (
  exists (
    select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
    where a.user_id = (select auth.uid()) and b.user_id = profiles.id and a.left_at is null
  )
);

-- Grupos
create policy "ver mis grupos" on public.groups for select using (public.is_group_member(id));
create policy "crear grupos" on public.groups for insert with check (created_by = (select auth.uid()));
create policy "editar grupo (admin)" on public.groups for update using (public.is_group_admin(id));

-- Miembros
create policy "ver miembros" on public.group_members for select using (public.is_group_member(group_id));
create policy "gestionar miembros (admin)" on public.group_members for all
  using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));

-- Invitaciones: solo admins. Unirse se hace con una función de servidor (fase 2), no con acceso directo.
create policy "invitaciones (admin)" on public.group_invitations for all
  using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));

-- Gastos
create policy "ver gastos" on public.expenses for select using (public.is_group_member(group_id));
create policy "crear gastos" on public.expenses for insert
  with check (public.can_write_group(group_id) and created_by = (select auth.uid()));
create policy "editar gastos" on public.expenses for update
  using (public.can_write_group(group_id)) with check (public.can_write_group(group_id));
-- Sin política de delete: los gastos se borran de forma lógica (deleted_at).

create policy "ver pagadores" on public.expense_payers for select
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_group_member(e.group_id)));
create policy "escribir pagadores" on public.expense_payers for all
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.can_write_group(e.group_id)))
  with check (exists (select 1 from public.expenses e where e.id = expense_id and public.can_write_group(e.group_id)));

create policy "ver repartos" on public.expense_shares for select
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_group_member(e.group_id)));
create policy "escribir repartos" on public.expense_shares for all
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.can_write_group(e.group_id)))
  with check (exists (select 1 from public.expenses e where e.id = expense_id and public.can_write_group(e.group_id)));

-- Liquidaciones
create policy "ver liquidaciones" on public.settlements for select using (public.is_group_member(group_id));
create policy "crear liquidaciones" on public.settlements for insert
  with check (public.can_write_group(group_id) and created_by = (select auth.uid()));

-- Auditoría: lectura para miembros (incluido el observador). Nadie escribe salvo los triggers.
create policy "ver auditoría" on public.audit_log for select using (public.is_group_member(group_id));
revoke insert, update, delete on public.audit_log from anon, authenticated;
