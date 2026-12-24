-- =====================================================================
-- easycounts · Bandeja de salida (outbox transaccional)
--
-- Lo que tiene que pasar DESPUÉS de un cambio (avisar, borrar un archivo, revisar un recibo) se apunta en la misma
-- transacción que el cambio: si el cambio se deshace, el encargo también; si se guarda, no se pierde.
-- Un trabajador (supabase/functions/bandeja) lo recoge, lo hace y lo cierra. Si se cae a mitad, otro lo retoma a los
-- 2 minutos. Reintenta con espera creciente y a los 8 intentos lo aparta para que alguien lo mire.
--
-- Privacidad: el encargo lleva identificadores, nunca nombres, conceptos ni importes. A quién se avisa se decide al
-- entregar, no al apuntar: quien ha salido del grupo o lo ha silenciado entre medias no recibe nada.
-- Sin móvil con avisos activados no se apunta nada, así que mientras no se despliegue el trabajador no se acumula.
--
-- Prueba: bandeja_test.sql y bandeja_concurrencia_test.sh. Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================
create table private.outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('aviso', 'borrar_archivo', 'revisar_recibo')),
  -- El mismo hecho no se encarga dos veces.
  dedupe text not null unique,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  attempts integer not null default 0,
  lease_until timestamptz,
  done_at timestamptz,
  dead_at timestamptz,
  -- Código corto, nunca el texto del error: podría llevar datos.
  last_error text check (char_length(last_error) <= 40)
);
create index outbox_pendiente on private.outbox (available_at) where done_at is null and dead_at is null;
alter table private.outbox enable row level security;
revoke all on private.outbox from public, anon, authenticated;

create or replace function private.encolar(p_kind text, p_dedupe text, p_payload jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into private.outbox (kind, dedupe, payload) values (p_kind, p_dedupe, p_payload) on conflict (dedupe) do nothing;
$$;

-- p_notice null: no se puede silenciar por tipo (alguien pide entrar en el grupo).
create or replace function private.encolar_aviso(p_member uuid, p_notice public.notice_kind, p_text text, p_dedupe text)
returns void language sql security definer set search_path = '' as $$
  select private.encolar('aviso', p_dedupe || ':' || m.id, jsonb_build_object('member', m.id, 'notice', p_notice, 'text', p_text))
  from public.group_members m
  where m.id = p_member and m.left_at is null and m.user_id is distinct from (select auth.uid())
    and exists (select 1 from public.push_tokens t where t.user_id = m.user_id);
$$;

create or replace function private.avisar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m uuid;
begin
  if tg_table_name = 'expense_approvals' then
    perform private.encolar_aviso(new.member_id, 'expense_to_decide', 'decidir',
      format('decidir:%s:%s', new.expense_id, new.version));
  elsif tg_table_name = 'expenses' then
    select g.id into m from public.group_members g where g.group_id = new.group_id and g.user_id = new.created_by;
    perform private.encolar_aviso(m, 'expense_decided', new.status::text, format('estado:%s:%s', new.id, txid_current()));
  elsif tg_table_name = 'settlements' then
    if tg_op = 'INSERT' then
      perform private.encolar_aviso(new.to_member, 'settlement', 'cobro', 'pago:' || new.id);
    else
      perform private.encolar_aviso(new.from_member, 'settlement', 'confirmado', 'confirmado:' || new.id);
    end if;
  elsif tg_table_name = 'group_join_requests' then
    for m in select g.id from public.group_members g where g.group_id = new.group_id and g.role in ('owner', 'admin') loop
      perform private.encolar_aviso(m, null, 'entrada', 'entrada:' || new.id);
    end loop;
  end if;
  return null;
end;
$$;
create trigger t_avisar after insert on public.expense_approvals for each row when (new.decision is null) execute function private.avisar();
create trigger t_avisar after update of status on public.expenses for each row
  when (old.status is distinct from new.status and new.status in ('accepted', 'rejected', 'disputed')) execute function private.avisar();
create trigger t_avisar after insert on public.settlements for each row execute function private.avisar();
create trigger t_avisar_confirmado after update of confirmed_at on public.settlements for each row
  when (old.confirmed_at is null and new.confirmed_at is not null) execute function private.avisar();
create trigger t_avisar after insert on public.group_join_requests for each row execute function private.avisar();

-- El tipo real del archivo no lo puede mirar la base: se encarga cada vez que un gasto cambia de recibo.
create or replace function private.encargar_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.encolar('revisar_recibo', 'recibo:' || new.receipt_path,
    jsonb_build_object('bucket', 'receipts', 'path', new.receipt_path));
  return null;
end;
$$;
create trigger t_revisar_recibo after update of receipt_path on public.expenses for each row
  when (new.receipt_path is not null and new.receipt_path is distinct from old.receipt_path) execute function private.encargar_revision();

-- ---------- Lo que usa el trabajador (solo service_role) ----------
create or replace function public.bandeja_tomar(p_max integer default 20)
returns table (id uuid, kind text, intento integer, payload jsonb)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  o private.outbox;
  destinos jsonb;
begin
  -- Los que se han caído ocho veces sin llegar a cerrarse.
  update private.outbox x set dead_at = now(), last_error = coalesce(x.last_error, 'sin_cerrar')
   where x.done_at is null and x.dead_at is null and x.attempts >= 8 and coalesce(x.lease_until, now()) <= now();
  for o in
    select * from private.outbox x
    where x.done_at is null and x.dead_at is null and x.available_at <= now() and coalesce(x.lease_until, now()) <= now()
    order by x.available_at limit least(greatest(coalesce(p_max, 20), 1), 100)
    for update skip locked
  loop
    destinos := null;
    if o.kind = 'aviso' then
      -- Quién recibe el aviso se decide ahora.
      select jsonb_agg(jsonb_build_object('token', t.token, 'locale', p.locale)) into destinos
      from public.group_members m
      join public.push_tokens t on t.user_id = m.user_id
      join public.profiles p on p.id = m.user_id
      where m.id = (o.payload ->> 'member')::uuid and m.left_at is null
        and (o.payload ->> 'notice' is null or private.quiere_aviso(m.id, (o.payload ->> 'notice')::public.notice_kind));
      if destinos is null then
        update private.outbox x set done_at = now(), payload = '{}' where x.id = o.id;
        continue;
      end if;
    end if;
    update private.outbox x set attempts = x.attempts + 1, lease_until = now() + interval '2 minutes' where x.id = o.id;
    return query select o.id, o.kind, o.attempts + 1,
      case when o.kind = 'aviso' then jsonb_build_object('text', o.payload ->> 'text', 'to', destinos) else o.payload end;
  end loop;
end;
$$;

-- p_intento evita que un trabajador lento cierre lo que ya ha retomado otro.
create or replace function public.bandeja_cerrar(
  p_id uuid, p_intento integer, p_ok boolean, p_error text default null, p_tokens_muertos text[] default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_tokens_muertos is not null then delete from public.push_tokens where token = any (p_tokens_muertos); end if;
  update private.outbox set
    lease_until = null,
    done_at = case when p_ok then now() end,
    dead_at = case when not p_ok and attempts >= 8 then now() end,
    available_at = case when p_ok then available_at else now() + least(make_interval(mins => power(2, attempts)::integer), interval '6 hours') end,
    last_error = case when not p_ok then left(coalesce(p_error, 'error'), 40) end,
    payload = case when p_ok then '{}'::jsonb else payload end
  where id = p_id and attempts = p_intento and done_at is null and dead_at is null;
  return found;
end;
$$;

-- El archivo no era una foto ni un PDF: se quita del gasto y queda dicho.
create or replace function public.bandeja_retirar_recibo(p_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  e record;
begin
  for e in update public.expenses set receipt_path = null where receipt_path = p_path returning id, group_id loop
    insert into public.expense_messages (expense_id, group_id, member_id, kind, body)
    values (e.id, e.group_id, null, 'system', 'Se ha retirado un archivo adjunto que no era una foto ni un PDF.');
  end loop;
end;
$$;

revoke execute on function private.encolar(text, text, jsonb), private.encolar_aviso(uuid, public.notice_kind, text, text),
  private.avisar(), private.encargar_revision(), public.bandeja_tomar(integer),
  public.bandeja_cerrar(uuid, integer, boolean, text, text[]), public.bandeja_retirar_recibo(text)
  from public, anon, authenticated;
grant execute on function public.bandeja_tomar(integer), public.bandeja_cerrar(uuid, integer, boolean, text, text[]),
  public.bandeja_retirar_recibo(text) to service_role;
