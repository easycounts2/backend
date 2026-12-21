-- =====================================================================
-- EasyCounts · Fase 2 del prompt: aprobación anti-conflicto (secciones 4.9 y fase 2).
--
-- 1. Reglas por grupo, categoría e importe. Cada gasto se evalúa con la regla más concreta:
--      preapproved  → cuenta al guardarlo (preaprobado bajo umbral)
--      ask          → piden permiso las demás personas implicadas (lo que había hasta ahora)
--      inform       → cuenta al guardarlo; los demás lo ven y pueden ponerlo en disputa
--      urgent       → cuenta al guardarlo, pero hay que adjuntar el recibo en N días;
--                     si no, pasa a pedir permiso
--    Sin regla: «pedir permiso», salvo que el grupo tenga «aceptar automáticamente».
-- 2. Plazos visibles: decide_by en cada gasto pendiente (días de decisión del grupo).
-- 3. Silencio pactado: si TODAS las personas con cuenta del grupo lo aceptan, un gasto
--    pendiente que vence el plazo cuenta como aceptado (se guarda que fue por silencio).
--    Cualquiera puede retirarlo y deja de aplicarse al momento.
-- 4. Pedir información sin rechazar, disputar un gasto que ya cuenta (deja de contar hasta
--    que se retira la disputa o se corrige el gasto, que entonces vuelve a pedir permiso)
--    e historial de mensajes de cada gasto.
-- Todo se escribe con funciones; las tablas son de solo lectura para la app.
-- =====================================================================

-- Los valores nuevos de los enums ('disputed', 'info') van en 20261221232900_fase2_enums.sql:
-- Postgres no deja usarlos en la misma transacción en que se añaden.
create type public.approval_mode as enum ('preapproved', 'ask', 'inform', 'urgent');

-- ---------- Ajustes de grupo ----------
alter table public.groups
  add column decision_days smallint not null default 3 check (decision_days between 1 and 30);
comment on column public.groups.decision_days is 'Días que tienen las personas implicadas para decidir un gasto.';
grant update (decision_days) on public.groups to authenticated;

-- ---------- Reglas ----------
create table public.approval_rules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  category text check (category is null or char_length(category) between 1 and 40),
  max_amount_cents bigint check (max_amount_cents is null or max_amount_cents > 0),
  mode public.approval_mode not null,
  doc_days smallint check (doc_days is null or doc_days between 1 and 60),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((mode = 'urgent') = (doc_days is not null))
);
create unique index approval_rules_unique
  on public.approval_rules (group_id, coalesce(category, ''), coalesce(max_amount_cents, 0));
alter table public.approval_rules enable row level security;
create policy "ver reglas" on public.approval_rules for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.approval_rules from anon, authenticated;
create trigger t_rules_audit after insert or update or delete on public.approval_rules
  for each row execute function private.audit_row();

-- ---------- Acuerdos del grupo (silencio pactado) ----------
create table public.group_agreements (
  group_id uuid not null references public.groups (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  kind text not null check (kind in ('silence')),
  agreed_at timestamptz not null default now(),
  primary key (group_id, member_id, kind)
);
alter table public.group_agreements enable row level security;
create policy "ver acuerdos" on public.group_agreements for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.group_agreements from anon, authenticated;
create trigger t_agreements_audit after insert or update or delete on public.group_agreements
  for each row execute function private.audit_row();

-- ---------- Gastos ----------
alter table public.expenses
  add column approval_mode public.approval_mode,
  add column rule_id uuid references public.approval_rules (id) on delete set null,
  add column decide_by timestamptz,
  add column doc_due date,
  add column disputed_by uuid references public.group_members (id) on delete set null;
alter table public.expense_approvals add column by_silence boolean not null default false;

create type public.expense_message_kind as enum ('question', 'answer', 'dispute', 'withdrawn', 'system');
create table public.expense_messages (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  member_id uuid references public.group_members (id) on delete set null,
  kind public.expense_message_kind not null,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index on public.expense_messages (expense_id, created_at);
alter table public.expense_messages enable row level security;
create policy "ver mensajes" on public.expense_messages for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.expense_messages from anon, authenticated;

-- =====================================================================
-- Funciones internas
-- =====================================================================

-- La regla que se aplica a un gasto: primero la de su categoría, después la general;
-- dentro de cada una, la de umbral más bajo que lo cubre.
create or replace function private.match_rule(p_group uuid, p_category text, p_amount bigint)
returns public.approval_rules language sql stable security definer set search_path = '' as $$
  select r.* from public.approval_rules r
  where r.group_id = p_group
    and (r.category is null or r.category = p_category)
    and (r.max_amount_cents is null or abs(p_amount) <= r.max_amount_cents)
  order by (r.category is null), r.max_amount_cents nulls last, r.created_at
  limit 1;
$$;
revoke execute on function private.match_rule(uuid, text, bigint) from public, anon, authenticated;

-- ¿Han aceptado el silencio pactado todas las personas con cuenta que deciden en el grupo?
create or replace function private.silence_active(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group and m.user_id is not null and m.left_at is null and m.role <> 'observer'
  ) and not exists (
    select 1 from public.group_members m
    where m.group_id = p_group and m.user_id is not null and m.left_at is null and m.role <> 'observer'
      and not exists (select 1 from public.group_agreements a
                      where a.group_id = p_group and a.member_id = m.id and a.kind = 'silence')
  );
$$;
revoke execute on function private.silence_active(uuid) from public, anon;
grant execute on function private.silence_active(uuid) to authenticated;

-- Estado de un gasto «pedir permiso» a partir de sus decisiones.
create or replace function private.status_from_approvals(p_expense uuid)
returns public.expense_status language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.expense_approvals a where a.expense_id = p_expense and a.decision = 'rejected')
      then 'rejected'::public.expense_status
    when exists (select 1 from public.expense_approvals a
                 where a.expense_id = p_expense and (a.decision is null or a.decision = 'info'))
      then 'pending'::public.expense_status
    else 'accepted'::public.expense_status end;
$$;
revoke execute on function private.status_from_approvals(uuid) from public, anon, authenticated;

-- Inserta las filas de aprobación de las personas implicadas (salvo quien actúa).
create or replace function private.ask_participants(p_expense uuid, p_actor_member uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  e public.expenses;
  n integer;
begin
  select * into e from public.expenses where id = p_expense;
  delete from public.expense_approvals where expense_id = p_expense;
  insert into public.expense_approvals (expense_id, member_id, group_id, version)
  select distinct p_expense, x.member_id, e.group_id, e.version
  from (
    select p.member_id from public.expense_payers p where p.expense_id = p_expense and p.amount_cents <> 0
    union
    select s.member_id from public.expense_shares s where s.expense_id = p_expense and s.amount_cents <> 0
  ) x
  join public.group_members m on m.id = x.member_id
  where m.user_id is not null and m.left_at is null and m.id is distinct from p_actor_member
    and m.role <> 'observer';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function private.ask_participants(uuid, uuid) from public, anon, authenticated;

-- Sustituye a la versión de la fase 3: decide el modo con las reglas.
create or replace function private.refresh_approvals(p_expense uuid, p_actor_member uuid)
returns public.expense_status language plpgsql security definer set search_path = '' as $$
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

  if pre.id is not null and pre.status in ('approved', 'used') and e.group_amount_cents <= pre.max_amount_cents then
    v_mode := 'preapproved';
  elsif exists (select 1 from public.expense_messages x where x.expense_id = p_expense and x.kind = 'dispute') then
    -- Un gasto que ya estuvo en disputa y se corrige vuelve a pedir permiso siempre.
    v_mode := 'ask';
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
revoke execute on function private.refresh_approvals(uuid, uuid) from public, anon, authenticated;

-- =====================================================================
-- API
-- =====================================================================

-- Crear o cambiar una regla (solo admins). p_rule null = nueva.
create or replace function public.guardar_regla(
  p_group uuid, p_mode public.approval_mode, p_category text default null,
  p_max_amount_cents bigint default null, p_doc_days smallint default null, p_rule uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  rid uuid;
  cat text := nullif(btrim(coalesce(p_category, '')), '');
begin
  if not private.is_group_admin(p_group) then
    raise exception 'Solo quien administra el grupo puede cambiar las reglas' using errcode = '42501';
  end if;
  if p_mode = 'urgent' and p_doc_days is null then
    raise exception 'Indica en cuántos días hay que adjuntar el recibo' using errcode = '22023';
  end if;
  if p_max_amount_cents is not null and p_max_amount_cents <= 0 then
    raise exception 'El importe tiene que ser mayor que cero' using errcode = '22023';
  end if;
  if p_rule is null then
    insert into public.approval_rules (group_id, category, max_amount_cents, mode, doc_days, created_by)
    values (p_group, cat, p_max_amount_cents, p_mode,
            case when p_mode = 'urgent' then p_doc_days end, uid)
    on conflict (group_id, coalesce(category, ''), coalesce(max_amount_cents, 0)) do update
      set mode = excluded.mode, doc_days = excluded.doc_days
    returning id into rid;
  else
    update public.approval_rules set category = cat, max_amount_cents = p_max_amount_cents, mode = p_mode,
      doc_days = case when p_mode = 'urgent' then p_doc_days end
    where id = p_rule and group_id = p_group
    returning id into rid;
    if rid is null then raise exception 'Esa regla no existe' using errcode = 'P0002'; end if;
  end if;
  return rid;
end;
$$;

create or replace function public.borrar_regla(p_rule uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  gid uuid;
begin
  select group_id into gid from public.approval_rules where id = p_rule;
  if gid is null or not private.is_group_admin(gid) then
    raise exception 'Solo quien administra el grupo puede cambiar las reglas' using errcode = '42501';
  end if;
  delete from public.approval_rules where id = p_rule;
end;
$$;

-- Aceptar o retirar mi acuerdo de silencio pactado.
create or replace function public.pactar_silencio(p_group uuid, p_agree boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  me uuid := private.my_member(p_group);
begin
  if me is null or private.my_role(p_group) = 'observer' then
    raise exception 'No formas parte de este grupo' using errcode = '42501';
  end if;
  if p_agree then
    insert into public.group_agreements (group_id, member_id, kind) values (p_group, me, 'silence')
    on conflict do nothing;
  else
    delete from public.group_agreements where group_id = p_group and member_id = me and kind = 'silence';
  end if;
  return private.silence_active(p_group);
end;
$$;

-- Sustituye a la versión de la fase 3: «pedir información» cuenta como pendiente.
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
         reason = reason_clean, decided_at = now(), by_silence = false
   where expense_id = p_expense and member_id = me;

  new_status := private.status_from_approvals(p_expense);
  update public.expenses set status = new_status,
    decide_by = case when new_status = 'pending' then decide_by end
  where id = p_expense;
  return new_status;
end;
$$;

-- Pedir información sin rechazar: el gasto sigue pendiente hasta que respondan.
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
  update public.expenses set status = 'pending', decide_by = null where id = p_expense;
end;
$$;

-- Responder (quien lo apuntó o un admin). Las preguntas vuelven a «pendiente» con plazo nuevo.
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

-- Poner en disputa un gasto que ya cuenta (con motivo). Deja de contar en los saldos.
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

-- Retirar mi disputa: el gasto vuelve a contar como antes.
create or replace function public.retirar_disputa(p_expense uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  e public.expenses;
  me uuid;
begin
  select * into e from public.expenses where id = p_expense for update;
  if e.id is null or e.deleted_at is not null or not private.is_group_member(e.group_id) then
    raise exception 'Ese gasto no existe' using errcode = 'P0002';
  end if;
  me := private.my_member(e.group_id);
  if e.status <> 'disputed' or e.disputed_by is distinct from me then
    raise exception 'Solo quien abrió la disputa puede retirarla' using errcode = '42501';
  end if;
  insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
  values (p_expense, e.group_id, me, 'withdrawn', 'Disputa retirada.');
  update public.expenses set status = 'accepted', disputed_by = null where id = p_expense;
end;
$$;

-- Aplica los plazos vencidos del grupo (idempotente; la app lo llama al abrirlo):
--  · urgentes sin recibo pasado el plazo → piden permiso;
--  · con silencio pactado, lo pendiente que vence el plazo cuenta como aceptado.
create or replace function public.revisar_plazos(p_group uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  g public.groups;
  x record;
  n integer := 0;
begin
  if not private.is_group_member(p_group) then
    raise exception 'Ese grupo no existe' using errcode = 'P0002';
  end if;
  select * into g from public.groups where id = p_group;

  for x in
    select e.id, m.id as creator from public.expenses e
    left join public.group_members m on m.group_id = e.group_id and m.user_id = e.created_by
    where e.group_id = p_group and e.deleted_at is null and e.status = 'accepted'
      and e.approval_mode = 'urgent' and e.receipt_path is null and e.doc_due < current_date
    for update of e
  loop
    perform private.ask_participants(x.id, x.creator);
    update public.expenses set approval_mode = 'ask', doc_due = null,
      status = private.status_from_approvals(x.id),
      decide_by = now() + make_interval(days => g.decision_days)
    where id = x.id;
    insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
    values (x.id, p_group, null, 'system', 'Venció el plazo para adjuntar el recibo: ahora pide permiso.');
    n := n + 1;
  end loop;

  if private.silence_active(p_group) then
    for x in
      select e.id from public.expenses e
      where e.group_id = p_group and e.deleted_at is null and e.status = 'pending'
        and e.decide_by is not null and e.decide_by < now()
        and not exists (select 1 from public.expense_approvals a
                        where a.expense_id = e.id and a.decision in ('rejected', 'info'))
      for update of e
    loop
      update public.expense_approvals set decision = 'accepted', decided_at = now(), by_silence = true
       where expense_id = x.id and decision is null;
      update public.expenses set status = private.status_from_approvals(x.id), decide_by = null where id = x.id;
      insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
      values (x.id, p_group, null, 'system', 'Aceptado por silencio pactado al vencer el plazo.');
      n := n + 1;
    end loop;
  end if;
  return n;
end;
$$;

-- Los gastos ya existentes conservan su estado; se marca el modo con el que se aprobaron.
update public.expenses set approval_mode = case when status = 'pending' then 'ask'::public.approval_mode
  when exists (select 1 from public.expense_approvals a where a.expense_id = expenses.id) then 'ask'
  else 'preapproved' end
where approval_mode is null;

revoke execute on function public.guardar_regla(uuid, public.approval_mode, text, bigint, smallint, uuid) from public, anon;
revoke execute on function public.borrar_regla(uuid) from public, anon;
revoke execute on function public.pactar_silencio(uuid, boolean) from public, anon;
revoke execute on function public.pedir_informacion(uuid, text) from public, anon;
revoke execute on function public.responder_informacion(uuid, text) from public, anon;
revoke execute on function public.disputar_gasto(uuid, text) from public, anon;
revoke execute on function public.retirar_disputa(uuid) from public, anon;
revoke execute on function public.revisar_plazos(uuid) from public, anon;
grant execute on function public.guardar_regla(uuid, public.approval_mode, text, bigint, smallint, uuid) to authenticated;
grant execute on function public.borrar_regla(uuid) to authenticated;
grant execute on function public.pactar_silencio(uuid, boolean) to authenticated;
grant execute on function public.pedir_informacion(uuid, text) to authenticated;
grant execute on function public.responder_informacion(uuid, text) to authenticated;
grant execute on function public.disputar_gasto(uuid, text) to authenticated;
grant execute on function public.retirar_disputa(uuid) to authenticated;
grant execute on function public.revisar_plazos(uuid) to authenticated;
