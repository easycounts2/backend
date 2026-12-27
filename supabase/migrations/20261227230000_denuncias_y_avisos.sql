-- =====================================================================
-- easycounts · Denuncias y personas sin cuenta (plan aprobado por Sergio el 27/12/2026, puntos 6 y 8)
--
-- 1. DENUNCIAR un gasto o a una persona desde la app, y cualquier cosa desde un formulario público sin cuenta.
--    Devuelve una referencia, con la que se consulta la respuesta. No escribe nada en el grupo: ni mensaje, ni aviso,
--    ni auditoría. Quien denuncia puede vivir con la persona denunciada.
-- 2. RESPONDER, solo desde el panel de Supabase: no hacer nada, ocultar el contenido, bloquear la cuenta, y las dos cosas
--    al revés. Cada decisión queda escrita con quién, cuándo y por qué, y no se puede cambiar después.
--    Ocultar quita textos y recibo, nunca importes: el reparto y los saldos no se mueven un céntimo.
-- 3. PERSONAS SIN CUENTA: aquí solo está el canal al que escriben. No se guarda si se les ha dicho o no, a propósito:
--    ese dato, en manos de quien no debe, delata a quien lleva las cuentas a solas.
--
-- NACE CERRADO. Un formulario que nadie lee es peor que ninguno. Se abre con un correo real y una persona que responda:
--    select private.abrir_denuncias(true, 'correo@real');
--
-- Prueba: denuncias_test.sql. Vuelta atrás: docs/MARCHA_ATRAS.md. Cómo se atiende: docs/OPERACION.md.
-- =====================================================================
create table private.reports (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  client_key uuid not null unique,
  created_at timestamptz not null default now(),
  -- Vacío si llegó por el formulario público o si después borró la cuenta.
  reporter uuid references auth.users (id) on delete set null,
  contact text,
  group_id uuid,
  target_kind text check (target_kind in ('expense', 'member')),
  target_id uuid,
  place text,
  reason text not null check (reason in ('acoso', 'amenazas', 'datos', 'imagen', 'falso', 'oponerse', 'recurso', 'otro')),
  body text,
  -- Cómo estaba en ese momento: después se puede editar.
  snapshot jsonb,
  status text not null default 'recibida' check (status in ('recibida', 'resuelta')),
  outcome text,
  answer text,
  decided_at timestamptz
);
create index on private.reports (status, created_at);
create index on private.reports (reporter);

create table private.report_decisions (
  id bigint generated always as identity primary key,
  report_id uuid not null references private.reports (id) on delete cascade,
  at timestamptz not null default now(),
  decided_by text not null,
  action text not null,
  why text not null,
  target uuid
);
create table private.withdrawn (
  target uuid primary key,
  kind text not null check (kind in ('expense', 'member')),
  original jsonb not null,
  receipt_path text,
  report_id uuid references private.reports (id) on delete set null,
  at timestamptz not null default now()
);
create index on private.withdrawn (receipt_path);
create table private.blocked_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  report_id uuid references private.reports (id) on delete set null,
  at timestamptz not null default now()
);
alter table private.reports enable row level security;
alter table private.report_decisions enable row level security;
alter table private.withdrawn enable row level security;
alter table private.blocked_accounts enable row level security;
revoke all on private.reports, private.report_decisions, private.withdrawn, private.blocked_accounts from public, anon, authenticated;

create or replace function private.decision_inmutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Una decisión no se cambia: se toma otra' using errcode = '42501';
end;
$$;
create trigger t_inmutable before update on private.report_decisions for each row execute function private.decision_inmutable();

-- ---------- Abrir y cerrar ----------
create or replace function private.abrir_denuncias(p_on boolean, p_correo text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_on and (coalesce(p_correo, '') !~ '^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$'
               or lower(p_correo) ~ '(\.(example|test|invalid|localhost)|@example\.[a-z]+)$') then
    raise exception 'Hace falta un correo real que lea alguien' using errcode = '22023';
  end if;
  insert into private.estado (clave, valor) values ('denuncias', jsonb_build_object('abierto', p_on, 'correo', case when p_on then p_correo end))
  on conflict (clave) do update set valor = excluded.valor, at = now();
end;
$$;

create or replace function public.canal_de_denuncias()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('abierto', (e.valor ->> 'abierto')::boolean, 'correo', e.valor ->> 'correo')
                   from private.estado e where e.clave = 'denuncias'), '{"abierto": false, "correo": null}'::jsonb);
$$;

create or replace function private.exigir_canal()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.canal_de_denuncias() ->> 'abierto')::boolean then
    raise exception 'Las denuncias todavía no están abiertas' using errcode = '22023';
  end if;
end;
$$;

create or replace function private.nueva_referencia()
returns text language sql volatile set search_path = '' as $$
  select upper(substr(x, 1, 5) || '-' || substr(x, 6, 5)) from (select md5(gen_random_uuid()::text) as x) y;
$$;

-- ---------- Denunciar ----------
-- Desde la app: un gasto o una persona de un grupo mío.
create or replace function public.denunciar(p_reason text, p_client_key uuid, p_expense uuid default null, p_member uuid default null,
                                            p_description text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  gid uuid;
  foto jsonb;
  ref text;
begin
  perform private.exigir_canal();
  if p_client_key is null then raise exception 'Falta la clave del envío' using errcode = '22023'; end if;
  select r.reference into ref from private.reports r where r.client_key = p_client_key and r.reporter = uid;
  if ref is not null then return ref; end if;
  if (p_expense is null) = (p_member is null) then raise exception 'Indica qué quieres denunciar' using errcode = '22023'; end if;
  if p_reason is null or p_reason not in ('acoso', 'amenazas', 'datos', 'imagen', 'falso', 'otro') then
    raise exception 'Elige un motivo' using errcode = '22023';
  end if;
  if p_expense is not null then
    select e.group_id, private.ledger_doc('expense', e.id) || jsonb_build_object('created_by', e.created_by) into gid, foto
    from public.expenses e where e.id = p_expense;
  else
    select m.group_id, jsonb_build_object('display_name', m.display_name, 'user_id', m.user_id, 'role', m.role) into gid, foto
    from public.group_members m where m.id = p_member and m.user_id is distinct from uid;
  end if;
  if gid is null or not private.is_group_member(gid) then
    raise exception 'No encontramos lo que quieres denunciar' using errcode = '42501';
  end if;
  insert into private.reports (reference, client_key, reporter, group_id, target_kind, target_id, reason, body, snapshot)
  values (private.nueva_referencia(), p_client_key, uid, gid, case when p_expense is null then 'member' else 'expense' end,
          coalesce(p_expense, p_member), p_reason, nullif(left(btrim(coalesce(p_description, '')), 2000), ''), foto)
  returning reference into ref;
  return ref;
end;
$$;

-- Sin cuenta, o por algo que no está en un grupo mío. p_label: dónde está. p_note: correo, si quiere que se le escriba.
create or replace function public.denunciar_sin_cuenta(p_reason text, p_label text, p_description text, p_client_key uuid, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  ref text;
  correo text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform private.exigir_canal();
  if p_client_key is null then raise exception 'Falta la clave del envío' using errcode = '22023'; end if;
  select r.reference into ref from private.reports r where r.client_key = p_client_key and r.target_id is null;
  if ref is not null then return ref; end if;
  if p_reason is null or p_reason not in ('acoso', 'amenazas', 'datos', 'imagen', 'falso', 'oponerse', 'recurso', 'otro') then
    raise exception 'Elige un motivo' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_label, ''))) < 3 then raise exception 'Di dónde está: el grupo, la persona o el enlace' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_description, ''))) < 10 then raise exception 'Cuenta qué pasa, aunque sea en una frase' using errcode = '22023'; end if;
  if correo is not null and (length(correo) > 200 or correo !~ '^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$') then
    raise exception 'Ese correo no parece válido' using errcode = '22023';
  end if;
  insert into private.reports (reference, client_key, reporter, contact, place, reason, body)
  values (private.nueva_referencia(), p_client_key, (select auth.uid()), correo, left(btrim(p_label), 300), p_reason, left(btrim(p_description), 2000))
  returning reference into ref;
  return ref;
end;
$$;

-- La respuesta, con la referencia. Ni qué se denunció ni a quién: puede mirar otra persona por encima del hombro.
-- No es «stable» a propósito: así cuenta para el límite por conexión y no se puede ir probando.
create or replace function public.consultar_denuncia(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  limpio text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
begin
  return (select jsonb_build_object('created_at', r.created_at, 'status', r.status, 'outcome', r.outcome, 'answer', r.answer, 'decided_at', r.decided_at)
          from private.reports r where length(limpio) = 10 and r.reference = substr(limpio, 1, 5) || '-' || substr(limpio, 6, 5));
end;
$$;

-- Para «Descargar mis datos».
create or replace function public.mis_denuncias()
returns table (reference text, created_at timestamptz, target_kind text, place text, reason text, body text, contact text,
               status text, outcome text, answer text, decided_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.reference, r.created_at, r.target_kind, r.place, r.reason, r.body, r.contact, r.status, r.outcome, r.answer, r.decided_at
  from private.reports r where r.reporter = (select auth.uid()) order by r.created_at;
$$;

-- ---------- Ocultar: textos y recibo fuera, importes intactos ----------
create or replace function private.retirado(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.withdrawn w where w.target = p_id);
$$;
create or replace function private.recibo_retirado(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.withdrawn w where w.receipt_path = p_name);
$$;
create or replace function private.cuenta_bloqueada(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.blocked_accounts b where b.user_id = p_user);
$$;

-- Igual que en 20261223091000_sin_mensajes, más el texto con el que easycounts tapa lo retirado.
create or replace function private.guard_no_messages()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n jsonb := to_jsonb(new);
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  gid uuid := coalesce((n ->> 'group_id')::uuid, (select e.group_id from public.expenses e where e.id = (n ->> 'expense_id')::uuid));
  col text;
begin
  if not private.no_messages(gid) then return new; end if;
  -- Lo que escribe easycounts (plazos, disputa retirada) no es un mensaje de nadie.
  if tg_table_name = 'expense_messages' and n ->> 'kind' in ('system', 'withdrawn') then return new; end if;
  foreach col in array array['note', 'body', 'reason', 'deleted_reason', 'void_reason', 'decision_reason'] loop
    if n ->> col is not null and n ->> col is distinct from o ->> col
       and (col = 'note' or not (n ->> col = any (private.neutral_phrases() || 'Contenido retirado'::text))) then
      raise exception 'Este grupo funciona sin mensajes: elige un motivo de la lista y no añadas notas'
        using errcode = '22023';
    end if;
  end loop;
  return new;
end;
$$;

create or replace function private.ocultar(p_target uuid, p_report uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  e public.expenses;
  m public.group_members;
  tapa constant text := 'Contenido retirado';
begin
  if private.retirado(p_target) then return; end if;
  select * into e from public.expenses where id = p_target for update;
  if e.id is not null then
    insert into private.withdrawn (target, kind, receipt_path, report_id, original) values (e.id, 'expense', e.receipt_path, p_report, jsonb_build_object(
      'description', e.description, 'note', e.note, 'deleted_reason', e.deleted_reason,
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'body', x.body)), '[]') from public.expense_messages x where x.expense_id = e.id and x.kind <> 'system'),
      'reasons', (select coalesce(jsonb_agg(jsonb_build_object('member_id', a.member_id, 'reason', a.reason)), '[]') from public.expense_approvals a where a.expense_id = e.id and a.reason is not null)));
    update public.expenses set description = tapa, note = null, deleted_reason = null, receipt_path = null where id = e.id;
    update public.expense_messages set body = tapa where expense_id = e.id and kind <> 'system';
    update public.expense_approvals set reason = tapa where expense_id = e.id and reason is not null;
    insert into public.expense_messages (expense_id, group_id, kind, body)
    values (e.id, e.group_id, 'system', 'easycounts ha retirado textos de este gasto que incumplían las condiciones. Los importes no cambian.');
    if e.receipt_path is not null then
      insert into private.receipt_removals (path) values (e.receipt_path) on conflict (path) do nothing;
    end if;
    return;
  end if;
  select * into m from public.group_members where id = p_target for update;
  if m.id is null then raise exception 'No hay ningún gasto ni persona con ese identificador' using errcode = 'P0002'; end if;
  insert into private.withdrawn (target, kind, report_id, original) values (m.id, 'member', p_report, jsonb_build_object(
    'display_name', m.display_name, 'avatar_url', (select p.avatar_url from public.profiles p where p.id = m.user_id)));
  update public.group_members set display_name = 'Persona' where id = m.id or (m.user_id is not null and user_id = m.user_id);
  update public.profiles set display_name = 'Persona', avatar_url = null where id = m.user_id;
end;
$$;

create or replace function private.mostrar(p_target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  w private.withdrawn;
  x jsonb;
  u uuid;
  tapa constant text := 'Contenido retirado';
begin
  select * into w from private.withdrawn where target = p_target for update;
  if w.target is null then raise exception 'Eso no está oculto' using errcode = 'P0002'; end if;
  if w.kind = 'expense' then
    update public.expenses set description = w.original ->> 'description', note = w.original ->> 'note', deleted_reason = w.original ->> 'deleted_reason' where id = w.target;
    for x in select * from jsonb_array_elements(w.original -> 'messages') loop
      update public.expense_messages set body = x ->> 'body' where id = (x ->> 'id')::uuid and body = tapa;
    end loop;
    for x in select * from jsonb_array_elements(w.original -> 'reasons') loop
      update public.expense_approvals set reason = x ->> 'reason' where expense_id = w.target and member_id = (x ->> 'member_id')::uuid and reason = tapa;
    end loop;
    -- El recibo no vuelve: puede que el archivo ya no exista.
  else
    select m.user_id into u from public.group_members m where m.id = w.target;
    update public.group_members set display_name = w.original ->> 'display_name' where id = w.target or (u is not null and user_id = u);
    update public.profiles set display_name = w.original ->> 'display_name', avatar_url = w.original ->> 'avatar_url' where id = u;
  end if;
  delete from private.withdrawn where target = w.target;
end;
$$;

-- Lo retirado tampoco se lee en el registro encadenado ni en la auditoría, que guardan cómo estaba cada cosa. La cadena no
-- se toca: sigue íntegra y easycounts puede comprobarla.
create policy "retirado: fuera del registro" on public.ledger_chain as restrictive for select to authenticated using (not private.retirado(entity_id));
create policy "retirado: fuera de la auditoría" on public.audit_log as restrictive for select to authenticated
  using (not private.retirado(entity_id) and not private.retirado(private.uuid_or_null(data ->> 'expense_id')));
create policy "retirado: el recibo no se abre" on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'receipts' or not private.recibo_retirado(name));
create policy "bloqueada: no sube archivos" on storage.objects as restrictive for insert to authenticated
  with check (not private.cuenta_bloqueada((select auth.uid())));
create policy "bloqueada: no cambia archivos" on storage.objects as restrictive for update to authenticated
  using (not private.cuenta_bloqueada((select auth.uid())));

-- ---------- Responder ----------
create or replace function private.denuncias_pendientes()
returns table (reference text, recibida timestamptz, motivo text, que text, donde text, texto text, contacto text, como_estaba jsonb)
language sql stable security definer set search_path = '' as $$
  select r.reference, r.created_at, r.reason, coalesce(r.target_kind || ' ' || r.target_id, 'formulario público'), r.place, r.body, r.contact, r.snapshot
  from private.reports r where r.status = 'recibida' order by (r.reason in ('amenazas', 'imagen')) desc, r.created_at;
$$;

-- p_accion: nada, ocultar, mostrar, bloquear o desbloquear. p_motivo es interno; p_respuesta la lee quien denunció.
-- p_sobre: el gasto o la persona, cuando la denuncia llegó por el formulario público o no apunta a lo que hay que tocar.
create or replace function private.resolver_denuncia(p_ref text, p_accion text, p_motivo text, p_quien text, p_respuesta text default null, p_sobre uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r private.reports;
  sobre uuid;
  cuenta uuid;
begin
  select * into r from private.reports where reference = upper(btrim(p_ref)) for update;
  if r.id is null then raise exception 'No hay ninguna denuncia con esa referencia' using errcode = 'P0002'; end if;
  if p_accion is null or p_accion not in ('nada', 'ocultar', 'mostrar', 'bloquear', 'desbloquear') then
    raise exception 'La acción es nada, ocultar, mostrar, bloquear o desbloquear' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_motivo, ''))) < 10 or btrim(coalesce(p_quien, '')) = '' then
    raise exception 'Escribe por qué y quién lo decide' using errcode = '22023';
  end if;
  sobre := coalesce(p_sobre, r.target_id);
  if p_accion <> 'nada' and sobre is null then raise exception 'Di sobre qué gasto o persona' using errcode = '22023'; end if;
  if p_accion = 'ocultar' then perform private.ocultar(sobre, r.id);
  elsif p_accion = 'mostrar' then perform private.mostrar(sobre);
  elsif p_accion in ('bloquear', 'desbloquear') then
    -- De un gasto, quien lo apuntó.
    cuenta := coalesce((select e.created_by from public.expenses e where e.id = sobre), (select m.user_id from public.group_members m where m.id = sobre));
    if cuenta is null then raise exception 'Esa persona no tiene cuenta' using errcode = '22023'; end if;
    if p_accion = 'bloquear' then
      insert into private.blocked_accounts (user_id, report_id) values (cuenta, r.id) on conflict (user_id) do nothing;
    else
      delete from private.blocked_accounts where user_id = cuenta;
    end if;
  end if;
  insert into private.report_decisions (report_id, decided_by, action, why, target) values (r.id, btrim(p_quien), p_accion, btrim(p_motivo), case when p_accion <> 'nada' then sobre end);
  update private.reports set status = 'resuelta', outcome = p_accion, answer = nullif(btrim(coalesce(p_respuesta, '')), ''), decided_at = now() where id = r.id;
end;
$$;

revoke execute on function private.decision_inmutable(), private.abrir_denuncias(boolean, text), private.exigir_canal(), private.nueva_referencia(),
  private.retirado(uuid), private.recibo_retirado(text), private.cuenta_bloqueada(uuid), private.ocultar(uuid, uuid), private.mostrar(uuid),
  private.denuncias_pendientes(), private.resolver_denuncia(text, text, text, text, text, uuid) from public, anon, authenticated;
-- Las usan las políticas de arriba. private no se expone por la API.
grant execute on function private.retirado(uuid), private.recibo_retirado(text), private.cuenta_bloqueada(uuid) to authenticated;
revoke execute on function public.canal_de_denuncias(), public.denunciar(text, uuid, uuid, uuid, text), public.denunciar_sin_cuenta(text, text, text, uuid, text),
  public.consultar_denuncia(text), public.mis_denuncias() from public, anon;
grant execute on function public.canal_de_denuncias(), public.denunciar_sin_cuenta(text, text, text, uuid, text), public.consultar_denuncia(text) to anon, authenticated;
grant execute on function public.denunciar(text, uuid, uuid, uuid, text), public.mis_denuncias() to authenticated;

-- ---------- La puerta única, también para las cuentas bloqueadas ----------
-- Igual que en 20261227200000_edad_y_prueba, más el bloqueo y los límites de las denuncias.
create or replace function private.antes_de_peticion()
returns void language plpgsql security definer set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  quien text := (select auth.uid())::text;
  -- La primera de x-forwarded-for la puede escribir cualquiera; cf-connecting-ip la pone la red de Supabase.
  ip text := coalesce(h ->> 'cf-connecting-ip', btrim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)));
  ruta text := coalesce(current_setting('request.path', true), '');
  fn text := substring(ruta from '/?rpc/([a-z_]+)$');
  ok boolean := true;
begin
  perform set_config('response.headers', '[{"Cache-Control": "no-store"}]', true);
  -- Falta decir que tiene 18 años o más: solo puede confirmarlo, ver lo suyo, mirar una invitación o marcharse.
  if quien is not null
     and coalesce(fn, regexp_replace(ruta, '^.*/', '')) not in ('profiles', 'consent_events', 'registrar_consentimientos',
       'confirmar_edad', 'borrar_mi_cuenta', 'borrar_mi_cuenta_invitado', 'ver_invitacion', 'registrar_eventos',
       'canal_de_denuncias', 'denunciar_sin_cuenta', 'consultar_denuncia')
     and exists (select 1 from public.profiles p where p.id = quien::uuid and p.must_confirm_age) then
    raise sqlstate 'PGRST' using
      message = json_build_object('code', 'edad_sin_confirmar', 'message', 'Confirma que tienes 18 años o más para continuar.')::text,
      detail = json_build_object('status', 403, 'headers', json_build_object('Cache-Control', 'no-store'))::text;
  end if;
  if current_setting('transaction_read_only') = 'on' or coalesce((select auth.jwt()) ->> 'role', '') = 'service_role' then return; end if;
  -- Cuenta bloqueada: ve lo suyo, se lo descarga, contesta a la decisión o se marcha. No cambia nada más.
  if quien is not null and private.cuenta_bloqueada(quien::uuid)
     and coalesce(fn, '') not in ('borrar_mi_cuenta', 'borrar_mi_cuenta_invitado', 'borrar_recibo', 'borrar_mis_recibos',
       'salir_del_grupo', 'denunciar', 'denunciar_sin_cuenta', 'consultar_denuncia', 'generar_informe', 'generar_recurrentes',
       'revisar_plazos', 'registrar_consentimientos', 'confirmar_edad', 'cambiar_marketing', 'borrar_token_push', 'registrar_eventos') then
    raise sqlstate 'PGRST' using
      message = json_build_object('code', 'cuenta_bloqueada', 'message', 'Tu cuenta está bloqueada: puedes ver y descargar lo tuyo, pero no hacer cambios.')::text,
      detail = json_build_object('status', 403, 'headers', json_build_object('Cache-Control', 'no-store'))::text;
  end if;
  begin
    if quien is not null then
      -- 600 al minuto: importar un año de gastos de golpe cabe.
      ok := private.gastar('u:' || quien, interval '1 minute', 600);
      ok := ok and case fn
        when 'crear_grupo' then private.gastar('g:' || quien, interval '1 hour', 30)
        when 'crear_invitacion' then private.gastar('i:' || quien, interval '1 hour', 60)
        when 'pedir_entrada' then private.gastar('e:' || quien, interval '1 hour', 30)
        when 'generar_informe' then private.gastar('f:' || quien, interval '1 hour', 60)
        when 'proponer_mediador' then private.gastar('m:' || quien, interval '1 hour', 20)
        when 'denunciar' then private.gastar('d:' || quien, interval '1 hour', 20)
        else true end;
    end if;
    if ip <> '' then
      ok := private.gastar('c:' || ip, interval '1 minute', 3000) and ok;
      if fn = 'ver_como_mediador' then ok := private.gastar('v:' || ip, interval '1 hour', 120) and ok; end if;
      if fn = 'denunciar_sin_cuenta' then ok := private.gastar('s:' || ip, interval '1 hour', 10) and ok; end if;
      if fn = 'consultar_denuncia' then ok := private.gastar('r:' || ip, interval '1 hour', 60) and ok; end if;
    end if;
  exception when others then
    ok := true;
  end;
  if not ok then
    raise sqlstate 'PGRST' using
      message = json_build_object('code', '429', 'message', 'Demasiadas peticiones seguidas. Espera un momento y vuelve a intentarlo.')::text,
      detail = json_build_object('status', 429, 'headers', json_build_object('Retry-After', '60'))::text;
  end if;
end;
$$;

-- ---------- Tarea diaria ----------
-- Igual que en 20261227220000_recibos_y_descarga, más las denuncias resueltas hace más de un año (plazo propuesto; lo
-- confirma el abogado). Las que nadie ha contestado no se borran solas.
create or replace function private.tareas_diarias()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g record; apuntados integer := 0; plazos integer := 0; fallos integer := 0; limpio jsonb; grupos integer := 0; salida jsonb;
begin
  for g in select id from public.groups where archived_at is null order by id loop
    begin
      apuntados := apuntados + private.generar_recurrentes_de(g.id);
      plazos := plazos + private.revisar_plazos_de(g.id);
    exception when others then
      fallos := fallos + 1;
      raise warning 'Tarea diaria: el grupo % ha fallado: %', g.id, sqlerrm;
    end;
  end loop;
  begin
    limpio := private.limpiar();
  exception when others then
    fallos := fallos + 1;
    raise warning 'Tarea diaria: la limpieza ha fallado: %', sqlerrm;
  end;
  begin
    -- 90 días de margen: si todos se fueron por error, da tiempo a pedir que se recupere.
    grupos := private.borrar_grupos_sin_nadie(90);
    delete from private.outbox where done_at < now() - interval '7 days';
  exception when others then
    fallos := fallos + 1;
    raise warning 'Tarea diaria: borrar grupos sin nadie ha fallado: %', sqlerrm;
  end;
  begin
    delete from private.consent_proofs where account_deleted_at < now() - interval '3 years';
  exception when others then
    fallos := fallos + 1;
    raise warning 'Tarea diaria: borrar pruebas de aceptación antiguas ha fallado: %', sqlerrm;
  end;
  begin
    -- El archivo lo borra la app en el momento. Si no pudo, se encarga a la bandeja; si ya no está, la petición sobra.
    delete from private.receipt_removals r
     where not exists (select 1 from storage.objects o where o.bucket_id = 'receipts' and o.name = r.path);
    perform private.encolar('borrar_archivo', 'borrar:' || r.path, jsonb_build_object('bucket', 'receipts', 'path', r.path))
    from private.receipt_removals r where r.asked_at < now() - interval '1 hour';
  exception when others then
    fallos := fallos + 1;
    raise warning 'Tarea diaria: encargar el borrado de recibos ha fallado: %', sqlerrm;
  end;
  begin
    delete from private.reports where status = 'resuelta' and decided_at < now() - interval '1 year';
  exception when others then
    fallos := fallos + 1;
    raise warning 'Tarea diaria: borrar denuncias antiguas ha fallado: %', sqlerrm;
  end;
  perform private.cambiar_sal();
  salida := jsonb_build_object('grupos_borrados', grupos, 'integridad', private.integridad(), 'recurrentes', apuntados, 'plazos', plazos, 'limpieza', limpio, 'fallos', fallos);
  insert into private.estado (clave, valor) values ('diaria', salida)
  on conflict (clave) do update set valor = excluded.valor, at = now();
  return salida;
end;
$$;

-- ---------- Vigilancia ----------
-- Igual que en 20261224091147_limites_y_salud, más las denuncias sin contestar: a los tres días deja de estar «bien».
create or replace function public.salud()
returns jsonb language sql stable security definer set search_path = '' as $$
  with cola as (
    select count(*) filter (where dead_at is not null) as apartados,
           count(*) filter (where dead_at is null) as pendientes,
           coalesce(extract(epoch from now() - min(created_at) filter (where dead_at is null))::integer, 0) as espera_s
    from private.outbox where done_at is null
  ),
  diaria as (select valor, at from private.estado where clave = 'diaria'),
  den as (select count(*) as pendientes, coalesce(extract(epoch from now() - min(created_at))::integer / 3600, 0) as espera_h
          from private.reports where status = 'recibida'),
  r as (
    select c.*, d.valor as ultima, d.at as ultima_at, (d.at is null or d.at < now() - interval '26 hours') as diaria_parada
    from cola c left join diaria d on true
  )
  select jsonb_build_object(
    'bien', not r.diaria_parada and r.apartados = 0 and r.espera_s < 3600 and coalesce((r.ultima ->> 'fallos')::integer, 0) = 0
      and not exists (select 1 from jsonb_each_text(coalesce(r.ultima -> 'integridad', '{}')) x where x.value <> '0')
      and den.espera_h < 72,
    'cola', jsonb_build_object('pendientes', r.pendientes, 'apartados', r.apartados, 'espera_s', r.espera_s),
    'diaria_parada', r.diaria_parada, 'diaria_at', r.ultima_at, 'diaria', r.ultima,
    'denuncias', jsonb_build_object('pendientes', den.pendientes, 'espera_h', den.espera_h))
  from r, den;
$$;
