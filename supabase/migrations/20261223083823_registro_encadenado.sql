-- =====================================================================
-- easycounts · Registro encadenado y verificador público del informe.
--
-- 1. Cada vez que cambia un gasto o un pago (importe, reparto, decisión, mensaje, borrado…) se añade un
--    eslabón con la huella SHA-256 de cómo quedó y la huella del eslabón anterior. Lo hacen disparadores,
--    no la app: también queda constancia de un cambio hecho a mano en la base de datos.
-- 2. comprobar_registro recalcula la cadena entera y compara el último eslabón de cada gasto y pago con lo
--    que hay guardado ahora. Si alguien cambia un dato saltándose los disparadores, no cuadra.
-- 3. Cada informe nuevo lleva anotado el último eslabón. Quien tenga un informe antiguo puede demostrar
--    que la cadena no se ha rehecho después.
-- 4. verificar_huella: cualquiera que tenga la huella de un informe (abogado, mediador, juzgado) comprueba
--    sin cuenta que easycounts lo emitió. Devuelve fechas, recuentos y total: ni nombres ni conceptos.
--
-- Lo que NO hace: quien controle toda la base de datos podría rehacer la cadena entera y también los
-- informes guardados. Contra eso hace falta un sello de tiempo de un tercero, que está pendiente.
-- =====================================================================

create table public.ledger_chain (
  group_id uuid not null references public.groups (id) on delete cascade,
  seq bigint not null check (seq > 0),
  entity text not null check (entity in ('expense', 'settlement')),
  entity_id uuid not null,
  -- Cómo quedó el gasto o el pago tras el cambio: así el historial enseña todas las versiones, no solo la última.
  -- null: la fila se borró de la base de datos.
  snapshot jsonb,
  digest text not null,
  -- Quién hizo el cambio (su ficha en el grupo). null: el sistema, o alguien que ya no tiene cuenta.
  actor uuid,
  prev_hash text not null,
  hash text not null,
  created_at timestamptz not null default now(),
  primary key (group_id, seq)
);
create index ledger_chain_entity_idx on public.ledger_chain (group_id, entity, entity_id, seq desc);
alter table public.ledger_chain enable row level security;
create policy "ver registro" on public.ledger_chain for select using (private.is_group_member(group_id));
revoke all on public.ledger_chain from anon, authenticated;
grant select on public.ledger_chain to authenticated;

-- ---------- Huella de cómo está ahora un gasto o un pago ----------
-- Zona horaria fija: el JSON de una fecha depende de la sesión, y la huella no puede cambiar por eso.
-- Sin nombres ni cuentas: renombrarse o borrar la cuenta no altera el registro.
create or replace function private.ledger_doc(p_entity text, p_id uuid)
returns jsonb language sql stable security definer set search_path = '' set timezone = 'UTC' as $$
  select x.doc from (
    select jsonb_build_object(
      'spent_at', e.spent_at, 'description', e.description, 'category', e.category, 'child', e.child_id,
      'amount', e.amount_cents, 'currency', e.currency, 'group_amount', e.group_amount_cents, 'fx_rate', e.fx_rate,
      'orig_amount', e.orig_amount_cents, 'orig_currency', e.orig_currency,
      'status', e.status, 'mode', e.approval_mode, 'extraordinary', e.is_extraordinary, 'note', e.note,
      'receipt', e.receipt_path, 'created_at', e.created_at,
      'deleted_at', e.deleted_at, 'deleted_reason', e.deleted_reason,
      'payers', coalesce((select jsonb_agg(jsonb_build_array(p.member_id, p.amount_cents) order by p.member_id)
                          from public.expense_payers p where p.expense_id = e.id), '[]'::jsonb),
      'shares', coalesce((select jsonb_agg(jsonb_build_array(s.member_id, s.amount_cents) order by s.member_id)
                          from public.expense_shares s where s.expense_id = e.id), '[]'::jsonb),
      'decisions', coalesce((select jsonb_agg(jsonb_build_array(a.member_id, a.decision, a.reason, a.decided_at, a.by_silence)
                          order by a.member_id) from public.expense_approvals a where a.expense_id = e.id), '[]'::jsonb),
      'messages', coalesce((select jsonb_agg(jsonb_build_array(m.id, m.member_id, m.kind, m.body, m.created_at) order by m.id)
                          from public.expense_messages m where m.expense_id = e.id), '[]'::jsonb)
    ) as doc
    from public.expenses e where p_entity = 'expense' and e.id = p_id
    union all
    select jsonb_build_object(
      'from', s.from_member, 'to', s.to_member, 'amount', s.amount_cents, 'method', s.method,
      'settled_on', s.settled_on, 'note', s.note, 'created_at', s.created_at,
      'confirmed_at', s.confirmed_at, 'voided_at', s.voided_at, 'void_reason', s.void_reason)
    from public.settlements s where p_entity = 'settlement' and s.id = p_id
  ) x;
$$;
revoke execute on function private.ledger_doc(text, uuid) from public, anon, authenticated;

create or replace function private.ledger_digest(p_doc jsonb)
returns text language sql immutable set search_path = '' as $$
  select coalesce(encode(sha256(convert_to(p_doc::text, 'UTF8')), 'hex'), 'removed');
$$;
revoke execute on function private.ledger_digest(jsonb) from public, anon, authenticated;

create or replace function private.ledger_link(
  p_prev text, p_group uuid, p_seq bigint, p_entity text, p_id uuid, p_digest text, p_actor uuid, p_at timestamptz)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(concat_ws('|', p_prev, p_group, p_seq, p_entity, p_id, p_digest, coalesce(p_actor::text, '-'),
    to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')), 'UTF8')), 'hex');
$$;
revoke execute on function private.ledger_link(text, uuid, bigint, text, uuid, text, uuid, timestamptz)
  from public, anon, authenticated;

-- Añade un eslabón si la huella ha cambiado desde el último. 'removed' = la fila ya no existe.
create or replace function private.ledger_append(p_group uuid, p_entity text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  doc jsonb;
  d text;
  who uuid;
  last_seq bigint;
  last_hash text;
begin
  -- Si se borra el grupo entero, su registro se va con él.
  if not exists (select 1 from public.groups where id = p_group) then return; end if;
  -- De uno en uno por grupo: dos cambios a la vez no pueden colgar del mismo eslabón.
  perform pg_advisory_xact_lock(hashtextextended('ledger:' || p_group::text, 0));
  doc := private.ledger_doc(p_entity, p_id);
  d := private.ledger_digest(doc);
  if d is not distinct from (select c.digest from public.ledger_chain c
      where c.group_id = p_group and c.entity = p_entity and c.entity_id = p_id order by c.seq desc limit 1) then
    return;
  end if;
  select c.seq, c.hash into last_seq, last_hash from public.ledger_chain c
   where c.group_id = p_group order by c.seq desc limit 1;
  last_seq := coalesce(last_seq, 0) + 1;
  last_hash := coalesce(last_hash, '');
  who := (select m.id from public.group_members m
           where m.group_id = p_group and m.user_id = (select auth.uid()) order by m.left_at nulls first limit 1);
  insert into public.ledger_chain (group_id, seq, entity, entity_id, snapshot, digest, actor, prev_hash, hash, created_at)
  values (p_group, last_seq, p_entity, p_id, doc, d, who, last_hash,
          private.ledger_link(last_hash, p_group, last_seq, p_entity, p_id, d, who, now()), now());
end;
$$;
revoke execute on function private.ledger_append(uuid, text, uuid) from public, anon, authenticated;

create or replace function private.ledger_touch()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  eid uuid;
  gid uuid;
begin
  if tg_table_name = 'settlements' then
    perform private.ledger_append((rec ->> 'group_id')::uuid, 'settlement', (rec ->> 'id')::uuid);
  else
    eid := case when tg_table_name = 'expenses' then (rec ->> 'id')::uuid else (rec ->> 'expense_id')::uuid end;
    gid := coalesce((rec ->> 'group_id')::uuid, (select e.group_id from public.expenses e where e.id = eid));
    -- Sin gasto del que colgar: se ha borrado entero y su propio disparador ya lo anota.
    if gid is not null then perform private.ledger_append(gid, 'expense', eid); end if;
  end if;
  return null;
end;
$$;
revoke execute on function private.ledger_touch() from public, anon, authenticated;

-- Al final de la transacción: un gasto y su reparto entran como un solo cambio, ya completo.
do $$
declare tb text;
begin
  foreach tb in array array['expenses', 'expense_payers', 'expense_shares', 'expense_approvals', 'expense_messages', 'settlements'] loop
    execute format('create constraint trigger t_ledger after insert or update or delete on public.%I
      deferrable initially deferred for each row execute function private.ledger_touch()', tb);
  end loop;
end $$;

-- Lo que ya había entra ahora. El registro solo responde de lo ocurrido desde este momento.
do $$
declare r record;
begin
  for r in
    select group_id, 'expense' as entity, id, created_at from public.expenses
    union all select group_id, 'settlement', id, created_at from public.settlements
    order by group_id, created_at, id
  loop
    perform private.ledger_append(r.group_id, r.entity, r.id);
  end loop;
end $$;

-- ---------- Comprobación ----------
create or replace function private.ledger_check(p_group uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with c as (
    select l.*, lag(l.hash, 1, '') over (order by l.seq) as expected_prev, row_number() over (order by l.seq) as n
    from public.ledger_chain l where l.group_id = p_group
  ),
  broken as (
    select min(seq) as seq from c
    where seq <> n or prev_hash <> expected_prev
       or hash <> private.ledger_link(prev_hash, group_id, seq, entity, entity_id, digest, actor, created_at)
       or digest <> private.ledger_digest(snapshot)
  ),
  last_state as (select distinct on (entity, entity_id) entity, entity_id, digest from c order by entity, entity_id, seq desc),
  live as (
    select 'expense' as entity, id from public.expenses where group_id = p_group
    union all select 'settlement', id from public.settlements where group_id = p_group
  ),
  altered as (
    select count(*) as n from live v full join last_state s on s.entity = v.entity and s.entity_id = v.id
    where s.digest is distinct from private.ledger_digest(private.ledger_doc(v.entity, v.id))
  ),
  -- Los informes guardados fijan por dónde iba la cadena: si se ha rehecho, no coinciden.
  anchors as (
    select count(*) as n from public.legal_reports r
    where r.group_id = p_group and r.content ? 'ledger' and (r.content #>> '{ledger,seq}')::bigint > 0
      and not exists (select 1 from c where c.seq = (r.content #>> '{ledger,seq}')::bigint
                      and c.hash = r.content #>> '{ledger,head}')
  )
  select jsonb_build_object(
    'entries', (select count(*) from c),
    'head', (select hash from c order by seq desc limit 1),
    'since', (select min(created_at) from c),
    'broken_at', (select seq from broken),
    'altered', (select n from altered),
    'anchors_broken', (select n from anchors),
    'intact', (select seq from broken) is null and (select n from altered) = 0 and (select n from anchors) = 0
  );
$$;
revoke execute on function private.ledger_check(uuid) from public, anon, authenticated;

create or replace function public.comprobar_registro(p_group uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_group_member(p_group) then
    raise exception 'No perteneces a este grupo' using errcode = '42501';
  end if;
  return private.ledger_check(p_group);
end;
$$;

-- ---------- Todas las versiones de cada gasto, en el informe y en la vista del mediador ----------
alter function private.legal_content(uuid, date, date) rename to legal_content_base;

create or replace function private.ledger_people(p_list jsonb, p_group uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', m.display_name, 'amount_cents', x -> 1) order by m.display_name), '[]'::jsonb)
  from jsonb_array_elements(p_list) x
  join public.group_members m on m.group_id = p_group and m.id = (x ->> 0)::uuid;
$$;
revoke execute on function private.ledger_people(jsonb, uuid) from public, anon, authenticated;

create or replace function private.legal_content(p_group uuid, p_from date, p_to date)
returns jsonb language sql stable security definer set search_path = '' as $$
  with base as (select private.legal_content_base(p_group, p_from, p_to) as c),
  v as (
    select l.entity_id, jsonb_agg(jsonb_build_object(
        'seq', l.seq, 'at', l.created_at,
        'by', (select m.display_name from public.group_members m where m.id = l.actor),
        'spent_at', l.snapshot -> 'spent_at', 'description', l.snapshot -> 'description',
        'category', l.snapshot -> 'category',
        'child', (select h.name from public.group_children h where h.id = (l.snapshot ->> 'child')::uuid),
        'amount_cents', l.snapshot -> 'group_amount', 'status', l.snapshot -> 'status', 'note', l.snapshot -> 'note',
        'has_receipt', l.snapshot ->> 'receipt' is not null,
        'deleted_at', l.snapshot -> 'deleted_at',
        'payers', private.ledger_people(l.snapshot -> 'payers', p_group),
        'shares', private.ledger_people(l.snapshot -> 'shares', p_group),
        'decisions', coalesce((select jsonb_agg(jsonb_build_object('name', m.display_name, 'decision', x -> 1, 'reason', x -> 2)
            order by m.display_name) from jsonb_array_elements(l.snapshot -> 'decisions') x
            join public.group_members m on m.id = (x ->> 0)::uuid), '[]'::jsonb)
      ) order by l.seq) as list
    from public.ledger_chain l
    where l.group_id = p_group and l.entity = 'expense' and l.snapshot is not null
    group by l.entity_id
  )
  select jsonb_set(base.c, '{expenses}', coalesce((
    select jsonb_agg(e.item || jsonb_build_object('versions', coalesce(v.list, '[]'::jsonb)) order by e.n)
    from jsonb_array_elements(base.c -> 'expenses') with ordinality e(item, n)
    left join v on v.entity_id = (e.item ->> 'id')::uuid), '[]'::jsonb))
  from base;
$$;
revoke execute on function private.legal_content(uuid, date, date) from public, anon, authenticated;

-- El informe lleva el último eslabón y si el registro cuadraba al generarlo.
create or replace function public.generar_informe(p_group uuid, p_from date, p_to date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  c jsonb;
  k jsonb;
  rid uuid;
begin
  if not private.is_group_member(p_group) then
    raise exception 'No perteneces a este grupo' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Elige un periodo válido' using errcode = '22023';
  end if;
  -- Todo el historial empieza en el año 2000: el tope son los límites, no la duración.
  if p_from < '1900-01-01'::date or p_to > current_date + 366 then
    raise exception 'Elige un periodo válido' using errcode = '22023';
  end if;
  k := private.ledger_check(p_group);
  c := private.legal_content(p_group, p_from, p_to) || jsonb_build_object(
    'serial', gen_random_uuid(),
    'ledger', jsonb_build_object('seq', k -> 'entries', 'head', k -> 'head', 'since', k -> 'since', 'intact', k -> 'intact'));
  insert into public.legal_reports (group_id, period_from, period_to, created_by, content, hash)
  values (p_group, p_from, p_to, uid, c, encode(sha256(convert_to(c::text, 'UTF8')), 'hex'))
  returning id into rid;
  insert into public.audit_log (group_id, actor, action, entity, entity_id, data)
  values (p_group, uid, 'report', 'legal_reports', rid, jsonb_build_object('from', p_from, 'to', p_to));
  return rid;
end;
$$;

-- El texto exacto sobre el que se calculó la huella. Guardado en un archivo, su SHA-256 es la huella.
create or replace function public.descargar_informe(p_report uuid)
returns text language sql stable security definer set search_path = '' as $$
  select r.content::text from public.legal_reports r where r.id = p_report and private.is_group_member(r.group_id);
$$;

create index legal_reports_hash_idx on public.legal_reports (hash);

-- Sin cuenta. Quien pregunta ya tiene el informe (la huella no se puede adivinar) y no recibe nada que
-- lo identifique: fechas, recuentos y el total, para compararlos con el papel.
create or replace function public.verificar_huella(p_hash text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r public.legal_reports;
  k jsonb;
begin
  if coalesce(p_hash, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('found', false); end if;
  select * into r from public.legal_reports where hash = p_hash limit 1;
  if r.id is null then return jsonb_build_object('found', false); end if;
  k := r.content -> 'ledger';
  return jsonb_build_object(
    'found', true,
    'intact', r.hash = encode(sha256(convert_to(r.content::text, 'UTF8')), 'hex'),
    'created_at', r.created_at,
    'from', r.period_from,
    'to', r.period_to,
    'currency', r.content #>> '{group,currency}',
    'expenses', jsonb_array_length(r.content -> 'expenses'),
    'settlements', jsonb_array_length(r.content -> 'settlements'),
    'accepted_cents', coalesce((select sum((e ->> 'amount_cents')::bigint)
       from jsonb_array_elements(r.content -> 'expenses') e
       where e ->> 'status' = 'accepted' and e ->> 'deleted_at' is null), 0),
    'people', jsonb_array_length(r.content -> 'members'),
    'people_with_account', (select count(*) from jsonb_array_elements(r.content -> 'members') m where (m ->> 'has_account')::boolean),
    -- null: informe anterior al registro, o grupo sin ningún gasto ni pago.
    'chain', case when coalesce((k ->> 'seq')::bigint, 0) = 0 then null else exists (
       select 1 from public.ledger_chain c where c.group_id = r.group_id
         and c.seq = (k ->> 'seq')::bigint and c.hash = k ->> 'head') end
  );
end;
$$;

revoke execute on function public.comprobar_registro(uuid) from public, anon;
revoke execute on function public.descargar_informe(uuid) from public, anon;
revoke execute on function public.verificar_huella(text) from public;
grant execute on function public.comprobar_registro(uuid) to authenticated;
grant execute on function public.descargar_informe(uuid) to authenticated;
grant execute on function public.verificar_huella(text) to anon, authenticated;
