-- Película de introducción: solo entran sus tres eventos, con propiedades de lista cerrada.
\set ON_ERROR_STOP on
begin;
set local role anon;
select set_config('t.n', public.registrar_eventos('[
  {"name":"intro_started","install":"22222222-2222-4222-8222-222222222222","props":{"film":"footage","replay":false,"name":"Ana"}},
  {"name":"intro_skipped","install":"22222222-2222-4222-8222-222222222222","props":{"film":"native","replay":true,"second":"1"}},
  {"name":"intro_skipped","install":"22222222-2222-4222-8222-222222222222","props":{"second":"1.37"}},
  {"name":"intro_completed","install":"22222222-2222-4222-8222-222222222222","props":{"film":"footage"}},
  {"name":"group_created","install":"22222222-2222-4222-8222-222222222222","props":{"template":"flat","first":true,"film":"skipped"}}
]'::jsonb)::text, true);
reset role;
do $$
begin
  if current_setting('t.n')::int <> 5 then raise exception 'Se esperaban 5 eventos'; end if;
  if (select props from public.product_events where name = 'intro_started') <> '{"film":"footage","replay":false}'::jsonb then
    raise exception 'El nombre no debería guardarse';
  end if;
  if (select count(*) from public.product_events where name = 'intro_skipped' and props ? 'second') <> 1 then
    raise exception 'El segundo solo se guarda si es entero y de la lista';
  end if;
  if (select props ->> 'film' from public.product_events where name = 'group_created') <> 'skipped' then
    raise exception 'group_created debería guardar cómo acabó la película';
  end if;
end $$;
rollback;
\echo 'pelicula_metricas_test: OK'
