-- =====================================================================
-- easycounts · Fase 0 (prompt «mejor app global»): gastos recurrentes básicos.
--
-- Una regla recurrente (alquiler, internet, la cuota del gimnasio del niño…) apunta un gasto
-- cada semana, mes o año. Reglas:
-- 1. El gasto generado entra PENDIENTE como cualquier otro: quien creó la regla lo acepta
--    implícitamente (ya dio su conformidad al crearla); los demás tienen que aceptarlo.
--    El silencio nunca es aceptación. Si el grupo tiene "aceptar automáticamente", cuenta al momento.
-- 2. Reparto igual entre las personas elegidas, al céntimo (método del mayor resto).
-- 3. Se generan al abrir el grupo (cualquier miembro con escritura lo dispara), nunca con fecha
--    futura, como mucho 12 de golpe por regla y nunca dos veces la misma fecha.
-- 4. Pausar o borrar una regla no toca los gastos ya apuntados.
-- Todo se escribe con funciones; la tabla es de solo lectura para la app.
-- =====================================================================

create type public.recurrence as enum ('weekly', 'monthly', 'yearly');

create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 120),
  category text check (category is null or char_length(category) between 1 and 40),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 100000000),
  payer_member uuid not null references public.group_members (id),
  members uuid[] not null check (cardinality(members) between 1 and 50),
  frequency public.recurrence not null,
  -- Fecha de la primera vez; las siguientes se calculan desde aquí (31 ene → 28 feb → 31 mar).
  anchor_on date not null,
  generated_count integer not null default 0 check (generated_count >= 0),
  next_on date not null,
  active boolean not null default true,
  created_by uuid not null references auth.users (id),
  client_key uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.recurring_expenses (group_id) where deleted_at is null;
create index on public.recurring_expenses (payer_member);
create index on public.recurring_expenses (created_by);
create unique index recurring_expenses_client_key on public.recurring_expenses (created_by, client_key)
  where client_key is not null;

alter table public.recurring_expenses enable row level security;
create policy "recurrentes: ver las de mis grupos" on public.recurring_expenses
  for select to authenticated using (private.is_group_member(group_id));
grant select on public.recurring_expenses to authenticated;

alter table public.expenses add column recurring_id uuid references public.recurring_expenses (id) on delete set null;
create unique index expenses_recurring_once on public.expenses (recurring_id, spent_at)
  where recurring_id is not null and deleted_at is null;

-- Fecha de la ocurrencia n (0 = la primera) de una regla.
create or replace function private.recurring_date(p_anchor date, p_freq public.recurrence, p_n integer)
returns date language sql immutable set search_path = '' as $$
  select (p_anchor + case p_freq
    when 'weekly' then make_interval(days => 7 * p_n)
    when 'monthly' then make_interval(months => p_n)
    else make_interval(years => p_n) end)::date;
$$;
revoke execute on function private.recurring_date(date, public.recurrence, integer) from public, anon, authenticated;

-- Crea o edita una regla. Editar solo afecta a lo que se genere a partir de ahora.
create or replace function public.guardar_recurrente(
  p_group uuid,
  p_description text,
  p_amount_cents bigint,
  p_payer uuid,
  p_members uuid[],
  p_frequency public.recurrence,
  p_start_on date,
  p_category text default null,
  p_id uuid default null,
  p_client_key uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  r public.recurring_expenses;
  rid uuid;
  desc_clean text := btrim(coalesce(p_description, ''));
  bad integer;
begin
  if not private.can_write_group(p_group) then
    raise exception 'No puedes apuntar gastos en este grupo' using errcode = '42501';
  end if;

  if p_id is null and p_client_key is not null then
    select x.id into rid from public.recurring_expenses x where x.created_by = uid and x.client_key = p_client_key;
    if rid is not null then
      return rid;
    end if;
  end if;

  if char_length(desc_clean) not between 1 and 120 then
    raise exception 'Pon un concepto de 1 a 120 caracteres' using errcode = '22023';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  if p_amount_cents > 100000000 then
    raise exception 'El importe es demasiado alto (máximo 1.000.000)' using errcode = '22023';
  end if;
  if p_frequency is null or p_start_on is null then
    raise exception 'Indica cada cuánto y desde cuándo' using errcode = '22023';
  end if;
  if p_start_on < current_date - 366 then
    raise exception 'La fecha de inicio no puede ser de hace más de un año' using errcode = '22023';
  end if;
  if p_members is null or cardinality(p_members) = 0 then
    raise exception 'Elige al menos una persona para repartir' using errcode = '22023';
  end if;
  if cardinality(p_members) <> (select count(distinct m) from unnest(p_members) m) then
    raise exception 'Una persona aparece dos veces en el reparto' using errcode = '22023';
  end if;
  select count(*) into bad from unnest(p_members || p_payer) x
  where not exists (select 1 from public.group_members m
                    where m.id = x and m.group_id = p_group and m.left_at is null);
  if bad > 0 or p_payer is null then
    raise exception 'Hay personas que no son del grupo' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.recurring_expenses (group_id, description, category, amount_cents, payer_member,
                                           members, frequency, anchor_on, next_on, created_by, client_key)
    values (p_group, desc_clean, nullif(btrim(p_category), ''), p_amount_cents, p_payer, p_members,
            p_frequency, p_start_on, p_start_on, uid, p_client_key)
    returning id into rid;
  else
    select * into r from public.recurring_expenses where id = p_id and group_id = p_group for update;
    if r.id is null or r.deleted_at is not null then
      raise exception 'Esa regla no existe' using errcode = 'P0002';
    end if;
    if r.created_by is distinct from uid and private.my_role(p_group) not in ('owner', 'admin') then
      raise exception 'Solo quien la creó o un administrador puede cambiarla' using errcode = '42501';
    end if;
    -- Si cambian la frecuencia o el inicio, la cuenta vuelve a empezar desde la nueva fecha,
    -- que no puede caer en algo ya apuntado.
    if p_frequency <> r.frequency or p_start_on <> r.anchor_on then
      if r.generated_count > 0 and p_start_on <= r.next_on - 1
         and exists (select 1 from public.expenses e where e.recurring_id = r.id and e.spent_at >= p_start_on
                     and e.deleted_at is null) then
        raise exception 'La nueva fecha de inicio pisa gastos ya apuntados' using errcode = '22023';
      end if;
      update public.recurring_expenses set anchor_on = p_start_on, next_on = p_start_on, generated_count = 0,
        frequency = p_frequency where id = p_id;
    end if;
    update public.recurring_expenses set description = desc_clean, category = nullif(btrim(p_category), ''),
      amount_cents = p_amount_cents, payer_member = p_payer, members = p_members, updated_at = now()
    where id = p_id;
    rid := p_id;
  end if;
  return rid;
end;
$$;

-- Pausa o reanuda. Al reanudar no se recuperan las fechas que pasaron en pausa.
create or replace function public.pausar_recurrente(p_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  r public.recurring_expenses;
  n integer;
begin
  select * into r from public.recurring_expenses where id = p_id for update;
  if r.id is null or r.deleted_at is not null or not private.can_write_group(r.group_id) then
    raise exception 'Esa regla no existe' using errcode = 'P0002';
  end if;
  if r.created_by is distinct from uid and private.my_role(r.group_id) not in ('owner', 'admin') then
    raise exception 'Solo quien la creó o un administrador puede cambiarla' using errcode = '42501';
  end if;
  if p_active and not r.active then
    n := r.generated_count;
    while private.recurring_date(r.anchor_on, r.frequency, n) < current_date loop
      n := n + 1;
    end loop;
    update public.recurring_expenses set active = true, generated_count = n,
      next_on = private.recurring_date(r.anchor_on, r.frequency, n), updated_at = now() where id = p_id;
  elsif not p_active then
    update public.recurring_expenses set active = false, updated_at = now() where id = p_id;
  end if;
end;
$$;

-- Borra la regla (lógico). Los gastos ya apuntados se quedan.
create or replace function public.borrar_recurrente(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  r public.recurring_expenses;
begin
  select * into r from public.recurring_expenses where id = p_id for update;
  if r.id is null or r.deleted_at is not null or not private.can_write_group(r.group_id) then
    raise exception 'Esa regla no existe' using errcode = 'P0002';
  end if;
  if r.created_by is distinct from uid and private.my_role(r.group_id) not in ('owner', 'admin') then
    raise exception 'Solo quien la creó o un administrador puede borrarla' using errcode = '42501';
  end if;
  update public.recurring_expenses set active = false, deleted_at = now(), updated_at = now() where id = p_id;
end;
$$;

-- Apunta los gastos que tocan hasta hoy. Devuelve cuántos ha creado. Seguro ante llamadas
-- simultáneas: cada regla se bloquea mientras se procesa.
create or replace function public.generar_recurrentes(p_group uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r public.recurring_expenses;
  creator uuid;
  live uuid[];
  n integer;
  made integer := 0;
  per_rule integer;
  d date;
  eid uuid;
  base bigint;
  extra integer;
  g public.groups;
begin
  perform private.require_uid();
  select * into g from public.groups where id = p_group;
  if g.id is null or g.archived_at is not null or not private.can_write_group(p_group) then
    return 0;
  end if;

  for r in
    select * from public.recurring_expenses
    where group_id = p_group and active and deleted_at is null and next_on <= current_date
    order by id
    for update skip locked
  loop
    select m.id into creator from public.group_members m
    where m.group_id = p_group and m.user_id = r.created_by and m.left_at is null;
    -- Personas del reparto que siguen en el grupo, en orden estable.
    select array_agg(x order by x) into live from unnest(r.members) x
    where exists (select 1 from public.group_members m where m.id = x and m.left_at is null);
    if creator is null or live is null
       or not exists (select 1 from public.group_members m where m.id = r.payer_member and m.left_at is null) then
      update public.recurring_expenses set active = false, updated_at = now() where id = r.id;
      continue;
    end if;

    n := r.generated_count;
    per_rule := 0;
    d := private.recurring_date(r.anchor_on, r.frequency, n);
    while d <= current_date and per_rule < 12 loop
      if not exists (select 1 from public.expenses e where e.recurring_id = r.id and e.spent_at = d
                     and e.deleted_at is null) then
        insert into public.expenses (group_id, description, category, amount_cents, currency, fx_rate,
                                     group_amount_cents, split, status, spent_at, created_by, recurring_id)
        values (p_group, r.description, r.category, r.amount_cents, g.currency, 1, r.amount_cents,
                'equal', 'pending', d, r.created_by, r.id)
        returning id into eid;
        insert into public.expense_payers (expense_id, member_id, amount_cents)
        values (eid, r.payer_member, r.amount_cents);
        base := r.amount_cents / cardinality(live);
        extra := (r.amount_cents % cardinality(live))::integer;
        insert into public.expense_shares (expense_id, member_id, amount_cents, weight)
        select eid, x, base + case when i <= extra then 1 else 0 end, 1
        from unnest(live) with ordinality as u(x, i);
        perform private.refresh_approvals(eid, creator);
        made := made + 1;
      end if;
      n := n + 1;
      per_rule := per_rule + 1;
      d := private.recurring_date(r.anchor_on, r.frequency, n);
    end loop;
    update public.recurring_expenses set generated_count = n, next_on = d, updated_at = now() where id = r.id;
  end loop;
  return made;
end;
$$;

revoke execute on function public.guardar_recurrente(uuid, text, bigint, uuid, uuid[], public.recurrence, date, text, uuid, uuid) from public, anon;
revoke execute on function public.pausar_recurrente(uuid, boolean) from public, anon;
revoke execute on function public.borrar_recurrente(uuid) from public, anon;
revoke execute on function public.generar_recurrentes(uuid) from public, anon;
grant execute on function public.guardar_recurrente(uuid, text, bigint, uuid, uuid[], public.recurrence, date, text, uuid, uuid) to authenticated;
grant execute on function public.pausar_recurrente(uuid, boolean) to authenticated;
grant execute on function public.borrar_recurrente(uuid) to authenticated;
grant execute on function public.generar_recurrentes(uuid) to authenticated;
