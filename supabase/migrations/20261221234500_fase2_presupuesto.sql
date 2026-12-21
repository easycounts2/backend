-- =====================================================================
-- EasyCounts · Fase 2 del prompt: porcentaje por categoría o hijo, presupuesto mensual y cierre.
--
-- 1. Hijos del grupo (coparentalidad): una lista corta de nombres; cada gasto puede llevar uno.
-- 2. Reparto pactado por categoría y/o hijo (p. ej. «Salud de Lucas: 70/30»). La app lo propone
--    al apuntar; el gasto se guarda con sus importes como siempre (el servidor comprueba que cuadran).
-- 3. Presupuesto mensual del grupo, total o por categoría.
-- 4. Cierre de mes «cuentas claras»: foto del mes (totales por categoría, hijo y persona, y saldos
--    en ese momento) con su huella SHA-256, para poder comprobar después que nadie la cambió.
-- Todo se escribe con funciones; las tablas son de solo lectura para la app.
-- =====================================================================

-- ---------- Hijos ----------
create table public.group_children (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index group_children_name on public.group_children (group_id, lower(btrim(name))) where archived_at is null;
alter table public.group_children enable row level security;
create policy "ver hijos" on public.group_children for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.group_children from anon, authenticated;
create trigger t_children_audit after insert or update or delete on public.group_children
  for each row execute function private.audit_row();

alter table public.expenses add column child_id uuid references public.group_children (id) on delete set null;

-- ---------- Reparto pactado por categoría y/o hijo ----------
create table public.split_presets (
  group_id uuid not null references public.groups (id) on delete cascade,
  category text check (category is null or char_length(category) between 1 and 40),
  child_id uuid references public.group_children (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  basis_points integer not null check (basis_points between 0 and 10000),
  updated_at timestamptz not null default now(),
  check (category is not null or child_id is not null)
);
create unique index split_presets_key on public.split_presets
  (group_id, coalesce(category, ''), coalesce(child_id, '00000000-0000-0000-0000-000000000000'::uuid), member_id);
alter table public.split_presets enable row level security;
create policy "ver repartos pactados" on public.split_presets for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.split_presets from anon, authenticated;
create trigger t_presets_audit after insert or update or delete on public.split_presets
  for each row execute function private.audit_row();

-- ---------- Presupuesto mensual ----------
create table public.group_budgets (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  category text check (category is null or char_length(category) between 1 and 40),
  amount_cents bigint not null check (amount_cents > 0),
  updated_at timestamptz not null default now()
);
create unique index group_budgets_key on public.group_budgets (group_id, coalesce(category, ''));
alter table public.group_budgets enable row level security;
create policy "ver presupuestos" on public.group_budgets for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.group_budgets from anon, authenticated;
create trigger t_budgets_audit after insert or update or delete on public.group_budgets
  for each row execute function private.audit_row();

-- ---------- Cierres de mes ----------
create table public.month_closings (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  closed_by uuid references auth.users (id) on delete set null,
  closed_at timestamptz not null default now(),
  snapshot jsonb not null,
  hash text not null,
  unique (group_id, month)
);
alter table public.month_closings enable row level security;
create policy "ver cierres" on public.month_closings for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.month_closings from anon, authenticated;

-- =====================================================================
-- API
-- =====================================================================

create or replace function public.guardar_hijo(p_group uuid, p_name text, p_child uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  n text := btrim(coalesce(p_name, ''));
  cid uuid;
begin
  if not private.is_group_admin(p_group) or not private.can_write_group(p_group) then
    raise exception 'Solo quien administra el grupo puede cambiar la lista' using errcode = '42501';
  end if;
  if char_length(n) not between 1 and 40 then
    raise exception 'Escribe un nombre de hasta 40 caracteres' using errcode = '22023';
  end if;
  if p_child is null then
    insert into public.group_children (group_id, name) values (p_group, n) returning id into cid;
  else
    update public.group_children set name = n where id = p_child and group_id = p_group returning id into cid;
    if cid is null then raise exception 'No existe' using errcode = 'P0002'; end if;
  end if;
  return cid;
exception when unique_violation then
  raise exception 'Ya hay alguien con ese nombre en el grupo' using errcode = '23505';
end;
$$;

-- Quitar de la lista sin borrar: los gastos que ya lo llevan lo conservan.
create or replace function public.archivar_hijo(p_child uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  gid uuid;
begin
  select group_id into gid from public.group_children where id = p_child;
  if gid is null or not private.is_group_admin(gid) then
    raise exception 'Solo quien administra el grupo puede cambiar la lista' using errcode = '42501';
  end if;
  update public.group_children set archived_at = now() where id = p_child and archived_at is null;
end;
$$;

-- Asignar (o quitar con null) el hijo de un gasto: quien lo apuntó o un admin.
create or replace function public.asignar_hijo(p_expense uuid, p_child uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  e public.expenses;
begin
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or e.deleted_at is not null or not private.can_write_group(e.group_id) then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;
  if e.created_by is distinct from uid and private.my_role(e.group_id) not in ('owner', 'admin') then
    raise exception 'Solo quien lo apuntó o un admin' using errcode = '42501';
  end if;
  if p_child is not null and not exists (
    select 1 from public.group_children c where c.id = p_child and c.group_id = e.group_id and c.archived_at is null
  ) then
    raise exception 'No existe en este grupo' using errcode = 'P0002';
  end if;
  update public.expenses set child_id = p_child where id = p_expense;
end;
$$;

-- Reparto pactado para una categoría y/o un hijo. p_values = {"member_id": puntos básicos}; {} lo quita.
create or replace function public.fijar_reparto_pactado(
  p_group uuid, p_category text, p_child uuid, p_values jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  cat text := nullif(btrim(coalesce(p_category, '')), '');
  total bigint;
  bad integer;
begin
  if not private.is_group_admin(p_group) or not private.can_write_group(p_group) then
    raise exception 'Solo un administrador puede fijar el reparto acordado' using errcode = '42501';
  end if;
  if cat is null and p_child is null then
    raise exception 'Elige una categoría o un hijo (el reparto general está en Ajustes)' using errcode = '22023';
  end if;
  if p_child is not null and not exists (
    select 1 from public.group_children c where c.id = p_child and c.group_id = p_group
  ) then
    raise exception 'No existe en este grupo' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_values) is distinct from 'object' then
    raise exception 'Formato de porcentajes no válido' using errcode = '22023';
  end if;

  delete from public.split_presets s
   where s.group_id = p_group and s.category is not distinct from cat and s.child_id is not distinct from p_child;
  if p_values = '{}'::jsonb then return; end if;

  select count(*) into bad from jsonb_each(p_values) v
   where jsonb_typeof(v.value) <> 'number' or (v.value)::text !~ '^\d+$' or (v.value)::text::bigint > 10000
      or not exists (select 1 from public.group_members m
                     where m.id::text = v.key and m.group_id = p_group and m.left_at is null);
  if bad > 0 then
    raise exception 'Hay porcentajes o personas no válidos' using errcode = '22023';
  end if;
  select sum((v.value)::text::bigint) into total from jsonb_each(p_values) v;
  if total <> 10000 then
    raise exception 'Los porcentajes deben sumar 100 %% (ahora suman %)', round(total / 100.0, 2) using errcode = '22023';
  end if;
  insert into public.split_presets (group_id, category, child_id, member_id, basis_points)
  select p_group, cat, p_child, v.key::uuid, (v.value)::text::integer from jsonb_each(p_values) v;
end;
$$;

-- Presupuesto mensual (total si p_category es null). p_amount null lo quita.
create or replace function public.fijar_presupuesto(p_group uuid, p_category text, p_amount_cents bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  cat text := nullif(btrim(coalesce(p_category, '')), '');
begin
  if not private.is_group_admin(p_group) or not private.can_write_group(p_group) then
    raise exception 'Solo quien administra el grupo puede fijar presupuestos' using errcode = '42501';
  end if;
  if p_amount_cents is null then
    delete from public.group_budgets where group_id = p_group and category is not distinct from cat;
    return;
  end if;
  if p_amount_cents <= 0 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  insert into public.group_budgets (group_id, category, amount_cents) values (p_group, cat, p_amount_cents)
  on conflict (group_id, coalesce(category, '')) do update set amount_cents = excluded.amount_cents, updated_at = now();
end;
$$;

-- Foto de un mes ya terminado (solo gastos aceptados; los pendientes y en disputa se cuentan aparte).
create or replace function private.month_snapshot(p_group uuid, p_month date)
returns jsonb language sql stable security definer set search_path = '' as $$
  with g as (select * from public.groups where id = p_group),
  live as (
    select e.* from public.expenses e
    where e.group_id = p_group and e.deleted_at is null
      and e.spent_at >= p_month and e.spent_at < (p_month + interval '1 month')::date
  ),
  ok as (select * from live where status = 'accepted')
  select jsonb_build_object(
    'month', to_char(p_month, 'YYYY-MM'),
    'currency', (select currency from g),
    'expenses', (select count(*) from ok),
    'total_cents', coalesce((select sum(group_amount_cents) from ok), 0),
    'pending', (select count(*) from live where status = 'pending'),
    'disputed', (select count(*) from live where status = 'disputed'),
    'by_category', coalesce((select jsonb_object_agg(k, v) from (
        select coalesce(category, 'otros') k, sum(group_amount_cents) v from ok group by 1 order by 1) x), '{}'::jsonb),
    'by_child', coalesce((select jsonb_object_agg(k, v) from (
        select c.name k, sum(o.group_amount_cents) v from ok o join public.group_children c on c.id = o.child_id
        group by 1 order by 1) x), '{}'::jsonb),
    'by_member', coalesce((select jsonb_object_agg(m.display_name, jsonb_build_object(
          'paid', coalesce((select sum(p.amount_cents) from public.expense_payers p where p.member_id = m.id
                            and p.expense_id in (select id from ok)), 0),
          'owed', coalesce((select sum(s.amount_cents) from public.expense_shares s where s.member_id = m.id
                            and s.expense_id in (select id from ok)), 0)))
        from public.group_members m where m.group_id = p_group), '{}'::jsonb),
    'balances_at_close', coalesce((select jsonb_object_agg(m.display_name, b.net_cents)
        from private.group_balances(p_group) b join public.group_members m on m.id = b.member_id), '{}'::jsonb)
  );
$$;
revoke execute on function private.month_snapshot(uuid, date) from public, anon, authenticated;

-- Cerrar un mes ya terminado. Cualquiera que decide en el grupo; una sola vez por mes.
create or replace function public.cerrar_mes(p_group uuid, p_month date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  m date := date_trunc('month', p_month)::date;
  snap jsonb;
  cid uuid;
begin
  if not private.can_write_group(p_group) then
    raise exception 'No puedes cerrar meses en este grupo' using errcode = '42501';
  end if;
  if m >= date_trunc('month', current_date)::date then
    raise exception 'Solo se pueden cerrar meses ya terminados' using errcode = '22023';
  end if;
  if exists (select 1 from public.month_closings where group_id = p_group and month = m) then
    raise exception 'Ese mes ya está cerrado' using errcode = '23505';
  end if;
  snap := private.month_snapshot(p_group, m);
  insert into public.month_closings (group_id, month, closed_by, snapshot, hash)
  values (p_group, m, uid, snap, encode(sha256(convert_to(snap::text, 'UTF8')), 'hex'))
  returning id into cid;
  return cid;
end;
$$;

-- Comprobar que la foto guardada sigue intacta (su huella coincide).
create or replace function public.verificar_cierre(p_closing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select c.hash = encode(sha256(convert_to(c.snapshot::text, 'UTF8')), 'hex')
  from public.month_closings c
  where c.id = p_closing and private.is_group_member(c.group_id);
$$;

revoke execute on function public.guardar_hijo(uuid, text, uuid) from public, anon;
revoke execute on function public.archivar_hijo(uuid) from public, anon;
revoke execute on function public.asignar_hijo(uuid, uuid) from public, anon;
revoke execute on function public.fijar_reparto_pactado(uuid, text, uuid, jsonb) from public, anon;
revoke execute on function public.fijar_presupuesto(uuid, text, bigint) from public, anon;
revoke execute on function public.cerrar_mes(uuid, date) from public, anon;
revoke execute on function public.verificar_cierre(uuid) from public, anon;
grant execute on function public.guardar_hijo(uuid, text, uuid) to authenticated;
grant execute on function public.archivar_hijo(uuid) to authenticated;
grant execute on function public.asignar_hijo(uuid, uuid) to authenticated;
grant execute on function public.fijar_reparto_pactado(uuid, text, uuid, jsonb) to authenticated;
grant execute on function public.fijar_presupuesto(uuid, text, bigint) to authenticated;
grant execute on function public.cerrar_mes(uuid, date) to authenticated;
grant execute on function public.verificar_cierre(uuid) to authenticated;
