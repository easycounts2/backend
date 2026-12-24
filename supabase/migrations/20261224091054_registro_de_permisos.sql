-- =====================================================================
-- easycounts · Registro encadenado de permisos (24/12/2026)
--
-- El registro del 23/12 encadena gastos y pagos. Quién entra, quién sale, quién administra, las reglas de aprobación,
-- los enlaces y los accesos de un tercero quedaban solo en audit_log, sin huella. Con esos cambios se decide qué
-- cuenta y qué no, así que llevan su propia cadena, con la misma huella y las mismas comprobaciones.
-- Es otra cadena, no la misma: los informes ya emitidos siguen valiendo tal cual.
--
-- Sin nombres ni cuentas: solo la ficha. Prueba: registro_de_permisos_test.sql. Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================
create table private.access_chain (
  group_id uuid not null references public.groups (id) on delete cascade,
  seq bigint not null check (seq > 0),
  entity text not null check (entity in ('member', 'group', 'rule', 'invitation', 'mediator', 'silence', 'preapproval')),
  entity_id uuid not null,
  snapshot jsonb,
  digest text not null,
  actor uuid,
  prev_hash text not null,
  hash text not null,
  created_at timestamptz not null default now(),
  primary key (group_id, seq)
);
create index access_chain_entity on private.access_chain (group_id, entity, entity_id, seq desc);
alter table private.access_chain enable row level security;
revoke all on private.access_chain from public, anon, authenticated;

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
  select jsonb_build_object('status', p.status, 'max_amount_cents', p.max_amount_cents, 'category', p.category,
      'requested_by', p.requested_by_member, 'decided_by', p.decided_by_member, 'reason', p.decision_reason, 'decided_at', p.decided_at)
    from public.expense_preapprovals p where p_entity = 'preapproval' and p.id = p_id;
$$;

create or replace function private.access_append(p_group uuid, p_entity text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  doc jsonb;
  d text;
  who uuid;
  n bigint;
  h text;
begin
  if not exists (select 1 from public.groups where id = p_group) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('access:' || p_group::text, 0));
  doc := private.access_doc(p_entity, p_id);
  d := private.ledger_digest(doc);
  if d is not distinct from (select c.digest from private.access_chain c
      where c.group_id = p_group and c.entity = p_entity and c.entity_id = p_id order by c.seq desc limit 1) then
    return;
  end if;
  select c.seq, c.hash into n, h from private.access_chain c where c.group_id = p_group order by c.seq desc limit 1;
  who := (select m.id from public.group_members m
           where m.group_id = p_group and m.user_id = (select auth.uid()) order by m.left_at nulls first limit 1);
  insert into private.access_chain (group_id, seq, entity, entity_id, snapshot, digest, actor, prev_hash, hash, created_at)
  values (p_group, coalesce(n, 0) + 1, p_entity, p_id, doc, d, who, coalesce(h, ''),
          private.ledger_link(coalesce(h, ''), p_group, coalesce(n, 0) + 1, p_entity, p_id, d, who, now()), now());
end;
$$;

create or replace function private.access_touch()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
begin
  perform private.access_append(
    coalesce(rec ->> 'group_id', rec ->> 'id')::uuid, tg_argv[0],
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

-- El historial de permisos de un grupo, para verlo y para llevárselo. Lo lee cualquiera del grupo, como el resto.
create or replace function public.historial_permisos(p_group uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_group_member(p_group) then
    raise exception 'No perteneces a este grupo' using errcode = '42501';
  end if;
  return private.access_check(p_group) || jsonb_build_object('list', coalesce((
    select jsonb_agg(jsonb_build_object('seq', c.seq, 'at', c.created_at, 'by', c.actor, 'what', c.entity,
      'id', c.entity_id, 'state', c.snapshot, 'hash', c.hash) order by c.seq)
    from private.access_chain c where c.group_id = p_group), '[]'::jsonb));
end;
$$;
revoke execute on function private.access_doc(text, uuid), private.access_append(uuid, text, uuid), private.access_touch(),
  private.access_check(uuid), public.historial_permisos(uuid) from public, anon, authenticated;
grant execute on function public.historial_permisos(uuid) to authenticated;

create constraint trigger t_access after insert or update or delete on public.group_members
  deferrable initially deferred for each row execute function private.access_touch('member');
create constraint trigger t_access after insert or update on public.groups
  deferrable initially deferred for each row execute function private.access_touch('group');
create constraint trigger t_access after insert or update or delete on public.approval_rules
  deferrable initially deferred for each row execute function private.access_touch('rule');
create constraint trigger t_access after insert or update or delete on public.group_invitations
  deferrable initially deferred for each row execute function private.access_touch('invitation');
create constraint trigger t_access after insert or update or delete on public.mediator_grants
  deferrable initially deferred for each row execute function private.access_touch('mediator');
create constraint trigger t_access after insert or update or delete on public.group_agreements
  deferrable initially deferred for each row execute function private.access_touch('silence');
create constraint trigger t_access after insert or update or delete on public.expense_preapprovals
  deferrable initially deferred for each row execute function private.access_touch('preapproval');

-- Lo que ya existe se apunta tal como está hoy: el registro responde desde este día.
select private.access_append(id, 'group', id) from public.groups;
select private.access_append(group_id, 'member', id) from public.group_members order by joined_at, id;
select private.access_append(group_id, 'rule', id) from public.approval_rules order by id;
select private.access_append(group_id, 'invitation', id) from public.group_invitations order by id;
select private.access_append(group_id, 'mediator', id) from public.mediator_grants order by id;
select private.access_append(group_id, 'silence', member_id) from public.group_agreements where kind = 'silence';
select private.access_append(group_id, 'preapproval', id) from public.expense_preapprovals order by id;
