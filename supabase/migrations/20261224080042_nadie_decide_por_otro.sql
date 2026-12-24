-- =====================================================================
-- easycounts · Nadie decide por otra persona (23/12/2026)
--
-- Cinco formas de que un gasto contara sin el visto bueno de quien lo paga, reproducidas en local:
--   1. responder_informacion recalculaba el estado aunque no hubiera ninguna pregunta: quien apuntó el gasto
--      cerraba así una disputa ajena.
--   2. decidir_gasto no miraba si el gasto estaba en disputa: una tercera persona la cerraba al aceptar.
--   3. refresh_approvals miraba antes la preaprobación que la disputa: volver a guardar la cerraba.
--   4. A quien observa no se le pregunta, pero sí se le podía cargar un gasto: bajar a alguien a observador
--      bastaba para cargarle lo que fuera. Ahora quien observa ni paga ni entra en el reparto.
--   5. Quien pasa a observar seguía pudiendo decidir lo que tenía pendiente.
-- Además: un invitado sin cuenta no administra, aunque entrara con ese rol, y un grupo archivado no se mueve.
--
-- Compatible con la web publicada: no cambia parámetros ni columnas. Prueba: nadie_decide_por_otro_test.sql.
-- Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================


-- ---------- Decidir ----------
create or replace function public.decidir_gasto(p_expense uuid, p_accept boolean, p_reason text DEFAULT NULL::text, p_version integer DEFAULT NULL::integer)
returns expense_status language plpgsql security definer set search_path = '' as $$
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
  if exists (select 1 from public.groups g where g.id = e.group_id and g.archived_at is not null) then
    raise exception 'El grupo está archivado' using errcode = '22023';
  end if;
  if private.my_role(e.group_id) = 'observer' then
    raise exception 'Las personas observadoras no deciden' using errcode = '42501';
  end if;
  -- Una disputa la retira quien la abrió, o la resuelve corregir el gasto. Aceptar no la cierra por otra persona.
  if e.status = 'disputed' then
    raise exception 'Este gasto está en disputa: la retira quien la abrió, o se corrige el gasto' using errcode = '22023';
  end if;
  -- Se decide sobre lo que se vio. Sin versión (apps anteriores) se mantiene el comportamiento de antes.
  if p_version is not null and p_version <> e.version then
    raise exception 'Este gasto ha cambiado desde que lo abriste. Revísalo antes de decidir.' using errcode = '22023';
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
         reason = reason_clean, decided_at = now(), by_silence = false
   where expense_id = p_expense and member_id = me;

  new_status := private.status_from_approvals(p_expense);
  update public.expenses set status = new_status,
    decide_by = case when new_status = 'pending' then decide_by end
  where id = p_expense;
  return new_status;
end;
$$;

-- ---------- Preguntar y responder ----------
create or replace function public.responder_informacion(p_expense uuid, p_answer text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  e public.expenses;
  g public.groups;
  a text := nullif(btrim(coalesce(p_answer, '')), '');
begin
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or e.deleted_at is not null or not private.is_group_member(e.group_id) then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;
  if e.created_by is distinct from uid and private.my_role(e.group_id) not in ('owner', 'admin') then
    raise exception 'Responde quien apuntó el gasto' using errcode = '42501';
  end if;
  if char_length(coalesce(a, '')) < 2 then
    raise exception 'Escribe la respuesta' using errcode = '22023';
  end if;
  if exists (select 1 from public.groups x where x.id = e.group_id and x.archived_at is not null) then
    raise exception 'El grupo está archivado' using errcode = '22023';
  end if;
  -- Sin una pregunta abierta no hay nada que responder: antes esto recalculaba el estado y cerraba disputas.
  if e.status = 'disputed' or not exists (
    select 1 from public.expense_approvals q where q.expense_id = p_expense and q.decision = 'info') then
    raise exception 'No hay ninguna pregunta por responder en este gasto' using errcode = '22023';
  end if;
  select * into g from public.groups where id = e.group_id;
  insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
  values (p_expense, e.group_id, private.my_member(e.group_id), 'answer', left(a, 500));
  update public.expense_approvals set decision = null, reason = null, decided_at = null
   where expense_id = p_expense and decision = 'info';
  update public.expenses set
    status = private.status_from_approvals(p_expense),
    decide_by = now() + make_interval(days => g.decision_days)
  where id = p_expense;
end;
$$;

create or replace function public.pedir_informacion(p_expense uuid, p_question text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  e public.expenses;
  me uuid;
  q text := nullif(btrim(coalesce(p_question, '')), '');
begin
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or e.deleted_at is not null or not private.is_group_member(e.group_id) then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.groups g where g.id = e.group_id and g.archived_at is not null) then
    raise exception 'El grupo está archivado' using errcode = '22023';
  end if;
  if private.my_role(e.group_id) = 'observer' then
    raise exception 'Las personas observadoras no deciden' using errcode = '42501';
  end if;
  me := private.my_member(e.group_id);
  if not exists (select 1 from public.expense_approvals a where a.expense_id = p_expense and a.member_id = me
                 and (a.decision is null or a.decision = 'info')) then
    raise exception 'Solo puedes preguntar por un gasto que tienes pendiente de decidir' using errcode = '42501';
  end if;
  if char_length(coalesce(q, '')) < 3 then
    raise exception 'Escribe qué necesitas saber' using errcode = '22023';
  end if;
  update public.expense_approvals set decision = 'info', reason = left(q, 300), decided_at = now()
   where expense_id = p_expense and member_id = me;
  insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
  values (p_expense, e.group_id, me, 'question', left(q, 500));
  update public.expenses set status = private.status_from_approvals(p_expense), decide_by = null where id = p_expense;
end;
$$;

-- ---------- Disputas ----------
create or replace function public.disputar_gasto(p_expense uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  e public.expenses;
  me uuid;
  r text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or e.deleted_at is not null or not private.is_group_member(e.group_id) then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.groups g where g.id = e.group_id and g.archived_at is not null) then
    raise exception 'El grupo está archivado' using errcode = '22023';
  end if;
  me := private.my_member(e.group_id);
  if e.status <> 'accepted' then
    raise exception 'Solo se puede poner en disputa un gasto que ya cuenta' using errcode = '22023';
  end if;
  if e.created_by = uid or private.my_role(e.group_id) = 'observer' or not exists (
    select 1 from public.expense_payers p where p.expense_id = p_expense and p.member_id = me and p.amount_cents <> 0
    union all
    select 1 from public.expense_shares s where s.expense_id = p_expense and s.member_id = me and s.amount_cents <> 0
  ) then
    raise exception 'Solo puede disputarlo otra persona implicada en el gasto' using errcode = '42501';
  end if;
  if char_length(coalesce(r, '')) < 3 then
    raise exception 'Explica qué no cuadra' using errcode = '22023';
  end if;
  insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
  values (p_expense, e.group_id, me, 'dispute', left(r, 500));
  update public.expenses set status = 'disputed', disputed_by = me where id = p_expense;
end;
$$;

create or replace function private.refresh_approvals(p_expense uuid, p_actor_member uuid)
returns expense_status language plpgsql security definer set search_path = '' as $$
declare
  e public.expenses;
  g public.groups;
  pre public.expense_preapprovals;
  r public.approval_rules;
  v_mode public.approval_mode;
  pending integer := 0;
  v_status public.expense_status;
begin
  select * into e from public.expenses where id = p_expense;
  select * into g from public.groups where id = e.group_id;
  r := private.match_rule(e.group_id, e.category, e.group_amount_cents);

  if e.preapproval_id is not null then
    select * into pre from public.expense_preapprovals where id = e.preapproval_id;
  end if;

  if exists (select 1 from public.expense_messages x where x.expense_id = p_expense and x.kind = 'dispute') then
    -- Un gasto que ya estuvo en disputa y se corrige vuelve a pedir permiso siempre. También si estaba preaprobado.
    v_mode := 'ask';
  elsif pre.id is not null and pre.status in ('approved', 'used') and e.group_amount_cents <= pre.max_amount_cents then
    v_mode := 'preapproved';
  elsif r.id is not null then
    v_mode := r.mode;
  elsif g.auto_accept then
    v_mode := 'preapproved';
  else
    v_mode := 'ask';
  end if;

  if v_mode = 'ask' then
    pending := private.ask_participants(p_expense, p_actor_member);
  else
    delete from public.expense_approvals where expense_id = p_expense;
  end if;

  v_status := case when pending > 0 then 'pending'::public.expense_status else 'accepted'::public.expense_status end;

  update public.expenses set
    status = v_status,
    approval_mode = v_mode,
    rule_id = r.id,
    disputed_by = null,
    decide_by = case
      when v_mode = 'ask' and pending > 0 then now() + make_interval(days => g.decision_days)
      when v_mode = 'inform' then now() + make_interval(days => g.decision_days)
      else null end,
    doc_due = case
      when v_mode = 'urgent' and e.receipt_path is null then current_date + r.doc_days
      else null end
  where id = p_expense;

  if exists (select 1 from public.expense_messages x
             where x.expense_id = p_expense and x.kind = 'dispute') then
    insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
    values (p_expense, e.group_id, p_actor_member, 'system', 'Gasto corregido: vuelve a pedir permiso.');
  end if;
  return v_status;
end;
$$;

-- ---------- Quien observa ni paga ni debe ----------
create or replace function private.guard_member_in_group()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  gid uuid;
  ok boolean;
begin
  if tg_table_name = 'settlements' then
    select count(*) = 2 into ok from public.group_members m
     where m.group_id = new.group_id and m.id in (new.from_member, new.to_member);
  else
    select e.group_id into gid from public.expenses e where e.id = new.expense_id;
    ok := exists (select 1 from public.group_members m where m.id = new.member_id and m.group_id = gid);
  end if;
  if not coalesce(ok, false) then
    raise exception 'Ese miembro no pertenece al grupo' using errcode = '23514';
  end if;
  -- A quien observa no se le pregunta, así que tampoco se le carga nada. Un pago sí: puede saldar lo que ya debía.
  if tg_table_name <> 'settlements' then
    if new.amount_cents <> 0 and exists (
      select 1 from public.group_members m where m.id = new.member_id and m.role = 'observer' and m.user_id is not null) then
      raise exception 'Quien observa no paga ni entra en el reparto. Cambia antes su papel en el grupo.' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.generar_recurrentes_de(p_group uuid)
returns integer language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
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
    -- Personas del reparto que siguen en el grupo y no observan, en orden estable.
    select array_agg(x order by x) into live from unnest(r.members) x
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

create or replace function public.guardar_recurrente(p_group uuid, p_description text, p_amount_cents bigint, p_payer uuid, p_members uuid[], p_frequency recurrence, p_start_on date, p_category text DEFAULT NULL::text, p_id uuid DEFAULT NULL::uuid, p_client_key uuid DEFAULT NULL::uuid, p_weights integer[] DEFAULT NULL::integer[])
returns uuid language plpgsql security definer set search_path = '' set timezone = 'Europe/Madrid' as $$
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
                    where m.id = x and m.group_id = p_group and m.left_at is null and m.role <> 'observer');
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

-- ---------- Un invitado sin cuenta no administra ----------
create or replace function private.is_group_admin(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not private.is_anonymous() and exists (
    select 1 from public.group_members m
    where m.group_id = gid and m.user_id = (select auth.uid()) and m.left_at is null
      and m.role in ('owner', 'admin')
  );
$$;
