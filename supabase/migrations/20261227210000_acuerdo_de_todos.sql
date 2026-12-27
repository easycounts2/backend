-- =====================================================================
-- easycounts · Contar sin preguntar, solo con el sí de todos (plan aprobado por Sergio el 27/12/2026)
--
-- Hasta hoy una sola persona podía hacer que los gastos contaran sin que nadie los aceptara, también en custodia
-- compartida: con el interruptor «Aceptar gastos automáticamente», con una regla que no pregunta (preaprobado, solo
-- informar, urgente) o quitando la excepción que pedía permiso. Ahora nada de eso empieza hasta que lo aceptan todas las
-- personas con cuenta del grupo (quien observa no decide), en cualquier tipo de grupo, y cualquiera lo retira al momento.
--
-- Cómo: cada persona acepta una lista de reglas concretas (`terms`). Una regla cuenta sin preguntar si está en la lista de
-- todas. Cambiarla es otra regla. Y lo aceptado vale mientras sigan las que frenan (pedir permiso, informar, urgente): si
-- alguien quita una, hay que volver a aceptar. Mientras falte alguien, el gasto pide permiso, como siempre.
-- Quien entra nuevo no ha aceptado nada, así que se para hasta que lo haga. El silencio pactado sigue aparte.
--
-- NACE APAGADO, para publicar la web antes:  select private.exigir_acuerdo(true);
-- Prueba: acuerdo_de_todos_test.sql. Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================

alter table public.group_agreements add column terms text[] not null default '{}';
comment on column public.group_agreements.terms is 'Solo en «rules»: las reglas que aceptó esa persona, tal como eran.';
alter table public.group_agreements drop constraint group_agreements_kind_check,
  add constraint group_agreements_kind_check check (kind in ('silence', 'rules'));

create or replace function private.exigir_acuerdo(p_on boolean)
returns void language sql security definer set search_path = '' as $$
  insert into private.estado (clave, valor) values ('acuerdo', jsonb_build_object('exigir', p_on))
  on conflict (clave) do update set valor = excluded.valor, at = now();
$$;
create or replace function private.acuerdo_exigido()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (valor ->> 'exigir')::boolean from private.estado where clave = 'acuerdo'), false);
$$;

-- Una regla escrita entera: [categoría, importe, modo, días]. Otra categoría, importe, modo o plazo es otra regla.
create or replace function private.rule_term(r public.approval_rules)
returns text language sql immutable set search_path = '' as $$
  select jsonb_build_array(r.category, r.max_amount_cents, r.mode, r.doc_days)::text;
$$;
-- Lo que hay ahora en el grupo. ["auto"] es el interruptor.
create or replace function private.group_terms(p_group uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.term order by x.term), '{}') from (
    select private.rule_term(r) as term from public.approval_rules r where r.group_id = p_group
    union all select '["auto"]' from public.groups g where g.id = p_group and g.auto_accept
  ) x;
$$;
-- Quién falta por aceptar una regla. Vacío: cuenta sin preguntar.
create or replace function private.term_missing(p_group uuid, p_term text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.id order by m.joined_at, m.id), '{}')
  from public.group_members m
  where private.acuerdo_exigido()
    and m.group_id = p_group and m.user_id is not null and m.left_at is null and m.role <> 'observer'
    and not exists (
      select 1 from public.group_agreements a
      where a.group_id = p_group and a.member_id = m.id and a.kind = 'rules' and p_term = any (a.terms)
        -- De lo que aceptó, lo que frena tiene que seguir ahí.
        and not exists (
          select 1 from unnest(a.terms) t
          where t::jsonb ->> 2 <> 'preapproved' and t <> all (private.group_terms(p_group))));
$$;
revoke execute on function private.exigir_acuerdo(boolean), private.acuerdo_exigido(), private.rule_term(public.approval_rules),
  private.group_terms(uuid), private.term_missing(uuid, text) from public, anon, authenticated;

-- ---------- Quien propone ya ha dicho que sí ----------
-- En la tabla y no en guardar_regla: el interruptor se cambia con un update, también desde versiones anteriores.
-- Solo se toca lo que esa persona cambia: lo que otra dejó pendiente no se da por aceptado.
create or replace function private.propose_term()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  gid uuid; me uuid; was text; term text;
begin
  if not private.acuerdo_exigido() then return null; end if;
  if tg_table_name = 'groups' then
    gid := new.id;
    was := case when old.auto_accept then '["auto"]' end;
    term := case when new.auto_accept then '["auto"]' end;
  else
    if tg_op <> 'INSERT' then gid := old.group_id; was := private.rule_term(old); end if;
    if tg_op <> 'DELETE' then gid := new.group_id; term := private.rule_term(new); end if;
  end if;
  if term is not distinct from was then return null; end if;
  me := private.my_member(gid);
  if me is null or private.my_role(gid) = 'observer' then return null; end if;
  if term is null then
    update public.group_agreements set terms = array_remove(terms, was)
    where group_id = gid and member_id = me and kind = 'rules';
  else
    insert into public.group_agreements as a (group_id, member_id, kind, terms) values (gid, me, 'rules', array[term])
    on conflict (group_id, member_id, kind) do update
      set terms = array_append(array_remove(array_remove(a.terms, was), term), term), agreed_at = now();
  end if;
  return null;
end;
$$;
revoke execute on function private.propose_term() from public, anon, authenticated;
create trigger t_propose after insert or update or delete on public.approval_rules
  for each row execute function private.propose_term();
create trigger t_propose after update of auto_accept on public.groups
  for each row execute function private.propose_term();

-- ---------- Ver y aceptar ----------
create or replace function public.acuerdo_reglas(p_group uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_group_member(p_group) then
    raise exception 'No perteneces a este grupo' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'required', private.acuerdo_exigido(),
    -- Lo que se está viendo: se manda al aceptar.
    'hash', encode(sha256(convert_to(array_to_string(private.group_terms(p_group), '|'), 'UTF8')), 'hex'),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('rule', x.id, 'missing', to_jsonb(private.term_missing(p_group, x.term))) order by x.at nulls first, x.id)
      from (
        select null::uuid as id, null::timestamptz as at, '["auto"]' as term from public.groups g where g.id = p_group and g.auto_accept
        union all
        select r.id, r.created_at, private.rule_term(r) from public.approval_rules r where r.group_id = p_group and r.mode <> 'ask'
      ) x), '[]'::jsonb));
end;
$$;

-- p_agree false: retirar mi acuerdo. Todo vuelve a pedir permiso.
create or replace function public.acordar_reglas(p_group uuid, p_agree boolean, p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  me uuid := private.my_member(p_group);
  now_terms text[];
begin
  if me is null or private.my_role(p_group) = 'observer' then
    raise exception 'No formas parte de este grupo' using errcode = '42501';
  end if;
  if p_agree then
    now_terms := private.group_terms(p_group);
    if p_hash is distinct from encode(sha256(convert_to(array_to_string(now_terms, '|'), 'UTF8')), 'hex') then
      raise exception 'Las reglas han cambiado mientras las mirabas. Revísalas y vuelve a aceptar.' using errcode = '22023';
    end if;
    insert into public.group_agreements (group_id, member_id, kind, terms) values (p_group, me, 'rules', now_terms)
    on conflict (group_id, member_id, kind) do update set terms = excluded.terms, agreed_at = now()
      where public.group_agreements.terms <> excluded.terms;
  else
    delete from public.group_agreements where group_id = p_group and member_id = me and kind = 'rules';
  end if;
  return public.acuerdo_reglas(p_group);
end;
$$;
revoke execute on function public.acuerdo_reglas(uuid), public.acordar_reglas(uuid, boolean, text) from public, anon;
grant execute on function public.acuerdo_reglas(uuid), public.acordar_reglas(uuid, boolean, text) to authenticated;

-- ---------- Qué pasa con cada gasto ----------
-- Igual que en 20261224080042_nadie_decide_por_otro, más la comprobación del acuerdo.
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

  -- Sin el sí de todos, la regla que no pregunta es como si no estuviera: se pregunta.
  if r.id is not null and r.mode <> 'ask' and cardinality(private.term_missing(e.group_id, private.rule_term(r))) > 0 then
    r := null;
    g.auto_accept := false;
  elsif r.id is null then
    g.auto_accept := g.auto_accept and cardinality(private.term_missing(e.group_id, '["auto"]')) = 0;
  end if;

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

-- ---------- Registro encadenado ----------
alter table private.access_chain drop constraint access_chain_entity_check,
  add constraint access_chain_entity_check
    check (entity in ('member', 'group', 'rule', 'invitation', 'mediator', 'silence', 'preapproval', 'agreement'));
create or replace function private.access_doc(p_entity text, p_id uuid)
returns jsonb language sql stable security definer set search_path = '' set timezone = 'UTC' as $$
  select jsonb_build_object('role', m.role, 'account', m.user_id is not null, 'joined_at', m.joined_at, 'left_at', m.left_at)
    from public.group_members m where p_entity = 'member' and m.id = p_id
  union all
  select jsonb_build_object('auto_accept', g.auto_accept, 'requires_approval', g.requires_approval,
      'decision_days', g.decision_days, 'currency', g.currency, 'archived_at', g.archived_at)
    from public.groups g where p_entity = 'group' and g.id = p_id
  union all
  select jsonb_build_object('category', r.category, 'max_amount_cents', r.max_amount_cents, 'mode', r.mode, 'doc_days', r.doc_days)
    from public.approval_rules r where p_entity = 'rule' and r.id = p_id
  union all
  select jsonb_build_object('role', i.role, 'expires_at', i.expires_at, 'max_uses', i.max_uses,
      'needs_approval', i.needs_approval, 'revoked_at', i.revoked_at)
    from public.group_invitations i where p_entity = 'invitation' and i.id = p_id
  union all
  select jsonb_build_object('days', x.days, 'activated_at', x.activated_at, 'expires_at', x.expires_at, 'revoked_at', x.revoked_at)
    from public.mediator_grants x where p_entity = 'mediator' and x.id = p_id
  union all
  select jsonb_build_object('agreed_at', a.agreed_at)
    from public.group_agreements a where p_entity = 'silence' and a.member_id = p_id and a.kind = 'silence'
  union all
  select jsonb_build_object('agreed_at', a.agreed_at, 'terms', a.terms)
    from public.group_agreements a where p_entity = 'agreement' and a.member_id = p_id and a.kind = 'rules'
  union all
  select jsonb_build_object('status', p.status, 'max_amount_cents', p.max_amount_cents, 'category', p.category,
      'requested_by', p.requested_by_member, 'decided_by', p.decided_by_member, 'reason', p.decision_reason, 'decided_at', p.decided_at)
    from public.expense_preapprovals p where p_entity = 'preapproval' and p.id = p_id;
$$;
create or replace function private.access_touch()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  what text := case when tg_argv[0] = 'silence' and rec ->> 'kind' = 'rules' then 'agreement' else tg_argv[0] end;
begin
  perform private.access_append(
    coalesce(rec ->> 'group_id', rec ->> 'id')::uuid, what,
    case when tg_argv[0] = 'silence' then rec ->> 'member_id' else rec ->> 'id' end::uuid);
  return null;
end;
$$;
create or replace function private.access_check(p_group uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with c as (
    select l.*, lag(l.hash, 1, '') over (order by l.seq) as expected_prev, row_number() over (order by l.seq) as n
    from private.access_chain l where l.group_id = p_group
  ),
  broken as (
    select min(seq) as seq from c
    where seq <> n or prev_hash <> expected_prev or digest <> private.ledger_digest(snapshot)
       or hash <> private.ledger_link(prev_hash, group_id, seq, entity, entity_id, digest, actor, created_at)
  ),
  live as (
    select 'member' as entity, id from public.group_members where group_id = p_group
    union all select 'group', p_group
    union all select 'rule', id from public.approval_rules where group_id = p_group
    union all select 'invitation', id from public.group_invitations where group_id = p_group
    union all select 'mediator', id from public.mediator_grants where group_id = p_group
    union all select 'silence', member_id from public.group_agreements where group_id = p_group and kind = 'silence'
    union all select 'agreement', member_id from public.group_agreements where group_id = p_group and kind = 'rules'
    union all select 'preapproval', id from public.expense_preapprovals where group_id = p_group
  ),
  last_state as (select distinct on (entity, entity_id) entity, entity_id, digest from c order by entity, entity_id, seq desc),
  altered as (
    select count(*) as n from live v full join last_state s on s.entity = v.entity and s.entity_id = v.id
    where s.digest is distinct from private.ledger_digest(private.access_doc(coalesce(v.entity, s.entity), coalesce(v.id, s.entity_id)))
  )
  select jsonb_build_object('entries', (select count(*) from c), 'head', (select hash from c order by seq desc limit 1),
    'broken_at', (select seq from broken), 'altered', (select n from altered),
    'intact', (select seq from broken) is null and (select n from altered) = 0);
$$;
