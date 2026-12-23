-- =====================================================================
-- Tarea diaria, limpieza, límite de métricas y hora de España:
--   · Apunta recurrentes y vence plazos sin que nadie abra el grupo. Repetirla no duplica nada.
--   · Limpia lo caducado y no toca a quien está en un grupo.
--   · 500 eventos al día por instalación: lo que pasa se descarta.
--   · Ninguna función que use «hoy» se queda con la hora de Londres.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
alter table auth.users add column is_anonymous boolean not null default false,
  add column last_sign_in_at timestamptz, add column created_at timestamptz default now();
create table auth.sessions (user_id uuid, refreshed_at timestamp, updated_at timestamptz, created_at timestamptz);
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a8', 'ana-d@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-0000-0000000000b8', 'bruno-d@example.com', '{"display_name":"Bruno"}');
insert into auth.users (id, is_anonymous, last_sign_in_at) values
  ('00000000-0000-0000-0000-0000000000c1', true, now() - interval '100 days'),
  ('00000000-0000-0000-0000-0000000000c2', true, now() - interval '100 days'),
  ('00000000-0000-0000-0000-0000000000c3', true, now() - interval '100 days'),
  ('00000000-0000-0000-0000-0000000000c4', true, now() - interval '10 days');
insert into auth.sessions values ('00000000-0000-0000-0000-0000000000c3', now(), now(), now() - interval '100 days');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a8';
select set_config('t.g', public.crear_grupo('Piso', 'piso')::text, true);
reset role;
insert into public.group_members (group_id, user_id, display_name, role, left_at) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000000b8', 'Bruno', 'member', null),
  (current_setting('t.g')::uuid, '00000000-0000-0000-0000-0000000000c2', 'Invitada', 'observer', now());
select set_config('t.' || lower(display_name), id::text, true) from public.group_members
where group_id = current_setting('t.g')::uuid;
insert into public.group_invitations (group_id, token_hash, expires_at) values
  (current_setting('t.g')::uuid, 'vieja', now() - interval '91 days'),
  (current_setting('t.g')::uuid, 'reciente', now() - interval '10 days');
insert into public.product_events (name, install, occurred_at) values
  ('app_opened', gen_random_uuid(), now() - interval '14 months'), ('app_opened', gen_random_uuid(), now());

set local role authenticated;
select public.guardar_recurrente(current_setting('t.g')::uuid, 'Alquiler', 10000, current_setting('t.ana')::uuid,
  array[current_setting('t.ana')::uuid, current_setting('t.bruno')::uuid], 'monthly', current_date);
select set_config('t.e', public.guardar_gasto(current_setting('t.g')::uuid, 'Fontanero', 1000,
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.ana'), 'amount_cents', 1000)),
  jsonb_build_array(jsonb_build_object('member_id', current_setting('t.bruno'), 'amount_cents', 1000)))::text, true);
reset role;
-- Urgente sin recibo y vencido: tiene que volver a pedir permiso.
update public.expenses set status = 'accepted', approval_mode = 'urgent', doc_due = current_date - 2
where id = current_setting('t.e')::uuid;

-- Sin sesión, como la lanza pg_cron.
set local request.jwt.claim.sub = '';
do $$
declare r jsonb;
begin
  r := private.tareas_diarias();
  if r ->> 'recurrentes' <> '1' or r ->> 'plazos' <> '1' or r ->> 'fallos' <> '0' then raise exception 'Mal: %', r; end if;
  if (select status from public.expenses where recurring_id is not null) <> 'pending' then
    raise exception 'Un recurrente de la tarea diaria cuenta sin que lo acepten';
  end if;
  if (select status from public.expenses where id = current_setting('t.e')::uuid) <> 'pending' then
    raise exception 'El plazo vencido no ha vuelto a pedir permiso';
  end if;
  if r -> 'limpieza' <> '{"metricas": 1, "invitaciones": 1, "invitados": 1}'::jsonb then raise exception 'Limpieza: %', r; end if;
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000c1')
     or (select count(*) from auth.users where is_anonymous) <> 3 then
    raise exception 'Ha borrado a quien no era';
  end if;
  r := private.tareas_diarias();
  if r ->> 'recurrentes' <> '0' or r ->> 'plazos' <> '0' then raise exception 'Repetirla duplica: %', r; end if;
end $$;

-- ---------- Métricas ----------
set local role anon;
do $$
declare lote jsonb; total integer := 0; i integer;
begin
  select jsonb_agg(jsonb_build_object('name', 'app_opened', 'install', '00000000-0000-0000-0000-00000000aaaa', 'at', now()))
    into lote from generate_series(1, 50);
  for i in 1..12 loop total := total + public.registrar_eventos(lote); end loop;
  if total <> 500 then raise exception 'Una instalación ha guardado % eventos', total; end if;
  if public.registrar_eventos(jsonb_build_array(jsonb_build_object('name', 'app_opened', 'install', gen_random_uuid()))) <> 1 then
    raise exception 'El tope de una instalación afecta a otra';
  end if;
end $$;
reset role;
update private.event_usage set n = 20000 where install = '00000000-0000-0000-0000-000000000000';
do $$
begin
  if public.registrar_eventos(jsonb_build_array(jsonb_build_object('name', 'app_opened', 'install', gen_random_uuid()))) <> 0 then
    raise exception 'El tope total no se aplica';
  end if;
  if (select count(*) from private.event_usage) > 3 then raise exception 'Pasado el tope sigue ocupando sitio'; end if;
end $$;

-- ---------- Hora de España ----------
do $$
declare malas text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into malas
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and p.proname <> 'refresh_approvals' and p.prosrc ~* '\mcurrent_date\M|now\(\)::date'
    and not coalesce('TimeZone=Europe/Madrid' = any (p.proconfig), false);
  if malas is not null then raise exception 'Usan la fecha sin hora de España: %', malas; end if;
  if has_function_privilege('authenticated', 'private.tareas_diarias()', 'execute')
     or has_function_privilege('authenticated', 'private.revisar_plazos_de(uuid)', 'execute')
     or has_function_privilege('anon', 'private.limpiar()', 'execute') then
    raise exception 'Permisos de más';
  end if;
end $$;
rollback;
\echo 'tareas_diarias: OK'
