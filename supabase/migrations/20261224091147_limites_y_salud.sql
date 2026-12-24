-- =====================================================================
-- easycounts · Límites por persona y conexión, y vigilancia (24/12/2026)
--
-- LÍMITES. Toda petición de la app entra por PostgREST. private.antes_de_peticion se ejecuta antes de cada una: es
-- nuestra puerta única, sin un servidor más que mantener. Cuenta escrituras por minuto y por hora, por persona y por
-- conexión, y responde 429. También pide que ninguna respuesta se guarde en cachés intermedias.
--   · No guarda IP ni cuentas: solo una huella con una sal que cambia cada día. Se borra al día siguiente.
--   · Las conexiones compartidas (una casa, un operador móvil) tienen un tope mucho más alto que una persona.
--   · Lo que falla se deshace, y con ello su cuenta: esto frena el abuso que escribe, no los intentos fallidos. Los
--     enlaces llevan 192 bits al azar, así que probar a ciegas no lleva a nada. El acceso lo limita Supabase Auth.
--   · Si contar falla, la petición sigue: un fallo aquí no puede dejar a nadie sin sus cuentas.
-- Este archivo solo la crea. La enciende el siguiente, para poder apagarla sin tocar nada más.
--
-- VIGILANCIA. La tarea diaria deja constancia de que ha corrido y comprueba registros y cuadres de todos los grupos.
-- public.salud(), solo para la clave del servidor, lo resume en números: ni grupos, ni personas, ni importes.
--
-- Prueba: limites_y_salud_test.sql y scripts/e2e/atacante.cjs. Vuelta atrás: docs/MARCHA_ATRAS.md.
-- =====================================================================
create table private.estado (
  clave text primary key,
  valor jsonb not null,
  at timestamptz not null default now()
);
alter table private.estado enable row level security;
revoke all on private.estado from public, anon, authenticated;

-- Sin registro de escritura anticipada: son contadores de usar y tirar.
create unlogged table private.request_usage (
  quien text not null,
  ventana timestamptz not null,
  n integer not null default 1,
  primary key (quien, ventana)
);
alter table private.request_usage enable row level security;
revoke all on private.request_usage from public, anon, authenticated;

create or replace function private.gastar(p_quien text, p_cada interval, p_max integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  sal text := (select valor ->> 'sal' from private.estado where clave = 'sal');
  v timestamptz := date_bin(p_cada, now(), '2026-01-01');
  usados integer;
begin
  insert into private.request_usage as u (quien, ventana)
  values (encode(sha256(convert_to(coalesce(sal, '') || p_quien, 'UTF8')), 'hex'), v)
  on conflict (quien, ventana) do update set n = u.n + 1 returning u.n into usados;
  return usados <= p_max;
end;
$$;

create or replace function private.antes_de_peticion()
returns void language plpgsql security definer set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  quien text := (select auth.uid())::text;
  -- La primera de x-forwarded-for la puede escribir cualquiera; cf-connecting-ip la pone la red de Supabase.
  ip text := coalesce(h ->> 'cf-connecting-ip', btrim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)));
  fn text := substring(coalesce(current_setting('request.path', true), '') from '/?rpc/([a-z_]+)$');
  ok boolean := true;
begin
  perform set_config('response.headers', '[{"Cache-Control": "no-store"}]', true);
  if current_setting('transaction_read_only') = 'on' or coalesce((select auth.jwt()) ->> 'role', '') = 'service_role' then return; end if;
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
        else true end;
    end if;
    if ip <> '' then
      ok := private.gastar('c:' || ip, interval '1 minute', 3000) and ok;
      if fn = 'ver_como_mediador' then ok := private.gastar('v:' || ip, interval '1 hour', 120) and ok; end if;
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
revoke execute on function private.gastar(text, interval, integer), private.antes_de_peticion() from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.antes_de_peticion() to anon, authenticated, service_role;

create or replace function private.cambiar_sal()
returns void language sql security definer set search_path = '' as $$
  insert into private.estado (clave, valor) values ('sal', jsonb_build_object('sal', gen_random_uuid()::text || gen_random_uuid()::text))
  on conflict (clave) do update set valor = excluded.valor, at = now();
  delete from private.request_usage where ventana < now() - interval '1 day';
$$;
select private.cambiar_sal();

-- ---------- Integridad de todos los grupos ----------
create or replace function private.integridad()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'registros_rotos', (select count(*) from public.groups g where not (private.ledger_check(g.id) ->> 'intact')::boolean),
    'permisos_rotos', (select count(*) from public.groups g where not (private.access_check(g.id) ->> 'intact')::boolean),
    'gastos_descuadrados', (select count(*) from public.expenses e
      where e.group_amount_cents <> (select coalesce(sum(p.amount_cents), 0) from public.expense_payers p where p.expense_id = e.id)
         or e.group_amount_cents <> (select coalesce(sum(s.amount_cents), 0) from public.expense_shares s where s.expense_id = e.id)),
    'saldos_que_no_suman_cero', (select count(*) from public.groups g where (select coalesce(sum(b.net_cents), 0) from private.group_balances(g.id) b) <> 0));
$$;

create or replace function public.salud()
returns jsonb language sql stable security definer set search_path = '' as $$
  with cola as (
    select count(*) filter (where dead_at is not null) as apartados,
           count(*) filter (where dead_at is null) as pendientes,
           coalesce(extract(epoch from now() - min(created_at) filter (where dead_at is null))::integer, 0) as espera_s
    from private.outbox where done_at is null
  ),
  diaria as (select valor, at from private.estado where clave = 'diaria'),
  r as (
    select c.*, d.valor as ultima, d.at as ultima_at, (d.at is null or d.at < now() - interval '26 hours') as diaria_parada
    from cola c left join diaria d on true
  )
  select jsonb_build_object(
    'bien', not r.diaria_parada and r.apartados = 0 and r.espera_s < 3600 and coalesce((r.ultima ->> 'fallos')::integer, 0) = 0
      and not exists (select 1 from jsonb_each_text(coalesce(r.ultima -> 'integridad', '{}')) x where x.value <> '0'),
    'cola', jsonb_build_object('pendientes', r.pendientes, 'apartados', r.apartados, 'espera_s', r.espera_s),
    'diaria_parada', r.diaria_parada, 'diaria_at', r.ultima_at, 'diaria', r.ultima)
  from r;
$$;
revoke execute on function private.cambiar_sal(), private.integridad(), public.salud() from public, anon, authenticated;
grant execute on function public.salud() to service_role;

-- ---------- Tarea diaria ----------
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
  perform private.cambiar_sal();
  salida := jsonb_build_object('grupos_borrados', grupos, 'integridad', private.integridad(), 'recurrentes', apuntados, 'plazos', plazos, 'limpieza', limpio, 'fallos', fallos);
  insert into private.estado (clave, valor) values ('diaria', salida)
  on conflict (clave) do update set valor = excluded.valor, at = now();
  return salida;
end;
$$;
