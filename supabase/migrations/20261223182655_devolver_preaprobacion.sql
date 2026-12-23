-- Quitar o cambiar la preaprobación al editar un gasto la dejaba gastada para siempre (23/12/2026).
-- Prueba: aceptacion_preaprobacion_test.sql. Solo añade el bloque «vuelve a estar libre»; el resto de guardar_gasto
-- es idéntico a 20261223105616. Misma firma: compatible con cualquier versión de la app, en cualquier orden.
-- Deshacer: volver a crear guardar_gasto con el texto de 20261223105616.

CREATE OR REPLACE FUNCTION public.guardar_gasto(p_group uuid, p_description text, p_amount_cents bigint, p_payers jsonb, p_shares jsonb, p_split split_kind DEFAULT 'equal'::split_kind, p_category text DEFAULT NULL::text, p_spent_at date DEFAULT CURRENT_DATE, p_note text DEFAULT NULL::text, p_is_extraordinary boolean DEFAULT false, p_preapproval uuid DEFAULT NULL::uuid, p_expense uuid DEFAULT NULL::uuid, p_client_key uuid DEFAULT NULL::uuid, p_orig_amount_cents bigint DEFAULT NULL::bigint, p_orig_currency text DEFAULT NULL::text, p_fx_rate numeric DEFAULT NULL::numeric, p_fx_date date DEFAULT NULL::date, p_fx_source text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- Al editar, primero el gasto y después su preaprobación: el mismo orden que borrar_gasto, o se bloquearían entre sí.
  if p_expense is not null then
    perform 1 from public.expenses where id = p_expense and group_id = p_group for update;
  end if;

  -- Idempotencia: el mismo alta reenviada (doble toque o reintento) devuelve el gasto ya creado.
  if p_expense is null and p_client_key is not null then
    -- Dos envíos a la vez con la misma clave se atienden de uno en uno: el segundo encuentra el gasto ya creado.
    perform pg_advisory_xact_lock(hashtextextended(uid::text || p_client_key::text, 0));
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
    -- Bloqueada hasta el final: dos gastos a la vez no pueden gastar la misma preaprobación.
    select * into pre from public.expense_preapprovals where id = p_preapproval and group_id = p_group for update;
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

  -- Si al editar se quitó o se cambió por otra, la anterior vuelve a estar libre, igual que al borrar el gasto.
  if e.preapproval_id is not null and e.preapproval_id is distinct from p_preapproval then
    update public.expense_preapprovals set status = 'approved' where id = e.preapproval_id and status = 'used';
  end if;

  perform private.refresh_approvals(eid, me);
  return eid;
end;
$function$;
