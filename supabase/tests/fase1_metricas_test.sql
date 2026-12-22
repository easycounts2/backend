-- =====================================================================
-- Pruebas de métricas de producto:
--   · Solo se guardan eventos del catálogo y propiedades de lista cerrada.
--   · Importes, conceptos, emails e ids se descartan aunque se envíen.
--   · Nadie lee la tabla desde la app; anon y authenticated solo pueden enviar.
--   · Límite de 50 por envío y fechas absurdas corregidas.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

set local role anon;
select set_config('t.n', public.registrar_eventos('[
  {"name":"expense_created","install":"11111111-1111-4111-8111-111111111111","at":"2026-12-21T10:00:00Z",
   "props":{"first":true,"split":"equal","amount_cents":8420,"description":"Cena con Ana","group_id":"x","duration":"<30s"}},
  {"name":"settlement_recorded","install":"11111111-1111-4111-8111-111111111111",
   "props":{"method":"IBAN ES12 3456","duration":"42"}},
  {"name":"no_existe","install":"11111111-1111-4111-8111-111111111111","props":{}},
  {"name":"demo_opened","install":"no-es-uuid","props":{}},
  {"name":"demo_opened","install":"11111111-1111-4111-8111-111111111111","at":"1999-01-01T00:00:00Z","props":"texto"},
  "basura"
]'::jsonb)::text, true);
reset role;

do $$
declare
  r record;
begin
  if current_setting('t.n')::int <> 3 then
    raise exception 'Deberían guardarse 3 eventos válidos, se guardaron %', current_setting('t.n');
  end if;
  select props into r from public.product_events where name = 'expense_created';
  if r.props <> '{"first":true,"split":"equal","duration":"<30s"}'::jsonb then
    raise exception 'Propiedades no limpiadas: %', r.props;
  end if;
  if exists (select 1 from public.product_events where props::text ~* '8420|cena|iban|group_id|amount') then
    raise exception 'Se ha colado un importe, concepto o id';
  end if;
  if (select props from public.product_events where name = 'settlement_recorded') <> '{}'::jsonb then
    raise exception 'Método o duración fuera de lista deberían descartarse';
  end if;
  if (select occurred_at from public.product_events where name = 'demo_opened') < now() - interval '1 minute' then
    raise exception 'Una fecha de 1999 debería sustituirse por la del servidor';
  end if;
end $$;

-- Nadie lee ni escribe la tabla directamente desde la app.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a9';
do $$
begin
  begin
    perform 1 from public.product_events limit 1;
    raise exception 'authenticated no debería poder leer product_events';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.product_events (name, install, occurred_at) values ('demo_opened', gen_random_uuid(), now());
    raise exception 'authenticated no debería poder insertar directamente';
  exception when insufficient_privilege then null;
  end;
  begin
    perform private.purgar_eventos();
    raise exception 'authenticated no debería poder purgar';
  exception when insufficient_privilege then null;
  end;
end $$;

-- La entrada: iniciada, completada, saltada (y en qué segundo) y su efecto en el primer grupo.
do $$
declare v_n integer;
begin
  v_n := public.registrar_eventos('[
    {"name":"film_started","install":"33333333-3333-4333-8333-333333333333","props":{"mode":"film"}},
    {"name":"film_skipped","install":"33333333-3333-4333-8333-333333333333","props":{"mode":"film","second":"1","name":"Ana"}},
    {"name":"group_created","install":"33333333-3333-4333-8333-333333333333","props":{"template":"flat","first":true,"film":"skipped"}}
  ]'::jsonb);
  if v_n <> 3 then raise exception 'La entrada debería guardar 3 eventos, guardó %', v_n; end if;
end $$;
reset role;
do $$
begin
  if (select props from public.product_events where name = 'film_skipped') <> '{"mode":"film","second":"1"}'::jsonb then
    raise exception 'film_skipped debería guardar solo modo y segundo';
  end if;
  if (select props ->> 'film' from public.product_events where name = 'group_created' and install = '33333333-3333-4333-8333-333333333333') <> 'skipped' then
    raise exception 'group_created debería guardar cómo acabó la entrada';
  end if;
end $$;
set role authenticated;

-- Límite por envío.
do $$
begin
  begin
    perform public.registrar_eventos((select jsonb_agg('{"name":"demo_opened","install":"11111111-1111-4111-8111-111111111111"}'::jsonb) from generate_series(1, 51)));
    raise exception 'Más de 50 eventos deberían rechazarse';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

-- Retención de 13 meses.
insert into public.product_events (name, install, occurred_at) values ('demo_opened', gen_random_uuid(), now() - interval '14 months');
do $$
begin
  if private.purgar_eventos() <> 1 then
    raise exception 'La purga debería borrar solo lo de más de 13 meses';
  end if;
end $$;

rollback;
\echo 'fase1_metricas_test: OK'
