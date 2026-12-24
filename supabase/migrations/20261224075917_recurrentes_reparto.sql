-- =====================================================================
-- easycounts · Gastos recurrentes con reparto y recibo que se puede quitar.
--
-- 1. Un recurrente puede repartirse por porcentajes (70/30), no solo a partes iguales. Si alguien deja el
--    grupo, su parte se reparte entre los demás en la misma proporción, y como siempre lo tienen que aceptar.
-- 2. Quien creó un recurrente no podía borrar su cuenta: la regla lo impedía. Ahora la regla se queda sin autor
--    y se para, igual que cuando alguien sale del grupo.
-- 3. Un recibo subido por error se puede quitar mientras nadie más haya decidido. Después es parte de lo que se
--    aceptó: se puede cambiar, y queda en el historial, pero no quitar.
--
-- Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================

alter table public.recurring_expenses add column weights integer[]
  check (weights is null or (cardinality(weights) = cardinality(members) and 0 < all (weights)));
comment on column public.recurring_expenses.weights is
  'Puntos básicos de cada persona de members, en el mismo orden. Null: a partes iguales.';

alter table public.recurring_expenses alter column created_by drop not null;
alter table public.recurring_expenses drop constraint recurring_expenses_created_by_fkey;
alter table public.recurring_expenses add constraint recurring_expenses_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;

-- El parámetro nuevo cambia la firma. Dos versiones a la vez harían ambigua la llamada de la app.
drop function public.guardar_recurrente(uuid, text, bigint, uuid, uuid[], public.recurrence, date, text, uuid, uuid);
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
  p_client_key uuid default null,
  p_weights integer[] default null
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

  -- Puntos básicos en el mismo orden que p_members: 7000 y 3000 son 70 % y 30 %.
  if p_weights is not null and (cardinality(p_weights) <> cardinality(p_members)
     or exists (select 1 from unnest(p_weights) w where w is null or w <= 0)
     or (select sum(w) from unnest(p_weights) w) <> 10000) then
    raise exception 'Los porcentajes tienen que sumar 100' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.recurring_expenses (group_id, description, category, amount_cents, payer_member,
                                           members, weights, frequency, anchor_on, next_on, created_by, client_key)
    values (p_group, desc_clean, nullif(btrim(p_category), ''), p_amount_cents, p_payer, p_members, p_weights,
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
      amount_cents = p_amount_cents, payer_member = p_payer, members = p_members, weights = p_weights,
      updated_at = now()
    where id = p_id;
    rid := p_id;
  end if;
  return rid;
end;
$$;
revoke execute on function public.guardar_recurrente(uuid, text, bigint, uuid, uuid[], public.recurrence, date, text, uuid, uuid, integer[]) from public, anon;
grant execute on function public.guardar_recurrente(uuid, text, bigint, uuid, uuid[], public.recurrence, date, text, uuid, uuid, integer[]) to authenticated;

-- Lo que apunta un grupo, sin mirar quién llama: lo usan la app (con permiso) y la tarea diaria.
create or replace function private.generar_recurrentes_de(p_group uuid)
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
  g public.groups;
begin
  select * into g from public.groups where id = p_group;
  if g.id is null or g.archived_at is not null then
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
                case when r.weights is null then 'equal' else 'percent' end::public.split_kind, 'pending', d, r.created_by, r.id)
        returning id into eid;
        insert into public.expense_payers (expense_id, member_id, amount_cents)
        values (eid, r.payer_member, r.amount_cents);
        -- Mayor resto, en enteros; en empate, por orden de id. Sin pesos, todos valen 1.
        with part as (
          select m as member, coalesce(r.weights[i], 1)::bigint as w
          from unnest(r.members) with ordinality as u(m, i) where m = any (live)
        ), base as (
          select member, w, (sum(w) over ())::bigint as total from part
        ), floored as (
          select member, w, r.amount_cents * w / total as cents, (r.amount_cents * w) % total as rest from base
        ), ranked as (
          select member, w, cents, row_number() over (order by rest desc, member) as pos,
                 r.amount_cents - sum(cents) over () as missing from floored
        )
        insert into public.expense_shares (expense_id, member_id, amount_cents, weight)
        select eid, member, cents + case when pos <= missing then 1 else 0 end, w from ranked;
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
revoke execute on function private.generar_recurrentes_de(uuid) from public, anon, authenticated;

create or replace function public.generar_recurrentes(p_group uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_uid();
  if not private.can_write_group(p_group) then
    return 0;
  end if;
  return private.generar_recurrentes_de(p_group);
end;
$$;

-- ---------- Quitar un recibo ----------
-- Devuelve la ruta del archivo, para que la app lo borre.
create or replace function public.quitar_recibo(p_expense uuid)
returns text language plpgsql security definer set search_path = '' as $$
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
    raise exception 'No puedes cambiar gastos en este grupo' using errcode = '42501';
  end if;
  if e.receipt_path is null then
    raise exception 'El recibo no se ha subido' using errcode = 'P0002';
  end if;
  if private.receipt_seen(e.id) then
    raise exception 'El recibo ya forma parte de lo que se ha aceptado: se puede cambiar, pero no quitar'
      using errcode = '22023';
  end if;
  update public.expenses set receipt_path = null where id = p_expense;
  return e.receipt_path;
end;
$$;

-- ¿Alguien distinto de quien apuntó el gasto lo ha decidido, o cuenta ya para otra persona con cuenta?
create or replace function private.receipt_seen(p_expense uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.expenses e
    join public.group_members m on m.group_id = e.group_id and m.user_id is not null
                               and m.user_id is distinct from e.created_by
    where e.id = p_expense
      and (exists (select 1 from public.expense_approvals a
                   where a.expense_id = e.id and a.member_id = m.id and a.decision is not null)
           or (e.status <> 'pending'
               and exists (select 1 from public.expense_shares s
                           where s.expense_id = e.id and s.member_id = m.id and s.amount_cents <> 0))));
$$;
revoke execute on function private.receipt_seen(uuid) from public, anon, authenticated;
revoke execute on function public.quitar_recibo(uuid) from public, anon;
grant execute on function public.quitar_recibo(uuid) to authenticated;

-- El archivo solo se borra si ningún gasto lo usa ni lo usó cuando ya contaba o alguien había decidido: cambiar
-- un recibo aceptado por otro no permite hacer desaparecer el primero.
create or replace function private.receipt_free(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.expenses e where e.receipt_path = p_name)
     and not exists (
       select 1 from public.ledger_chain c
       where c.group_id = private.uuid_or_null((storage.foldername(p_name))[1])
         and c.entity = 'expense' and c.entity_id = private.uuid_or_null((storage.foldername(p_name))[2])
         and c.snapshot ->> 'receipt' = p_name
         and (c.snapshot ->> 'status' <> 'pending'
              or exists (select 1 from jsonb_array_elements(c.snapshot -> 'decisions') d where d ->> 1 is not null)));
$$;
revoke execute on function private.receipt_free(text) from public, anon;
grant execute on function private.receipt_free(text) to authenticated;
create policy "recibos: borrar el mío si no se usó" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts'
         and owner = (select auth.uid())
         and private.can_write_group(private.uuid_or_null((storage.foldername(name))[1]))
         and private.receipt_free(name));
