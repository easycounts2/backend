-- =====================================================================
-- EasyCounts · Fase 2 del prompt: informe legal verificable y acceso temporal para mediador.
--
-- 1. Informe legal: foto completa de un periodo (gastos, también los borrados, con quién pagó,
--    reparto, decisiones con motivo, mensajes, pagos y anulaciones) con huella SHA-256.
--    Se guarda y no se puede cambiar; verificar_informe comprueba que la huella sigue cuadrando.
-- 2. Acceso para mediador o abogado: de solo lectura, caduca (1–30 días) y solo se activa cuando
--    TODAS las personas del grupo con cuenta (salvo observadores) lo aprueban. Cualquiera puede
--    revocarlo en cualquier momento. Cada consulta queda registrada.
--    El enlace se devuelve una sola vez; en la base solo queda su hash.
-- =====================================================================

-- ---------- Contenido del informe ----------
create or replace function private.legal_content(p_group uuid, p_from date, p_to date)
returns jsonb language sql stable security definer set search_path = '' as $$
  with g as (select * from public.groups where id = p_group),
  mem as (select id, display_name from public.group_members where group_id = p_group),
  ex as (
    select e.* from public.expenses e
    where e.group_id = p_group and e.spent_at between p_from and p_to
  )
  select jsonb_build_object(
    'group', (select jsonb_build_object('name', name, 'kind', kind, 'currency', currency) from g),
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'generated_at', now(),
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'name', m.display_name, 'role', m.role, 'joined_at', m.joined_at, 'left_at', m.left_at,
        'has_account', m.user_id is not null) order by m.joined_at)
      from public.group_members m where m.group_id = p_group), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'spent_at', e.spent_at,
        'description', e.description,
        'category', e.category,
        'child', (select c.name from public.group_children c where c.id = e.child_id),
        'amount_cents', e.group_amount_cents,
        'status', e.status,
        'approval_mode', e.approval_mode,
        'extraordinary', e.is_extraordinary,
        'note', e.note,
        'has_receipt', e.receipt_path is not null,
        'created_at', e.created_at,
        'deleted_at', e.deleted_at,
        'deleted_reason', e.deleted_reason,
        'payers', coalesce((select jsonb_agg(jsonb_build_object('name', m.display_name, 'amount_cents', p.amount_cents)
            order by m.display_name) from public.expense_payers p join mem m on m.id = p.member_id
            where p.expense_id = e.id), '[]'::jsonb),
        'shares', coalesce((select jsonb_agg(jsonb_build_object('name', m.display_name, 'amount_cents', s.amount_cents)
            order by m.display_name) from public.expense_shares s join mem m on m.id = s.member_id
            where s.expense_id = e.id), '[]'::jsonb),
        'decisions', coalesce((select jsonb_agg(jsonb_build_object('name', m.display_name, 'decision', a.decision,
            'reason', a.reason, 'decided_at', a.decided_at, 'by_silence', a.by_silence) order by m.display_name)
            from public.expense_approvals a join mem m on m.id = a.member_id where a.expense_id = e.id), '[]'::jsonb),
        'messages', coalesce((select jsonb_agg(jsonb_build_object('name', m.display_name, 'kind', x.kind,
            'body', x.body, 'at', x.created_at) order by x.created_at)
            from public.expense_messages x left join mem m on m.id = x.member_id where x.expense_id = e.id), '[]'::jsonb)
      ) order by e.spent_at, e.created_at) from ex e), '[]'::jsonb),
    'settlements', coalesce((select jsonb_agg(jsonb_build_object(
        'settled_on', s.settled_on,
        'from', (select display_name from mem where id = s.from_member),
        'to', (select display_name from mem where id = s.to_member),
        'amount_cents', s.amount_cents,
        'method', s.method,
        'note', s.note,
        'confirmed_at', s.confirmed_at,
        'voided_at', s.voided_at,
        'void_reason', s.void_reason) order by s.settled_on, s.created_at)
      from public.settlements s where s.group_id = p_group and s.settled_on between p_from and p_to), '[]'::jsonb),
    'rules', coalesce((select jsonb_agg(jsonb_build_object('category', r.category, 'max_amount_cents',
        r.max_amount_cents, 'mode', r.mode, 'doc_days', r.doc_days) order by r.created_at)
      from public.approval_rules r where r.group_id = p_group), '[]'::jsonb),
    'silence_agreed', private.silence_active(p_group),
    'balances_now', coalesce((select jsonb_object_agg(m.display_name, b.net_cents)
      from private.group_balances(p_group) b join mem m on m.id = b.member_id), '{}'::jsonb)
  );
$$;
revoke execute on function private.legal_content(uuid, date, date) from public, anon, authenticated;

-- ---------- Informes guardados ----------
create table public.legal_reports (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  period_from date not null,
  period_to date not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  content jsonb not null,
  hash text not null,
  check (period_from <= period_to)
);
create index on public.legal_reports (group_id, created_at desc);
alter table public.legal_reports enable row level security;
create policy "ver informes" on public.legal_reports for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.legal_reports from anon, authenticated;

create or replace function public.generar_informe(p_group uuid, p_from date, p_to date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  c jsonb;
  rid uuid;
begin
  if not private.is_group_member(p_group) then
    raise exception 'No perteneces a este grupo' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Elige un periodo válido' using errcode = '22023';
  end if;
  if p_to - p_from > 366 * 5 then
    raise exception 'El periodo no puede pasar de 5 años' using errcode = '22023';
  end if;
  c := private.legal_content(p_group, p_from, p_to);
  insert into public.legal_reports (group_id, period_from, period_to, created_by, content, hash)
  values (p_group, p_from, p_to, uid, c, encode(sha256(convert_to(c::text, 'UTF8')), 'hex'))
  returning id into rid;
  insert into public.audit_log (group_id, actor, action, entity, entity_id, data)
  values (p_group, uid, 'report', 'legal_reports', rid, jsonb_build_object('from', p_from, 'to', p_to));
  return rid;
end;
$$;

create or replace function public.verificar_informe(p_report uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select r.hash = encode(sha256(convert_to(r.content::text, 'UTF8')), 'hex')
  from public.legal_reports r
  where r.id = p_report and private.is_group_member(r.group_id);
$$;

-- ---------- Acceso temporal para mediador ----------
create table public.mediator_grants (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 2 and 80),
  token_hash text not null unique,
  days smallint not null check (days between 1 and 30),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null
);
create index on public.mediator_grants (group_id, created_at desc);
alter table public.mediator_grants enable row level security;
create policy "ver accesos de mediador" on public.mediator_grants for select using (private.is_group_member(group_id));
revoke all on public.mediator_grants from anon, authenticated;
grant select (id, group_id, label, days, created_by, created_at, activated_at, expires_at, revoked_at, revoked_by)
  on public.mediator_grants to authenticated;

create table public.mediator_approvals (
  grant_id uuid not null references public.mediator_grants (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  approved_at timestamptz not null default now(),
  primary key (grant_id, member_id)
);
alter table public.mediator_approvals enable row level security;
create policy "ver aprobaciones de mediador" on public.mediator_approvals for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.mediator_approvals from anon, authenticated;

create table public.mediator_access_log (
  id bigint generated always as identity primary key,
  grant_id uuid not null references public.mediator_grants (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  accessed_at timestamptz not null default now()
);
alter table public.mediator_access_log enable row level security;
create policy "ver consultas del mediador" on public.mediator_access_log for select using (private.is_group_member(group_id));
revoke insert, update, delete on public.mediator_access_log from anon, authenticated;

-- Quién tiene que aprobar: personas activas con cuenta que no son observadoras.
create or replace function private.mediator_pending(p_grant uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.mediator_grants g
  join public.group_members m on m.group_id = g.group_id
  where g.id = p_grant and m.user_id is not null and m.left_at is null and m.role <> 'observer'
    and not exists (select 1 from public.mediator_approvals a where a.grant_id = g.id and a.member_id = m.id);
$$;
revoke execute on function private.mediator_pending(uuid) from public, anon, authenticated;

create or replace function private.mediator_activate(p_grant uuid)
returns void language sql security definer set search_path = '' as $$
  update public.mediator_grants g
     set activated_at = now(), expires_at = now() + make_interval(days => g.days)
   where g.id = p_grant and g.activated_at is null and g.revoked_at is null
     and private.mediator_pending(p_grant) = 0;
$$;
revoke execute on function private.mediator_activate(uuid) from public, anon, authenticated;

-- Propone el acceso. Devuelve el enlace UNA vez; quien propone ya cuenta como aprobado.
create or replace function public.proponer_mediador(p_group uuid, p_label text, p_days integer default 14)
returns table (grant_id uuid, token text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := private.require_uid();
  me uuid := private.my_member(p_group);
  raw text;
  gid uuid;
begin
  if me is null or not private.can_write_group(p_group) then
    raise exception 'No puedes proponer accesos en este grupo' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_label, ''))) not between 2 and 80 then
    raise exception 'Escribe quién es (por ejemplo, «Mediadora Laura Gómez»)' using errcode = '22023';
  end if;
  if exists (select 1 from public.mediator_grants g where g.group_id = p_group and g.revoked_at is null
             and (g.activated_at is null or g.expires_at > now())) then
    raise exception 'Ya hay un acceso propuesto o activo: revócalo antes de crear otro' using errcode = '23505';
  end if;
  raw := rtrim(translate(encode(decode(left(replace(gen_random_uuid()::text, '-', '') ||
           replace(gen_random_uuid()::text, '-', ''), 48), 'hex'), 'base64'), '+/', '-_'), '=');
  insert into public.mediator_grants (group_id, label, token_hash, days, created_by)
  values (p_group, btrim(p_label), private.hash_token(raw), least(greatest(coalesce(p_days, 14), 1), 30), uid)
  returning id into gid;
  insert into public.mediator_approvals (grant_id, member_id, group_id) values (gid, me, p_group);
  perform private.mediator_activate(gid);
  insert into public.audit_log (group_id, actor, action, entity, entity_id, data)
  values (p_group, uid, 'propose', 'mediator_grants', gid, jsonb_build_object('label', btrim(p_label)));
  return query select gid, raw;
end;
$$;

-- Aprobar. Devuelve cuántas aprobaciones faltan (0 = activo).
create or replace function public.aprobar_mediador(p_grant uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  g public.mediator_grants;
  me uuid;
begin
  select * into g from public.mediator_grants where id = p_grant for update;
  if g.id is null or not private.is_group_member(g.group_id) then
    raise exception 'Ese acceso no existe' using errcode = 'P0002';
  end if;
  if g.revoked_at is not null then
    raise exception 'Ese acceso está revocado' using errcode = '22023';
  end if;
  me := private.my_member(g.group_id);
  if private.my_role(g.group_id) = 'observer' then
    raise exception 'Las personas observadoras no deciden' using errcode = '42501';
  end if;
  insert into public.mediator_approvals (grant_id, member_id, group_id) values (g.id, me, g.group_id)
  on conflict do nothing;
  perform private.mediator_activate(g.id);
  insert into public.audit_log (group_id, actor, action, entity, entity_id)
  values (g.group_id, uid, 'approve', 'mediator_grants', g.id);
  return private.mediator_pending(g.id);
end;
$$;

-- Revocar: cualquiera del grupo, en cualquier momento.
create or replace function public.revocar_mediador(p_grant uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  gid uuid;
begin
  select group_id into gid from public.mediator_grants where id = p_grant;
  if gid is null or private.my_member(gid) is null then
    raise exception 'Ese acceso no existe' using errcode = 'P0002';
  end if;
  update public.mediator_grants set revoked_at = now(), revoked_by = uid where id = p_grant and revoked_at is null;
  insert into public.audit_log (group_id, actor, action, entity, entity_id)
  values (gid, uid, 'revoke', 'mediator_grants', p_grant);
end;
$$;

-- Lo que ve el mediador con su enlace: todo el historial del grupo, solo lectura.
create or replace function public.ver_como_mediador(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  g public.mediator_grants;
begin
  select * into g from public.mediator_grants
   where token_hash = private.hash_token(coalesce(p_token, ''))
     and activated_at is not null and revoked_at is null and expires_at > now();
  if g.id is null then
    raise exception 'El enlace no es válido, no está aprobado por todos o ha caducado' using errcode = 'P0002';
  end if;
  insert into public.mediator_access_log (grant_id, group_id) values (g.id, g.group_id);
  return private.legal_content(g.group_id, '1900-01-01'::date, current_date)
    || jsonb_build_object('access', jsonb_build_object('label', g.label, 'expires_at', g.expires_at));
end;
$$;

revoke execute on function public.generar_informe(uuid, date, date) from public, anon;
revoke execute on function public.verificar_informe(uuid) from public, anon;
revoke execute on function public.proponer_mediador(uuid, text, integer) from public, anon;
revoke execute on function public.aprobar_mediador(uuid) from public, anon;
revoke execute on function public.revocar_mediador(uuid) from public, anon;
revoke execute on function public.ver_como_mediador(text) from public;
grant execute on function public.generar_informe(uuid, date, date) to authenticated;
grant execute on function public.verificar_informe(uuid) to authenticated;
grant execute on function public.proponer_mediador(uuid, text, integer) to authenticated;
grant execute on function public.aprobar_mediador(uuid) to authenticated;
grant execute on function public.revocar_mediador(uuid) to authenticated;
grant execute on function public.ver_como_mediador(text) to anon, authenticated;
