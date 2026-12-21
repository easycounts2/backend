-- Fase 1 · Métricas de producto sin datos personales.
--
-- Qué guarda: eventos del catálogo cerrado de la app (src/lib/analytics/catalog.ts), con propiedades de
-- lista cerrada, sí/no o tramo de duración, y un identificador aleatorio de instalación.
-- Qué NO guarda: usuario, email, grupo, importes, conceptos, IP ni texto libre. Nadie puede leer la tabla
-- desde la app (RLS sin políticas); solo el panel de Supabase o consultas de servicio.
-- La app solo envía si la persona activó las métricas.

create table public.product_events (
  id bigint generated always as identity primary key,
  name text not null,
  props jsonb not null default '{}'::jsonb,
  install uuid not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  constraint product_events_props_object check (jsonb_typeof(props) = 'object')
);

comment on table public.product_events is
  'Métricas de producto con permiso. Sin datos personales: ni usuario, ni grupo, ni importes, ni conceptos.';

create index product_events_name_day on public.product_events (name, occurred_at);
create index product_events_install on public.product_events (install, occurred_at);

alter table public.product_events enable row level security;
revoke all on public.product_events from anon, authenticated;

-- Catálogo copiado de la app. Una prueba de la app comprueba que coincide (catalogSql.test.ts).
-- BEGIN CATALOG
create or replace function private.event_catalog() returns jsonb
language sql immutable set search_path = '' as $cat$
select '{"welcome_viewed":{"lang":["es","en"]},"demo_opened":{},"signup_started":{"method":["email","google","apple","passkey"]},"signup_completed":{"method":["email","google","apple","passkey"],"duration":"duration"},"onboarding_answered":{"step":["who","split","start"],"answer":["coparenting","couple","flat","family","trip","friends","other","equal","percent","shares","exact","manual","bank"],"skipped":"bool"},"onboarding_completed":{"template":["coparenting","couple","flat","family","trip","friends","other"],"skipped_all":"bool","duration":"duration"},"group_created":{"template":["coparenting","couple","flat","family","trip","friends","other"],"first":"bool"},"invite_shared":{"channel":["link","qr","system"],"role":["admin","member","observer"]},"invite_accepted":{"role":["admin","member","observer"]},"expense_created":{"first":"bool","split":["equal","percent","shares","exact"],"payers":["one","many"],"source":["manual","bank","recurring","import"],"receipt":"bool","duration":"duration"},"expense_decided":{"decision":["accepted","rejected"],"first":"bool"},"settlement_recorded":{"method":["efectivo","bizum","transferencia","tarjeta","otro"],"duration":"duration"},"settlement_confirmed":{},"app_opened":{"theme":["light","dark"]},"export_done":{"format":["csv","pdf"],"duration":"duration"},"account_deleted":{"reason":["not_needed","privacy","price","other","none"]}}'::jsonb
$cat$;
-- END CATALOG

create or replace function private.duration_buckets() returns text[]
language sql immutable set search_path = '' as $$
  select array['<10s', '<30s', '<60s', '<90s', '<180s', '<600s', '>=600s']
$$;

-- Limpia las propiedades igual que la app: descarta claves y valores fuera del catálogo.
create or replace function private.clean_event_props(p_name text, p_props jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  spec jsonb := private.event_catalog() -> p_name;
  out jsonb := '{}'::jsonb;
  k text;
  v jsonb;
  s jsonb;
begin
  if spec is null or p_props is null or jsonb_typeof(p_props) <> 'object' then
    return out;
  end if;
  for k, v in select key, value from jsonb_each(p_props) loop
    s := spec -> k;
    continue when s is null;
    if s = '"bool"'::jsonb then
      if jsonb_typeof(v) = 'boolean' then out := out || jsonb_build_object(k, v); end if;
    elsif s = '"duration"'::jsonb then
      if jsonb_typeof(v) = 'string' and (v #>> '{}') = any (private.duration_buckets()) then
        out := out || jsonb_build_object(k, v);
      end if;
    elsif jsonb_typeof(s) = 'array' then
      if jsonb_typeof(v) = 'string' and s @> jsonb_build_array(v) then
        out := out || jsonb_build_object(k, v);
      end if;
    end if;
  end loop;
  return out;
end;
$$;

-- Recibe un lote de la app: [{ name, props, at, install }]. Devuelve cuántos guardó.
-- Como mucho 50 por llamada; eventos desconocidos o mal formados se descartan sin error.
-- La fecha del cliente se acepta si está a menos de 7 días de la del servidor; si no, se usa la del servidor.
create or replace function public.registrar_eventos(p_events jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb;
  n integer := 0;
  v_install uuid;
  v_at timestamptz;
begin
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    return 0;
  end if;
  if jsonb_array_length(p_events) > 50 then
    raise exception 'Demasiados eventos en un envío' using errcode = '22023';
  end if;
  for e in select value from jsonb_array_elements(p_events) loop
    continue when jsonb_typeof(e) <> 'object';
    continue when not (private.event_catalog() ? coalesce(e ->> 'name', ''));
    begin
      v_install := (e ->> 'install')::uuid;
    exception when others then
      continue;
    end;
    continue when v_install is null;
    begin
      v_at := (e ->> 'at')::timestamptz;
    exception when others then
      v_at := null;
    end;
    if v_at is null or v_at < now() - interval '7 days' or v_at > now() + interval '7 days' then
      v_at := now();
    end if;
    insert into public.product_events (name, props, install, occurred_at)
    values (e ->> 'name', private.clean_event_props(e ->> 'name', e -> 'props'), v_install, v_at);
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke all on function public.registrar_eventos(jsonb) from public;
grant execute on function public.registrar_eventos(jsonb) to anon, authenticated;
revoke all on function private.clean_event_props(text, jsonb) from public;
revoke all on function private.event_catalog() from public;
revoke all on function private.duration_buckets() from public;

-- Retención: los eventos se borran a los 13 meses. Se llama a mano o desde una tarea programada.
create or replace function private.purgar_eventos() returns integer
language sql security definer set search_path = '' as $$
  with d as (delete from public.product_events where occurred_at < now() - interval '13 months' returning 1)
  select count(*)::integer from d
$$;
revoke all on function private.purgar_eventos() from public;
