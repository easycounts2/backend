-- =====================================================================
-- Fase 4 · Varias divisas con tipo de cambio fechado.
--
-- Un gasto pagado en otra divisa guarda el importe y la divisa originales, el tipo aplicado, su fecha
-- y su origen ('ecb' = tipo de referencia del BCE propuesto por la app; 'manual' = escrito o cambiado
-- por la persona). Todo lo demás (importe, pagos, reparto y saldos) sigue en la divisa del grupo,
-- así que nada de lo que ya cuenta cambia. El servidor comprueba que el importe del grupo sale del
-- original por el tipo, con ±1 céntimo de redondeo.
-- Nota: el esquema inicial pensaba en amount_cents en la divisa original; se ha preferido no cambiar
-- su significado y añadir columnas nuevas.
-- =====================================================================

alter table public.expenses
  add column if not exists orig_amount_cents bigint check (orig_amount_cents is null or orig_amount_cents > 0),
  add column if not exists orig_currency char(3) check (orig_currency is null or orig_currency ~ '^[A-Z]{3}$'),
  add column if not exists fx_date date,
  add column if not exists fx_source text check (fx_source is null or fx_source in ('ecb', 'manual'));

alter table public.expenses drop constraint if exists expenses_fx_complete;
alter table public.expenses add constraint expenses_fx_complete check (
  (orig_amount_cents is null and orig_currency is null and fx_date is null and fx_source is null)
  or (orig_amount_cents is not null and orig_currency is not null and fx_date is not null and fx_source is not null)
);

drop function public.guardar_gasto(uuid, text, bigint, jsonb, jsonb, public.split_kind, text, date, text, boolean, uuid, uuid, uuid);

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
  p_expense uuid default null,
  p_client_key uuid default null,
  p_orig_amount_cents bigint default null,
  p_orig_currency text default null,
  p_fx_rate numeric default null,
  p_fx_date date default null,
  p_fx_source text default null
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
  foreign_ boolean := p_orig_amount_cents is not null or p_orig_currency is not null or p_fx_rate is not null;
  orig_cur text := upper(btrim(coalesce(p_orig_currency, '')));
begin
  select * into g from public.groups where id = p_group;
  if g.id is null or not private.can_write_group(p_group) then
    raise exception 'No puedes apuntar gastos en este grupo' using errcode = '42501';
  end if;
  me := private.my_member(p_group);

  -- Idempotencia: el mismo alta reenviada (doble toque o reintento) devuelve el gasto ya creado.
  if p_expense is null and p_client_key is not null then
    select x.id into eid from public.expenses x where x.created_by = uid and x.client_key = p_client_key;
    if eid is not null then
      return eid;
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

  -- Otra divisa: el importe del grupo tiene que salir del original por el tipo (±1 céntimo de redondeo).
  if foreign_ then
    if p_orig_amount_cents is null or p_orig_amount_cents <= 0 or p_orig_amount_cents > 100000000000 then
      raise exception 'El importe en la otra divisa no es válido' using errcode = '22023';
    end if;
    if orig_cur !~ '^[A-Z]{3}$' or orig_cur = g.currency then
      raise exception 'Elige una divisa distinta de la del grupo' using errcode = '22023';
    end if;
    if p_fx_rate is null or p_fx_rate <= 0 or p_fx_rate > 1000000 then
      raise exception 'El tipo de cambio tiene que ser positivo' using errcode = '22023';
    end if;
    if p_fx_date is null or p_fx_date > current_date then
      raise exception 'La fecha del tipo de cambio no puede ser futura' using errcode = '22023';
    end if;
    if coalesce(p_fx_source, 'manual') not in ('ecb', 'manual') then
      raise exception 'Origen del tipo de cambio no válido' using errcode = '22023';
    end if;
    if abs(round(p_orig_amount_cents * p_fx_rate) - p_amount_cents) > 1 then
      raise exception 'El importe no coincide con el tipo de cambio (esperado % céntimos)',
        round(p_orig_amount_cents * p_fx_rate) using errcode = '22023';
    end if;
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
                                 preapproval_id, created_by, client_key,
                                 orig_amount_cents, orig_currency, fx_date, fx_source)
    values (p_group, desc_clean, nullif(btrim(p_category), ''), p_amount_cents, g.currency,
            case when foreign_ then p_fx_rate else 1 end,
            p_amount_cents, p_split, 'pending', coalesce(p_is_extraordinary, false), p_spent_at,
            nullif(btrim(p_note), ''), p_preapproval, uid, p_client_key,
            case when foreign_ then p_orig_amount_cents end, case when foreign_ then orig_cur end,
            case when foreign_ then p_fx_date end, case when foreign_ then coalesce(p_fx_source, 'manual') end)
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
      note = nullif(btrim(p_note), ''), preapproval_id = p_preapproval, version = e.version + 1,
      fx_rate = case when foreign_ then p_fx_rate else 1 end,
      orig_amount_cents = case when foreign_ then p_orig_amount_cents end,
      orig_currency = case when foreign_ then orig_cur end,
      fx_date = case when foreign_ then p_fx_date end,
      fx_source = case when foreign_ then coalesce(p_fx_source, 'manual') end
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

revoke execute on function public.guardar_gasto(uuid, text, bigint, jsonb, jsonb, public.split_kind, text, date, text, boolean, uuid, uuid, uuid, bigint, text, numeric, date, text) from public, anon;
grant execute on function public.guardar_gasto(uuid, text, bigint, jsonb, jsonb, public.split_kind, text, date, text, boolean, uuid, uuid, uuid, bigint, text, numeric, date, text) to authenticated;
