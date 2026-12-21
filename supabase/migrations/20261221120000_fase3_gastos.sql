-- =====================================================================
-- EasyCounts · Fase 3: gastos, aprobación, saldos y liquidaciones.
--
-- Reglas de negocio (prompt maestro del 21/12):
-- 1. Un gasto compartido NO cuenta en los saldos hasta que lo aceptan las demás personas
--    implicadas que tienen cuenta. Se puede activar "aceptar automáticamente" por grupo.
-- 2. Rechazar un gasto exige un motivo.
-- 3. Editar un gasto lo vuelve a dejar pendiente; el historial queda en audit_log.
-- 4. Borrar es lógico (deleted_at) y guarda quién y por qué.
-- 5. Liquidar es un apunte manual y auditable: método, fecha e importe exacto, nunca
--    mayor que lo que de verdad se debe. Una liquidación se puede anular (no borrar).
-- 6. Preaprobación: pedir permiso ANTES de un gasto futuro (p. ej. coparentalidad).
--    Un gasto que usa una preaprobación aprobada y no la supera cuenta sin más espera.
-- Todo se escribe con funciones; las tablas quedan de solo lectura para la app.
-- =====================================================================

-- ---------- Ajustes de grupo ----------
alter table public.groups add column auto_accept boolean not null default false;
comment on column public.groups.auto_accept is
  'Si es true, los gastos cuentan en el saldo al crearse, sin esperar a que los acepten.';
comment on column public.groups.requires_approval is
  'Si es true, los gastos extraordinarios necesitan una preaprobación antes de apuntarse.';
grant update (auto_accept) on public.groups to authenticated;

-- ---------- Gastos ----------
alter table public.expenses alter column status set default 'pending';
alter table public.expenses
  add column note text check (note is null or char_length(note) <= 500),
  add column version integer not null default 1,
  add column deleted_by uuid references auth.users (id) on delete set null,
  add column deleted_reason text check (deleted_reason is null or char_length(deleted_reason) <= 300),
  add column preapproval_id uuid;
alter table public.expenses add constraint expenses_category_len
  check (category is null or char_length(category) between 1 and 40);
create index if not exists expenses_deleted_by_idx on public.expenses (deleted_by);

-- ---------- Preaprobaciones ----------
create type public.preapproval_status as enum ('pending', 'approved', 'rejected', 'used', 'cancelled');

create table public.expense_preapprovals (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  requested_by_member uuid not null references public.group_members (id),
  description text not null check (char_length(description) between 1 and 120),
  category text check (category is null or char_length(category) between 1 and 40),
  max_amount_cents bigint not null check (max_amount_cents > 0),
  note text check (note is null or char_length(note) <= 500),
  status public.preapproval_status not null default 'pending',
  decided_by_member uuid references public.group_members (id),
  decision_reason text check (decision_reason is null or char_length(decision_reason) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on public.expense_preapprovals (group_id, created_at desc);
create index on public.expense_preapprovals (requested_by_member);
create index on public.expense_preapprovals (decided_by_member);
alter table public.expense_preapprovals enable row level security;
create policy "ver preaprobaciones" on public.expense_preapprovals for select
  using (private.is_group_member(group_id));
revoke insert, update, delete on public.expense_preapprovals from anon, authenticated;
create trigger t_preapprovals_audit after insert or update on public.expense_preapprovals
  for each row execute function private.audit_row();

alter table public.expenses add constraint expenses_preapproval_fkey
  foreign key (preapproval_id) references public.expense_preapprovals (id);
create index if not exists expenses_preapproval_idx on public.expenses (preapproval_id);

-- ---------- Aprobaciones de gastos ----------
-- Una fila por persona que tiene que aceptar la versión actual del gasto.
-- decision null = pendiente.
create type public.approval_decision as enum ('accepted', 'rejected');

create table public.expense_approvals (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  member_id uuid not null references public.group_members (id),
  group_id uuid not null references public.groups (id) on delete cascade,
  version integer not null,
  decision public.approval_decision,
  reason text check (reason is null or char_length(reason) <= 300),
  decided_at timestamptz,
  primary key (expense_id, member_id),
  check (decision is distinct from 'rejected' or char_length(btrim(coalesce(reason, ''))) >= 3)
);
create index on public.expense_approvals (member_id) where decision is null;
create index on public.expense_approvals (group_id);
alter table public.expense_approvals enable row level security;
create policy "ver aprobaciones" on public.expense_approvals for select
  using (private.is_group_member(group_id));
revoke insert, update, delete on public.expense_approvals from anon, authenticated;
create trigger t_approvals_audit after insert or update or delete on public.expense_approvals
  for each row execute function private.audit_row();

-- ---------- Liquidaciones ----------
create type public.settlement_method as enum ('efectivo', 'bizum', 'transferencia', 'tarjeta', 'otro');
alter table public.settlements
  add column method public.settlement_method not null default 'otro',
  add column settled_on date not null default current_date,
  add column voided_at timestamptz,
  add column voided_by uuid references auth.users (id) on delete set null,
  add column void_reason text check (void_reason is null or char_length(void_reason) <= 300);
alter table public.settlements add constraint settlements_note_len
  check (note is null or char_length(note) <= 300);
create index if not exists settlements_voided_by_idx on public.settlements (voided_by);
-- La auditoría de liquidaciones ya existe (t_settlements_audit).

-- ---------- Escritura solo por funciones ----------
drop policy if exists "crear gastos" on public.expenses;
drop policy if exists "editar gastos" on public.expenses;
drop policy if exists "crear pagadores" on public.expense_payers;
drop policy if exists "editar pagadores" on public.expense_payers;
drop policy if exists "borrar pagadores" on public.expense_payers;
drop policy if exists "crear repartos" on public.expense_shares;
drop policy if exists "editar repartos" on public.expense_shares;
drop policy if exists "borrar repartos" on public.expense_shares;
drop policy if exists "crear liquidaciones" on public.settlements;
revoke insert, update, delete on public.expenses, public.expense_payers, public.expense_shares,
  public.settlements from anon, authenticated;

-- =====================================================================
-- Ayudas internas
-- =====================================================================

-- Miembro activo de la persona con sesión en un grupo.
create or replace function private.my_member(gid uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.id from public.group_members m
  where m.group_id = gid and m.user_id = (select auth.uid()) and m.left_at is null;
$$;
revoke execute on function private.my_member(uuid) from public, anon;
grant execute on function private.my_member(uuid) to authenticated;

-- Saldo neto de cada miembro: pagado − le toca + liquidaciones pagadas − cobradas.
-- Solo gastos aceptados y no borrados; solo liquidaciones no anuladas.
create or replace function private.group_balances(gid uuid)
returns table (member_id uuid, paid_cents bigint, owed_cents bigint, settled_cents bigint, net_cents bigint)
language sql stable security definer set search_path = '' as $$
  with live as (
    select e.id from public.expenses e
    where e.group_id = gid and e.deleted_at is null and e.status = 'accepted'
  ),
  paid as (
    select p.member_id, sum(p.amount_cents)::bigint as v from public.expense_payers p
    where p.expense_id in (select id from live) group by p.member_id
  ),
  owed as (
    select s.member_id, sum(s.amount_cents)::bigint as v from public.expense_shares s
    where s.expense_id in (select id from live) group by s.member_id
  ),
  st as (
    select x.member_id, sum(x.v)::bigint as v from (
      select s.from_member as member_id, s.amount_cents as v from public.settlements s
       where s.group_id = gid and s.voided_at is null
      union all
      select s.to_member, -s.amount_cents from public.settlements s
       where s.group_id = gid and s.voided_at is null
    ) x group by x.member_id
  )
  select m.id,
         coalesce(paid.v, 0),
         coalesce(owed.v, 0),
         coalesce(st.v, 0),
         coalesce(paid.v, 0) - coalesce(owed.v, 0) + coalesce(st.v, 0)
  from public.group_members m
  left join paid on paid.member_id = m.id
  left join owed on owed.member_id = m.id
  left join st on st.member_id = m.id
  where m.group_id = gid;
$$;
revoke execute on function private.group_balances(uuid) from public, anon, authenticated;

-- Recalcula quién tiene que aceptar la versión actual de un gasto y su estado.
-- p_actor_member: quien acaba de crear o editar (su aceptación es implícita).
create or replace function private.refresh_approvals(p_expense uuid, p_actor_member uuid)
returns public.expense_status language plpgsql security definer set search_path = '' as $$
declare
  e public.expenses;
  g public.groups;
  pre public.expense_preapprovals;
  auto boolean;
  pending integer;
begin
  select * into e from public.expenses where id = p_expense;
  select * into g from public.groups where id = e.group_id;

  delete from public.expense_approvals where expense_id = p_expense;

  auto := g.auto_accept;
  if e.preapproval_id is not null then
    select * into pre from public.expense_preapprovals where id = e.preapproval_id;
    auto := auto or (pre.status in ('approved', 'used') and e.group_amount_cents <= pre.max_amount_cents);
  end if;

  if not auto then
    insert into public.expense_approvals (expense_id, member_id, group_id, version)
    select distinct p_expense, x.member_id, e.group_id, e.version
    from (
      select p.member_id from public.expense_payers p where p.expense_id = p_expense and p.amount_cents <> 0
      union
      select s.member_id from public.expense_shares s where s.expense_id = p_expense and s.amount_cents <> 0
    ) x
    join public.group_members m on m.id = x.member_id
    where m.user_id is not null and m.left_at is null and m.id <> p_actor_member
      and m.role <> 'observer';
    select count(*) into pending from public.expense_approvals where expense_id = p_expense;
  else
    pending := 0;
  end if;

  update public.expenses set status = case when pending = 0 then 'accepted'::public.expense_status else 'pending'::public.expense_status end
  where id = p_expense
  returning status into e.status;
  return e.status;
end;
$$;
revoke execute on function private.refresh_approvals(uuid, uuid) from public, anon, authenticated;

-- =====================================================================
-- Funciones de la API (rpc)
-- =====================================================================

-- Crea o edita un gasto. p_payers y p_shares son listas JSON:
--   [{"member_id": "...", "amount_cents": 4210, "weight": 1}, ...]
-- La app calcula el reparto con src/domain (método del mayor resto) y el servidor comprueba
-- que todo cuadra al céntimo. Devuelve el id del gasto.
create or replace function public.guardar_gasto(
  p_group uuid,
  p_description text,
  p_amount_cents bigint,
  p_payers jsonb,
  p_shares jsonb,
  p_split public.split_kind default 'equal',
  p_category text default null,
  p_spent_at date default current_date,
  p_note text default null,
  p_is_extraordinary boolean default false,
  p_preapproval uuid default null,
  p_expense uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  me uuid;
  g public.groups;
  e public.expenses;
  pre public.expense_preapprovals;
  eid uuid;
  payers_sum bigint;
  shares_sum bigint;
  bad integer;
  desc_clean text := btrim(coalesce(p_description, ''));
begin
  select * into g from public.groups where id = p_group;
  if g.id is null or not private.can_write_group(p_group) then
    raise exception 'No puedes apuntar gastos en este grupo' using errcode = '42501';
  end if;
  me := private.my_member(p_group);

  if char_length(desc_clean) not between 1 and 120 then
    raise exception 'Pon un concepto de 1 a 120 caracteres' using errcode = '22023';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  if p_amount_cents > 100000000 then
    raise exception 'El importe es demasiado alto (máximo 1.000.000)' using errcode = '22023';
  end if;
  if p_spent_at is null or p_spent_at > current_date + 1 then
    raise exception 'La fecha del gasto no puede ser futura' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payers) is distinct from 'array' or jsonb_array_length(p_payers) = 0 then
    raise exception 'Indica quién pagó' using errcode = '22023';
  end if;
  if jsonb_typeof(p_shares) is distinct from 'array' or jsonb_array_length(p_shares) = 0 then
    raise exception 'Elige al menos una persona para repartir' using errcode = '22023';
  end if;

  -- Importes enteros, no negativos, sin miembros repetidos y todos del grupo y activos.
  select count(*) into bad from (
    select x from jsonb_array_elements(p_payers) x
    union all select x from jsonb_array_elements(p_shares) x
  ) t
  where jsonb_typeof(t.x -> 'amount_cents') is distinct from 'number'
     or (t.x ->> 'amount_cents')::numeric <> trunc((t.x ->> 'amount_cents')::numeric)
     or (t.x ->> 'amount_cents')::numeric < 0
     or not exists (select 1 from public.group_members m
                    where m.id = (t.x ->> 'member_id')::uuid and m.group_id = p_group and m.left_at is null);
  if bad > 0 then
    raise exception 'Hay importes o personas no válidos en el reparto' using errcode = '22023';
  end if;
  if (select count(*) <> count(distinct x ->> 'member_id') from jsonb_array_elements(p_payers) x)
     or (select count(*) <> count(distinct x ->> 'member_id') from jsonb_array_elements(p_shares) x) then
    raise exception 'Una persona aparece dos veces en el reparto' using errcode = '22023';
  end if;

  select coalesce(sum((x ->> 'amount_cents')::bigint), 0) into payers_sum from jsonb_array_elements(p_payers) x;
  select coalesce(sum((x ->> 'amount_cents')::bigint), 0) into shares_sum from jsonb_array_elements(p_shares) x;
  if payers_sum <> p_amount_cents then
    raise exception 'Lo pagado (% céntimos) no coincide con el total (% céntimos)', payers_sum, p_amount_cents
      using errcode = '22023';
  end if;
  if shares_sum <> p_amount_cents then
    raise exception 'El reparto (% céntimos) no coincide con el total (% céntimos)', shares_sum, p_amount_cents
      using errcode = '22023';
  end if;

  -- Preaprobación: tiene que ser del grupo, estar aprobada y no estar usada por otro gasto.
  if p_preapproval is not null then
    select * into pre from public.expense_preapprovals where id = p_preapproval and group_id = p_group;
    if pre.id is null or pre.status not in ('approved', 'used') then
      raise exception 'Esa preaprobación no está aprobada' using errcode = '22023';
    end if;
    if pre.status = 'used' and not exists (
      select 1 from public.expenses x where x.preapproval_id = pre.id and x.id = p_expense) then
      raise exception 'Esa preaprobación ya se usó en otro gasto' using errcode = '22023';
    end if;
  end if;

  -- Gasto extraordinario en un grupo que exige preaprobación.
  if g.requires_approval and coalesce(p_is_extraordinary, false) and p_preapproval is null then
    raise exception 'Este grupo pide preaprobación para los gastos extraordinarios' using errcode = '22023';
  end if;

  if p_expense is null then
    insert into public.expenses (group_id, description, category, amount_cents, currency, fx_rate,
                                 group_amount_cents, split, status, is_extraordinary, spent_at, note,
                                 preapproval_id, created_by)
    values (p_group, desc_clean, nullif(btrim(p_category), ''), p_amount_cents, g.currency, 1,
            p_amount_cents, p_split, 'pending', coalesce(p_is_extraordinary, false), p_spent_at,
            nullif(btrim(p_note), ''), p_preapproval, uid)
    returning id into eid;
  else
    select * into e from public.expenses where id = p_expense and group_id = p_group for update;
    if e.id is null or e.deleted_at is not null then
      raise exception 'Ese gasto no existe' using errcode = 'P0002';
    end if;
    if e.created_by is distinct from uid and private.my_role(p_group) not in ('owner', 'admin') then
      raise exception 'Solo quien lo apuntó o un administrador puede editar este gasto' using errcode = '42501';
    end if;
    update public.expenses set
      description = desc_clean, category = nullif(btrim(p_category), ''),
      amount_cents = p_amount_cents, group_amount_cents = p_amount_cents, split = p_split,
      is_extraordinary = coalesce(p_is_extraordinary, false), spent_at = p_spent_at,
      note = nullif(btrim(p_note), ''), preapproval_id = p_preapproval, version = e.version + 1
    where id = p_expense;
    delete from public.expense_payers where expense_id = p_expense;
    delete from public.expense_shares where expense_id = p_expense;
    eid := p_expense;
  end if;

  insert into public.expense_payers (expense_id, member_id, amount_cents)
  select eid, (x ->> 'member_id')::uuid, (x ->> 'amount_cents')::bigint
  from jsonb_array_elements(p_payers) x where (x ->> 'amount_cents')::bigint > 0;

  insert into public.expense_shares (expense_id, member_id, amount_cents, weight)
  select eid, (x ->> 'member_id')::uuid, (x ->> 'amount_cents')::bigint, (x ->> 'weight')::integer
  from jsonb_array_elements(p_shares) x;

  if p_preapproval is not null then
    update public.expense_preapprovals set status = 'used' where id = p_preapproval;
  end if;

  perform private.refresh_approvals(eid, me);
  return eid;
end;
$$;

-- Aceptar o rechazar (con motivo) un gasto en el que participo.
create or replace function public.decidir_gasto(p_expense uuid, p_accept boolean, p_reason text default null)
returns public.expense_status language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  e public.expenses;
  me uuid;
  reason_clean text := nullif(btrim(coalesce(p_reason, '')), '');
  new_status public.expense_status;
begin
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or e.deleted_at is not null or not private.is_group_member(e.group_id) then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;
  me := private.my_member(e.group_id);
  if not exists (select 1 from public.expense_approvals a where a.expense_id = p_expense and a.member_id = me) then
    raise exception 'No tienes que aprobar este gasto' using errcode = '42501';
  end if;
  if not coalesce(p_accept, false) and char_length(coalesce(reason_clean, '')) < 3 then
    raise exception 'Explica por qué lo rechazas' using errcode = '22023';
  end if;

  update public.expense_approvals
     set decision = case when p_accept then 'accepted'::public.approval_decision else 'rejected' end,
         reason = reason_clean, decided_at = now()
   where expense_id = p_expense and member_id = me;

  new_status := case
    when exists (select 1 from public.expense_approvals a where a.expense_id = p_expense and a.decision = 'rejected')
      then 'rejected'
    when exists (select 1 from public.expense_approvals a where a.expense_id = p_expense and a.decision is null)
      then 'pending'
    else 'accepted' end;
  update public.expenses set status = new_status where id = p_expense;
  return new_status;
end;
$$;

-- Borrado lógico: quien lo apuntó o un admin. El gasto deja de contar pero queda en el historial.
create or replace function public.borrar_gasto(p_expense uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  e public.expenses;
begin
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or e.deleted_at is not null or not private.is_group_member(e.group_id) then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;
  if not private.can_write_group(e.group_id)
     or (e.created_by is distinct from uid and private.my_role(e.group_id) not in ('owner', 'admin')) then
    raise exception 'Solo quien lo apuntó o un administrador puede borrar este gasto' using errcode = '42501';
  end if;
  update public.expenses
     set deleted_at = now(), deleted_by = uid, deleted_reason = nullif(btrim(coalesce(p_reason, '')), '')
   where id = p_expense;
  if e.preapproval_id is not null then
    update public.expense_preapprovals set status = 'approved' where id = e.preapproval_id and status = 'used';
  end if;
end;
$$;

-- Saldos del grupo (solo gastos aceptados). Visible para cualquier miembro, también observadores.
create or replace function public.saldos_grupo(p_group uuid)
returns table (member_id uuid, paid_cents bigint, owed_cents bigint, settled_cents bigint, net_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_group_member(p_group) then
    raise exception 'No perteneces a este grupo' using errcode = '42501';
  end if;
  return query select * from private.group_balances(p_group);
end;
$$;

-- Registrar un pago entre dos miembros para saldar deudas.
-- Nunca más de lo que debe quien paga ni de lo que le deben a quien cobra.
create or replace function public.registrar_liquidacion(
  p_group uuid,
  p_from uuid,
  p_to uuid,
  p_amount_cents bigint,
  p_method public.settlement_method default 'otro',
  p_settled_on date default current_date,
  p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  me uuid;
  debt bigint;
  credit bigint;
  sid uuid;
begin
  if not private.can_write_group(p_group) then
    raise exception 'No puedes registrar pagos en este grupo' using errcode = '42501';
  end if;
  me := private.my_member(p_group);
  if p_from is null or p_to is null or p_from = p_to then
    raise exception 'Elige quién paga y quién cobra' using errcode = '22023';
  end if;
  if me not in (p_from, p_to) and private.my_role(p_group) not in ('owner', 'admin') then
    raise exception 'Solo quien paga, quien cobra o un administrador puede registrar este pago' using errcode = '42501';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  if p_settled_on is null or p_settled_on > current_date + 1 then
    raise exception 'La fecha del pago no puede ser futura' using errcode = '22023';
  end if;

  -- Bloqueo del grupo para que dos pagos a la vez no superen la deuda.
  perform 1 from public.groups where id = p_group for update;
  select -b.net_cents into debt from private.group_balances(p_group) b where b.member_id = p_from;
  select b.net_cents into credit from private.group_balances(p_group) b where b.member_id = p_to;
  if debt is null or credit is null then
    raise exception 'Esa persona no pertenece al grupo' using errcode = '23514';
  end if;
  if p_amount_cents > least(debt, credit) then
    raise exception 'El pago (% céntimos) es mayor que la deuda pendiente (% céntimos)',
      p_amount_cents, greatest(least(debt, credit), 0) using errcode = '22023';
  end if;

  insert into public.settlements (group_id, from_member, to_member, amount_cents, method, settled_on, note, created_by)
  values (p_group, p_from, p_to, p_amount_cents, p_method, p_settled_on, nullif(btrim(coalesce(p_note, '')), ''), uid)
  returning id into sid;
  return sid;
end;
$$;

-- Anular (deshacer) una liquidación: queda en el historial marcada como anulada.
create or replace function public.anular_liquidacion(p_settlement uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  s public.settlements;
  me uuid;
begin
  select * into s from public.settlements where id = p_settlement for update;
  if s.id is null or s.voided_at is not null or not private.is_group_member(s.group_id) then
    raise exception 'Ese pago no existe' using errcode = 'P0002';
  end if;
  me := private.my_member(s.group_id);
  if not private.can_write_group(s.group_id)
     or (s.created_by is distinct from uid and me not in (s.from_member, s.to_member)
         and private.my_role(s.group_id) not in ('owner', 'admin')) then
    raise exception 'No puedes anular este pago' using errcode = '42501';
  end if;
  update public.settlements
     set voided_at = now(), voided_by = uid, void_reason = nullif(btrim(coalesce(p_reason, '')), '')
   where id = p_settlement;
end;
$$;

-- Pedir permiso antes de un gasto (p. ej. extraescolares en coparentalidad).
create or replace function public.pedir_preaprobacion(
  p_group uuid, p_description text, p_max_amount_cents bigint,
  p_category text default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  me uuid;
  pid uuid;
  desc_clean text := btrim(coalesce(p_description, ''));
begin
  if not private.can_write_group(p_group) then
    raise exception 'No puedes pedir preaprobaciones en este grupo' using errcode = '42501';
  end if;
  me := private.my_member(p_group);
  if char_length(desc_clean) not between 1 and 120 then
    raise exception 'Pon un concepto de 1 a 120 caracteres' using errcode = '22023';
  end if;
  if p_max_amount_cents is null or p_max_amount_cents <= 0 or p_max_amount_cents > 100000000 then
    raise exception 'Indica un importe máximo válido' using errcode = '22023';
  end if;
  insert into public.expense_preapprovals (group_id, requested_by_member, description, category, max_amount_cents, note)
  values (p_group, me, desc_clean, nullif(btrim(coalesce(p_category, '')), ''), p_max_amount_cents,
          nullif(btrim(coalesce(p_note, '')), ''))
  returning id into pid;
  return pid;
end;
$$;

-- Aprobar o rechazar (con motivo) una preaprobación pedida por otra persona.
-- Quien la pide puede cancelarla mientras esté pendiente (p_accept = null).
create or replace function public.decidir_preaprobacion(p_preapproval uuid, p_accept boolean, p_reason text default null)
returns public.preapproval_status language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  pre public.expense_preapprovals;
  me uuid;
  reason_clean text := nullif(btrim(coalesce(p_reason, '')), '');
  new_status public.preapproval_status;
begin
  select * into pre from public.expense_preapprovals where id = p_preapproval for update;
  if pre.id is null or not private.is_group_member(pre.group_id) then
    raise exception 'Esa preaprobación no existe' using errcode = 'P0002';
  end if;
  if pre.status <> 'pending' then
    raise exception 'Esa preaprobación ya está decidida' using errcode = '22023';
  end if;
  me := private.my_member(pre.group_id);
  if not private.can_write_group(pre.group_id) then
    raise exception 'No puedes decidir en este grupo' using errcode = '42501';
  end if;

  if p_accept is null then
    if me <> pre.requested_by_member then
      raise exception 'Solo quien la pidió puede cancelarla' using errcode = '42501';
    end if;
    new_status := 'cancelled';
  else
    if me = pre.requested_by_member then
      raise exception 'No puedes aprobar tu propia petición' using errcode = '42501';
    end if;
    if not p_accept and char_length(coalesce(reason_clean, '')) < 3 then
      raise exception 'Explica por qué la rechazas' using errcode = '22023';
    end if;
    new_status := case when p_accept then 'approved' else 'rejected' end;
  end if;

  update public.expense_preapprovals
     set status = new_status, decided_by_member = me, decision_reason = reason_clean, decided_at = now()
   where id = p_preapproval;
  return new_status;
end;
$$;

-- Porcentaje acordado por persona (p. ej. 60/40 en coparentalidad). Solo admins.
-- p_values: {"<member_id>": 6000, ...} en puntos básicos; deben sumar 10000. {} lo quita.
create or replace function public.fijar_porcentajes(p_group uuid, p_values jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  total bigint;
  bad integer;
begin
  perform private.require_uid();
  if not private.is_group_admin(p_group) or not private.can_write_group(p_group) then
    raise exception 'Solo un administrador puede fijar el reparto acordado' using errcode = '42501';
  end if;
  if jsonb_typeof(p_values) is distinct from 'object' then
    raise exception 'Formato de porcentajes no válido' using errcode = '22023';
  end if;
  if p_values = '{}'::jsonb then
    update public.group_members set default_basis_points = null where group_id = p_group;
    return;
  end if;
  select count(*) into bad from jsonb_each(p_values) v
   where jsonb_typeof(v.value) <> 'number' or (v.value)::text !~ '^\d+$' or (v.value)::text::bigint > 10000
      or not exists (select 1 from public.group_members m
                     where m.id = v.key::uuid and m.group_id = p_group and m.left_at is null);
  if bad > 0 then
    raise exception 'Hay porcentajes o personas no válidos' using errcode = '22023';
  end if;
  select sum((v.value)::text::bigint) into total from jsonb_each(p_values) v;
  if total <> 10000 then
    raise exception 'Los porcentajes deben sumar 100 %% (ahora suman %)', round(total / 100.0, 2) using errcode = '22023';
  end if;
  update public.group_members m
     set default_basis_points = coalesce((p_values ->> m.id::text)::integer, 0)
   where m.group_id = p_group and m.left_at is null;
end;
$$;

-- ---------- Permisos de las funciones ----------
revoke execute on function public.guardar_gasto(uuid, text, bigint, jsonb, jsonb, public.split_kind, text, date, text, boolean, uuid, uuid) from public, anon;
revoke execute on function public.decidir_gasto(uuid, boolean, text) from public, anon;
revoke execute on function public.borrar_gasto(uuid, text) from public, anon;
revoke execute on function public.saldos_grupo(uuid) from public, anon;
revoke execute on function public.registrar_liquidacion(uuid, uuid, uuid, bigint, public.settlement_method, date, text) from public, anon;
revoke execute on function public.anular_liquidacion(uuid, text) from public, anon;
revoke execute on function public.pedir_preaprobacion(uuid, text, bigint, text, text) from public, anon;
revoke execute on function public.decidir_preaprobacion(uuid, boolean, text) from public, anon;
revoke execute on function public.fijar_porcentajes(uuid, jsonb) from public, anon;

grant execute on function public.guardar_gasto(uuid, text, bigint, jsonb, jsonb, public.split_kind, text, date, text, boolean, uuid, uuid) to authenticated;
grant execute on function public.decidir_gasto(uuid, boolean, text) to authenticated;
grant execute on function public.borrar_gasto(uuid, text) to authenticated;
grant execute on function public.saldos_grupo(uuid) to authenticated;
grant execute on function public.registrar_liquidacion(uuid, uuid, uuid, bigint, public.settlement_method, date, text) to authenticated;
grant execute on function public.anular_liquidacion(uuid, text) to authenticated;
grant execute on function public.pedir_preaprobacion(uuid, text, bigint, text, text) to authenticated;
grant execute on function public.decidir_preaprobacion(uuid, boolean, text) to authenticated;
grant execute on function public.fijar_porcentajes(uuid, jsonb) to authenticated;
