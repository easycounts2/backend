-- Fase 0 (prompt «mejor app global»): confianza en el dinero.
--  1. Gastos y pagos idempotentes: una misma acción reenviada (doble toque, reintento con mala conexión)
--     devuelve el asiento ya creado en vez de crear otro.
--  2. Confirmación del pago por quien lo recibe.
--  3. Recibos: bucket privado «receipts» en Storage, visible solo para los miembros del grupo.
-- Todo es aditivo: no borra datos ni cambia los que ya existen.

-- ---------- 1. Idempotencia ----------
alter table public.expenses add column client_key uuid;
alter table public.settlements add column client_key uuid;
create unique index expenses_client_key_uniq on public.expenses (created_by, client_key) where client_key is not null;
create unique index settlements_client_key_uniq on public.settlements (created_by, client_key) where client_key is not null;

drop function public.guardar_gasto(uuid, text, bigint, jsonb, jsonb, public.split_kind, text, date, text, boolean, uuid, uuid);
drop function public.registrar_liquidacion(uuid, uuid, uuid, bigint, public.settlement_method, date, text);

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
  p_client_key uuid default null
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
                                 preapproval_id, created_by, client_key)
    values (p_group, desc_clean, nullif(btrim(p_category), ''), p_amount_cents, g.currency, 1,
            p_amount_cents, p_split, 'pending', coalesce(p_is_extraordinary, false), p_spent_at,
            nullif(btrim(p_note), ''), p_preapproval, uid, p_client_key)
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
create or replace function public.registrar_liquidacion(
  p_group uuid,
  p_from uuid,
  p_to uuid,
  p_amount_cents bigint,
  p_method public.settlement_method default 'otro',
  p_settled_on date default current_date,
  p_note text default null,
  p_client_key uuid default null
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

  -- Bloqueo del grupo: dos pagos a la vez (o el mismo pago reenviado) se atienden de uno en uno.
  perform 1 from public.groups where id = p_group for update;

  -- Idempotencia: si este pago ya se registró, se devuelve el mismo asiento. Nunca se cuenta dos veces.
  if p_client_key is not null then
    select s.id into sid from public.settlements s
    where s.created_by = uid and s.client_key = p_client_key and s.group_id = p_group;
    if sid is not null then
      return sid;
    end if;
  end if;

  select -b.net_cents into debt from private.group_balances(p_group) b where b.member_id = p_from;
  select b.net_cents into credit from private.group_balances(p_group) b where b.member_id = p_to;
  if debt is null or credit is null then
    raise exception 'Esa persona no pertenece al grupo' using errcode = '23514';
  end if;
  if p_amount_cents > least(debt, credit) then
    raise exception 'El pago (% céntimos) es mayor que la deuda pendiente (% céntimos)',
      p_amount_cents, greatest(least(debt, credit), 0) using errcode = '22023';
  end if;

  insert into public.settlements (group_id, from_member, to_member, amount_cents, method, settled_on, note,
                                  created_by, client_key)
  values (p_group, p_from, p_to, p_amount_cents, p_method, p_settled_on, nullif(btrim(coalesce(p_note, '')), ''),
          uid, p_client_key)
  returning id into sid;
  return sid;
end;
$$;

-- ---------- 2. Confirmación del pago por quien lo recibe ----------
alter table public.settlements
  add column confirmed_at timestamptz,
  add column confirmed_by uuid references auth.users (id) on delete set null;

create or replace function public.confirmar_liquidacion(p_settlement uuid)
returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  s public.settlements;
begin
  select * into s from public.settlements where id = p_settlement for update;
  if s.id is null or not private.is_group_member(s.group_id) then
    raise exception 'Ese pago no existe' using errcode = 'P0002';
  end if;
  if s.voided_at is not null then
    raise exception 'Ese pago está anulado' using errcode = '22023';
  end if;
  if not exists (select 1 from public.group_members m
                 where m.id = s.to_member and m.user_id = uid and m.left_at is null) then
    raise exception 'Solo quien recibe el pago puede confirmarlo' using errcode = '42501';
  end if;
  if s.confirmed_at is not null then
    return; -- ya confirmado: confirmar dos veces no cambia nada
  end if;
  update public.settlements set confirmed_at = now(), confirmed_by = uid where id = p_settlement;
end;
$$;

-- ---------- 3. Recibos ----------
create or replace function private.uuid_or_null(p text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

-- Ruta: <grupo>/<gasto>/<fichero>. Solo los miembros del grupo ven los recibos; suben quienes pueden escribir.
-- No hay política de borrar ni de actualizar: un recibo adjunto forma parte del historial.
create policy "recibos: ver los de mis grupos" on storage.objects for select to authenticated
  using (bucket_id = 'receipts'
         and private.is_group_member(private.uuid_or_null((storage.foldername(name))[1])));
create policy "recibos: subir a mis grupos" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts'
              and private.can_write_group(private.uuid_or_null((storage.foldername(name))[1]))
              and exists (select 1 from public.expenses e
                          where e.id = private.uuid_or_null((storage.foldername(name))[2])
                            and e.group_id = private.uuid_or_null((storage.foldername(name))[1])
                            and e.deleted_at is null));

create or replace function public.adjuntar_recibo(p_expense uuid, p_path text)
returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  e public.expenses;
begin
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or e.deleted_at is not null or not private.is_group_member(e.group_id) then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;
  if not private.can_write_group(e.group_id) then
    raise exception 'No puedes cambiar gastos en este grupo' using errcode = '42501';
  end if;
  if p_path is null or p_path not like e.group_id::text || '/' || e.id::text || '/%'
     or p_path like '%..%' or char_length(p_path) > 300 then
    raise exception 'Ruta de recibo no válida' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = p_path) then
    raise exception 'El recibo no se ha subido' using errcode = 'P0002';
  end if;
  -- Cambiar el recibo no cambia importes, así que no vuelve a pedir aprobación; queda en el historial.
  update public.expenses set receipt_path = p_path where id = p_expense;
end;
$$;

-- ---------- Permisos ----------
revoke execute on function public.guardar_gasto(uuid, text, bigint, jsonb, jsonb, public.split_kind, text, date, text, boolean, uuid, uuid, uuid) from public, anon;
revoke execute on function public.registrar_liquidacion(uuid, uuid, uuid, bigint, public.settlement_method, date, text, uuid) from public, anon;
revoke execute on function public.confirmar_liquidacion(uuid) from public, anon;
revoke execute on function public.adjuntar_recibo(uuid, text) from public, anon;
revoke execute on function private.uuid_or_null(text) from public, anon;
grant execute on function public.guardar_gasto(uuid, text, bigint, jsonb, jsonb, public.split_kind, text, date, text, boolean, uuid, uuid, uuid) to authenticated;
grant execute on function public.registrar_liquidacion(uuid, uuid, uuid, bigint, public.settlement_method, date, text, uuid) to authenticated;
grant execute on function public.confirmar_liquidacion(uuid) to authenticated;
grant execute on function public.adjuntar_recibo(uuid, text) to authenticated;
grant execute on function private.uuid_or_null(text) to authenticated;
