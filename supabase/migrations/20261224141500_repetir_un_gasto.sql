-- =====================================================================
-- easycounts · Repetir un gasto: marcarlo como recurrente al apuntarlo o desde su ficha.
--
-- 1. hacer_recurrente(gasto, cada cuánto): crea la regla con lo que YA está guardado (importe, quién paga, reparto,
--    categoría e hijo). La app no reenvía cifras, así que no puede repetirse algo distinto de lo que se ve.
--    El gasto de origen es la primera vez: no se vuelve a apuntar, y las fechas ya pasadas no se recuperan.
-- 2. guardar_gasto_recurrente: apunta el gasto y lo marca en la misma transacción. O las dos cosas o ninguna.
-- 3. Una regla puede repartir de las cuatro formas de un gasto (iguales, porcentaje, partes e importes), no de dos.
--    El céntimo que sobra va por el orden de la regla, no por el identificador: así toca a la misma persona que en
--    el gasto de origen y que en la vista previa.
-- 4. Queda constancia: las reglas entran en audit_log y el gasto de origen dice en su historial cuándo se marcó, se
--    cambió, se pausó o dejó de repetirse. Hasta ahora crear o borrar una regla no dejaba rastro.
-- 5. Arreglado de paso: una regla con más de un año no se podía editar, y cambiar solo cada cuánto se repite daba
--    «pisa gastos ya apuntados».
--
-- Un gasto repetido entra como cualquier otro: si alguien tiene que aceptarlo, se le pregunta cada vez.
-- Compatible con la web publicada: lo nuevo tiene valor por defecto. Prueba: repetir_un_gasto_test.sql.
-- Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================

alter table public.recurring_expenses
  add column split public.split_kind not null default 'equal',
  add column child_id uuid references public.group_children (id) on delete set null,
  add column source_expense uuid references public.expenses (id) on delete set null;
update public.recurring_expenses set split = 'percent' where weights is not null;
alter table public.recurring_expenses
  add constraint recurring_expenses_split_weights check ((split = 'equal') = (weights is null));
create index on public.recurring_expenses (child_id);
create index on public.recurring_expenses (source_expense);
comment on column public.recurring_expenses.weights is
  'Peso de cada persona de members, en el mismo orden: puntos básicos (percent), partes (shares) o céntimos (exact). Null: a partes iguales.';
comment on column public.recurring_expenses.source_expense is 'Gasto desde el que se marcó como recurrente. Null: creada en Gastos recurrentes.';

-- Quién, cuándo y qué. Solo al cambiar lo que decide alguien: avanzar la próxima fecha no llena el historial.
create trigger t_recurring_audit
  after insert or delete or update of description, category, amount_cents, payer_member, members, weights, split,
    frequency, anchor_on, active, deleted_at
  on public.recurring_expenses for each row execute function private.audit_row();

-- ---------- Reparto ----------
-- Mayor resto, en enteros; en empate, por el orden recibido. Es allocateByWeights de src/domain/split.ts.
create or replace function private.repartir(p_amount bigint, p_members uuid[], p_weights integer[])
returns table (member_id uuid, amount_cents bigint, weight bigint)
language sql immutable set search_path = '' as $$
  with part as (
    select m, i, coalesce(p_weights[i], 1)::bigint as w from unnest(p_members) with ordinality as u(m, i)
  ), base as (
    select m, i, w, (sum(w) over ())::bigint as total from part
  ), floored as (
    select m, i, w, p_amount * w / total as cents, (p_amount * w) % total as rest from base
  )
  select m, cents + case when row_number() over (order by rest desc, i) <= p_amount - sum(cents) over () then 1 else 0 end, w
  from floored;
$$;
revoke execute on function private.repartir(bigint, uuid[], integer[]) from public, anon, authenticated;

-- Lo que le pasa a la repetición, en el historial del gasto de origen. Lo escribe easycounts: sin texto libre.
create or replace function private.anotar_repeticion(p_rule public.recurring_expenses, p_body text)
returns void language sql security definer set search_path = '' as $$
  insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
  select e.id, e.group_id, private.my_member(e.group_id), 'system', p_body
  from public.expenses e where e.id = p_rule.source_expense and e.deleted_at is null;
$$;
revoke execute on function private.anotar_repeticion(public.recurring_expenses, text) from public, anon, authenticated;

create or replace function private.generar_recurrentes_de(p_group uuid)
returns integer language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
declare
  r public.recurring_expenses;
  creator uuid;
  live uuid[];
  live_weights integer[];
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
    -- Personas del reparto que siguen en el grupo y no observan, en el orden de la regla. Si falta alguien, los demás
    -- mantienen su proporción.
    select array_agg(x order by i), case when r.weights is not null then array_agg(r.weights[i] order by i) end
      into live, live_weights
    from unnest(r.members) with ordinality as u(x, i)
    where exists (select 1 from public.group_members m where m.id = x and m.left_at is null and m.role <> 'observer');
    if creator is null or live is null
       or not exists (select 1 from public.group_members m where m.id = r.payer_member and m.left_at is null and m.role <> 'observer') then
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
                                     group_amount_cents, split, status, spent_at, created_by, recurring_id, child_id)
        values (p_group, r.description, r.category, r.amount_cents, g.currency, 1, r.amount_cents,
                r.split, 'pending', d, r.created_by, r.id, r.child_id)
        returning id into eid;
        insert into public.expense_payers (expense_id, member_id, amount_cents)
        values (eid, r.payer_member, r.amount_cents);
        insert into public.expense_shares (expense_id, member_id, amount_cents, weight)
        select eid, x.member_id, x.amount_cents, case when r.split <> 'exact' then x.weight end
        from private.repartir(r.amount_cents, live, live_weights) x;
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

-- ---------- Marcar un gasto ----------
create or replace function public.hacer_recurrente(
  p_expense uuid,
  p_frequency public.recurrence,
  p_client_key uuid default null,
  p_version integer default null
) returns uuid language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
declare
  uid uuid := private.require_uid();
  e public.expenses;
  r public.recurring_expenses;
  payer uuid;
  who uuid[];
  pesos integer[];
  kind public.split_kind;
  n integer := 1;
begin
  -- Bloqueado hasta el final: dos toques a la vez se atienden de uno en uno y el segundo encuentra la regla hecha.
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or not private.is_group_member(e.group_id) then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;

  -- El mismo envío repetido devuelve lo mismo, aunque la regla ya se haya borrado: no resucita.
  if p_client_key is not null then
    select * into r from public.recurring_expenses x where x.created_by = uid and x.client_key = p_client_key;
    if r.id is not null then
      if r.source_expense is distinct from p_expense then
        raise exception 'Ese envío ya se usó para otro gasto recurrente' using errcode = '22023';
      end if;
      return r.id;
    end if;
  end if;

  if e.deleted_at is not null then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;
  if not private.can_write_group(e.group_id)
     or (e.created_by is distinct from uid and private.my_role(e.group_id) not in ('owner', 'admin')) then
    raise exception 'Solo quien lo apuntó o un administrador puede hacer que se repita' using errcode = '42501';
  end if;
  if p_frequency is null then
    raise exception 'Indica cada cuánto se repite' using errcode = '22023';
  end if;
  -- Se repite lo que se vio.
  if p_version is not null and p_version <> e.version then
    raise exception 'Este gasto ha cambiado desde que lo abriste. Revísalo antes de repetirlo.' using errcode = '22023';
  end if;

  if e.recurring_id is not null then
    -- Sin bloquearla: pausarla o borrarla bloquea primero la regla y luego anota en el gasto. Al revés, se esperarían
    -- la una a la otra. Basta con el gasto, ya bloqueado.
    select * into r from public.recurring_expenses where id = e.recurring_id;
    if r.deleted_at is null then
      if r.frequency <> p_frequency then
        raise exception 'Este gasto ya se repite. Cambia cada cuánto en Gastos recurrentes.' using errcode = '22023';
      end if;
      return r.id;
    end if;
  end if;

  if e.status in ('rejected', 'disputed') then
    raise exception 'No se repite un gasto rechazado o en disputa. Resolvedlo antes.' using errcode = '22023';
  end if;
  if e.is_extraordinary then
    raise exception 'Un gasto extraordinario no se repite solo: cada uno necesita su visto bueno' using errcode = '22023';
  end if;
  select (array_agg(p.member_id))[1] into payer from public.expense_payers p
   where p.expense_id = e.id and p.amount_cents <> 0 having count(*) = 1;
  if payer is null then
    raise exception 'Lo pagaron varias personas. Para repetirlo tiene que pagarlo una sola.' using errcode = '22023';
  end if;
  if exists (
    select 1 from (select payer as m union select s.member_id from public.expense_shares s
                   where s.expense_id = e.id and s.amount_cents <> 0) x
    where not exists (select 1 from public.group_members g where g.id = x.m and g.left_at is null and g.role <> 'observer')) then
    raise exception 'Alguien de este gasto ya no participa en el grupo. Edítalo antes de repetirlo.' using errcode = '22023';
  end if;

  -- El mismo reparto. Delante, quien se llevó el céntimo suelto: así le toca también las próximas veces.
  kind := e.split;
  if kind <> 'exact' then
    with s as (
      select x.member_id, x.amount_cents, case when kind = 'equal' then 1 else coalesce(x.weight, 0) end::bigint as w
      from public.expense_shares x where x.expense_id = e.id
    ), t as (select s.*, sum(w) over () as total from s where w > 0)
    select array_agg(member_id order by amount_cents - trunc(e.group_amount_cents * w / total) desc, member_id),
           array_agg(w::integer order by amount_cents - trunc(e.group_amount_cents * w / total) desc, member_id)
      into who, pesos from t;
    if kind = 'equal' then pesos := null; end if;
    -- Si con sus porcentajes o partes no salen exactamente los importes guardados, mandan los importes.
    if who is null
       or (kind = 'percent' and (select sum(w) from unnest(pesos) w) <> 10000)
       or exists (
         select 1 from private.repartir(e.group_amount_cents, who, pesos) a
         full join (select * from public.expense_shares x where x.expense_id = e.id and x.amount_cents <> 0) b
           on b.member_id = a.member_id
         where coalesce(a.amount_cents, 0) <> coalesce(b.amount_cents, 0)) then
      kind := 'exact';
    end if;
  end if;
  if kind = 'exact' then
    select array_agg(x.member_id order by x.member_id), array_agg(x.amount_cents::integer order by x.member_id)
      into who, pesos from public.expense_shares x where x.expense_id = e.id and x.amount_cents <> 0;
  end if;

  -- La primera vez es este gasto. Si es antiguo, se sigue desde hoy: lo de en medio pudo apuntarse a mano.
  while private.recurring_date(e.spent_at, p_frequency, n) < current_date loop
    n := n + 1;
  end loop;

  insert into public.recurring_expenses (group_id, description, category, amount_cents, payer_member, members, weights,
                                         split, frequency, anchor_on, generated_count, next_on, created_by, client_key,
                                         child_id, source_expense)
  values (e.group_id, e.description, e.category, e.group_amount_cents, payer, who, pesos, kind, p_frequency,
          e.spent_at, n, private.recurring_date(e.spent_at, p_frequency, n), uid, p_client_key, e.child_id, e.id)
  returning * into r;
  update public.expenses set recurring_id = r.id where id = e.id;
  perform private.anotar_repeticion(r, case p_frequency
    when 'weekly' then 'Se repite cada semana.' when 'monthly' then 'Se repite cada mes.' else 'Se repite cada año.' end);
  return r.id;
end;
$$;
revoke execute on function public.hacer_recurrente(uuid, public.recurrence, uuid, integer) from public, anon;
grant execute on function public.hacer_recurrente(uuid, public.recurrence, uuid, integer) to authenticated;

-- Apuntar y marcar a la vez. Devuelve el gasto, igual que guardar_gasto.
create or replace function public.guardar_gasto_recurrente(
  p_group uuid,
  p_description text,
  p_amount_cents bigint,
  p_payers jsonb,
  p_shares jsonb,
  p_split public.split_kind,
  p_spent_at date,
  p_client_key uuid,
  p_frequency public.recurrence,
  p_category text default null,
  p_note text default null,
  p_child uuid default null,
  p_orig_amount_cents bigint default null,
  p_orig_currency text default null,
  p_fx_rate numeric default null,
  p_fx_date date default null,
  p_fx_source text default null
) returns uuid language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
declare
  uid uuid := private.require_uid();
  eid uuid;
begin
  if p_client_key is null then
    raise exception 'Falta la clave del envío' using errcode = '22023';
  end if;
  eid := public.guardar_gasto(
    p_group => p_group, p_description => p_description, p_amount_cents => p_amount_cents, p_payers => p_payers,
    p_shares => p_shares, p_split => p_split, p_category => p_category, p_spent_at => p_spent_at, p_note => p_note,
    p_client_key => p_client_key, p_orig_amount_cents => p_orig_amount_cents, p_orig_currency => p_orig_currency,
    p_fx_rate => p_fx_rate, p_fx_date => p_fx_date, p_fx_source => p_fx_source);
  -- Reenvío de algo que ya llegó: no se toca nada, aunque después se haya editado o dejado de repetir.
  if exists (select 1 from public.recurring_expenses x where x.created_by = uid and x.client_key = p_client_key) then
    return eid;
  end if;
  if p_child is not null then
    perform public.asignar_hijo(eid, p_child);
  end if;
  perform public.hacer_recurrente(eid, p_frequency, p_client_key);
  return eid;
end;
$$;
revoke execute on function public.guardar_gasto_recurrente(uuid, text, bigint, jsonb, jsonb, public.split_kind, date, uuid, public.recurrence, text, text, uuid, bigint, text, numeric, date, text) from public, anon;
grant execute on function public.guardar_gasto_recurrente(uuid, text, bigint, jsonb, jsonb, public.split_kind, date, uuid, public.recurrence, text, text, uuid, bigint, text, numeric, date, text) to authenticated;

-- ---------- Crear o cambiar una regla ----------
-- El parámetro nuevo cambia la firma. Dos versiones a la vez harían ambigua la llamada de la app.
drop function public.guardar_recurrente(uuid, text, bigint, uuid, uuid[], public.recurrence, date, text, uuid, uuid, integer[]);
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
  p_weights integer[] default null,
  p_split public.split_kind default null
) returns uuid language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  r public.recurring_expenses;
  rid uuid;
  desc_clean text := btrim(coalesce(p_description, ''));
  bad integer;
  -- La app anterior no lo manda: con pesos eran porcentajes; sin ellos, a partes iguales.
  kind public.split_kind := coalesce(p_split, case when p_weights is null then 'equal' else 'percent' end::public.split_kind);
  nueva public.recurring_expenses;
  last_on date;
  n integer;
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
  if p_members is null or cardinality(p_members) = 0 then
    raise exception 'Elige al menos una persona para repartir' using errcode = '22023';
  end if;
  if cardinality(p_members) <> (select count(distinct m) from unnest(p_members) m) then
    raise exception 'Una persona aparece dos veces en el reparto' using errcode = '22023';
  end if;
  select count(*) into bad from unnest(p_members || p_payer) x
  where not exists (select 1 from public.group_members m
                    where m.id = x and m.group_id = p_group and m.left_at is null and m.role <> 'observer');
  if bad > 0 or p_payer is null then
    raise exception 'Hay personas que no son del grupo' using errcode = '22023';
  end if;

  -- Pesos en el mismo orden que p_members. 7000 y 3000 son 70 % y 30 %.
  if (kind = 'equal') <> (p_weights is null)
     or (p_weights is not null and (cardinality(p_weights) <> cardinality(p_members)
         or exists (select 1 from unnest(p_weights) w where w is null or w <= 0))) then
    raise exception 'El reparto no es válido' using errcode = '22023';
  end if;
  if kind = 'percent' and (select sum(w) from unnest(p_weights) w) <> 10000 then
    raise exception 'Los porcentajes tienen que sumar 100' using errcode = '22023';
  end if;
  if kind = 'exact' and (select sum(w) from unnest(p_weights) w) <> p_amount_cents then
    raise exception 'Los importes de cada persona tienen que sumar el total' using errcode = '22023';
  end if;

  if p_id is not null then
    select * into r from public.recurring_expenses where id = p_id and group_id = p_group for update;
    if r.id is null or r.deleted_at is not null then
      raise exception 'Esa regla no existe' using errcode = 'P0002';
    end if;
    if r.created_by is distinct from uid and private.my_role(p_group) not in ('owner', 'admin') then
      raise exception 'Solo quien la creó o un administrador puede cambiarla' using errcode = '42501';
    end if;
  end if;
  -- Solo si se pone una fecha nueva: una regla que lleva años en marcha se tiene que poder editar.
  if p_start_on is distinct from r.anchor_on and p_start_on < current_date - 366 then
    raise exception 'La fecha de inicio no puede ser de hace más de un año' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.recurring_expenses (group_id, description, category, amount_cents, payer_member,
                                           members, weights, split, frequency, anchor_on, next_on, created_by, client_key)
    values (p_group, desc_clean, nullif(btrim(p_category), ''), p_amount_cents, p_payer, p_members, p_weights, kind,
            p_frequency, p_start_on, p_start_on, uid, p_client_key)
    returning id into rid;
    return rid;
  end if;

  n := r.generated_count;
  if p_start_on <> r.anchor_on then
    -- La cuenta vuelve a empezar desde la nueva fecha, que no puede caer en algo ya apuntado.
    if exists (select 1 from public.expenses e where e.recurring_id = r.id and e.spent_at >= p_start_on
               and e.deleted_at is null) then
      raise exception 'La nueva fecha de inicio pisa gastos ya apuntados' using errcode = '22023';
    end if;
    n := 0;
  elsif p_frequency <> r.frequency and r.generated_count > 0 then
    -- Solo cambia cada cuánto: se sigue después de lo último apuntado y sin recuperar fechas pasadas.
    select max(e.spent_at) into last_on from public.expenses e where e.recurring_id = r.id and e.deleted_at is null;
    n := 1;
    while private.recurring_date(r.anchor_on, p_frequency, n) <= last_on
       or private.recurring_date(r.anchor_on, p_frequency, n) < current_date loop
      n := n + 1;
    end loop;
  end if;
  update public.recurring_expenses set description = desc_clean, category = nullif(btrim(p_category), ''),
    amount_cents = p_amount_cents, payer_member = p_payer, members = p_members, weights = p_weights, split = kind,
    frequency = p_frequency, anchor_on = p_start_on, generated_count = n,
    next_on = private.recurring_date(p_start_on, p_frequency, n), updated_at = now()
  where id = p_id returning * into nueva;
  if (r.description, r.category, r.amount_cents, r.payer_member, r.members, r.weights, r.split, r.frequency, r.anchor_on)
     is distinct from (nueva.description, nueva.category, nueva.amount_cents, nueva.payer_member, nueva.members,
                       nueva.weights, nueva.split, nueva.frequency, nueva.anchor_on) then
    perform private.anotar_repeticion(nueva, 'Ha cambiado lo que se apuntará en las próximas fechas.');
  end if;
  return p_id;
end;
$$;
revoke execute on function public.guardar_recurrente(uuid, text, bigint, uuid, uuid[], public.recurrence, date, text, uuid, uuid, integer[], public.split_kind) from public, anon;
grant execute on function public.guardar_recurrente(uuid, text, bigint, uuid, uuid[], public.recurrence, date, text, uuid, uuid, integer[], public.split_kind) to authenticated;

create or replace function public.pausar_recurrente(p_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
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
    perform private.anotar_repeticion(r, 'Vuelve a repetirse.');
  elsif not p_active and r.active then
    update public.recurring_expenses set active = false, updated_at = now() where id = p_id;
    perform private.anotar_repeticion(r, 'Repetición en pausa.');
  end if;
end;
$$;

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
  perform private.anotar_repeticion(r, 'Ya no se repite.');
end;
$$;
