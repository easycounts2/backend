-- =====================================================================
-- Nadie nuevo entra sin decir que tiene 18 años o más, ni saltándose la pantalla; y al borrar la cuenta queda la prueba
-- de lo que aceptó, sin su nombre ni su correo, durante tres años.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
alter table auth.users add column if not exists is_anonymous boolean not null default false,
  add column if not exists last_sign_in_at timestamptz, add column if not exists created_at timestamptz default now();
create table if not exists auth.sessions (user_id uuid, refreshed_at timestamp, updated_at timestamptz, created_at timestamptz);
create function pg_temp.soy(i int) returns uuid language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00ed-' || lpad(i::text, 12, '0'), true)::uuid $$;
create function pg_temp.alta(i int, correo text, meta jsonb) returns void language sql as $$
  insert into auth.users (id, email, raw_user_meta_data) values (('00000000-0000-0000-00ed-' || lpad(i::text, 12, '0'))::uuid, correo, meta) $$;
-- Qué contesta la puerta única a esa persona en esa ruta: 'pasa' o el código del error.
create function pg_temp.pide(i int, ruta text, solo_lee boolean default false) returns text language plpgsql as $$
begin
  perform pg_temp.soy(i), set_config('request.path', ruta, true);
  if solo_lee then set local transaction_read_only = on; end if;
  perform private.antes_de_peticion();
  return 'pasa';
exception when sqlstate 'PGRST' then return sqlerrm::jsonb ->> 'code';
end $$;

-- Antes de encenderlo: la web publicada sigue dando altas como hasta ahora.
select pg_temp.alta(1, 'antes@example.com', '{"display_name":"Antes","consent_version":"v1","terms_accepted":true}');
select private.exigir_edad(true);
-- Encendido: con la casilla, sin ella, con Google y como invitado desde una versión antigua.
select pg_temp.alta(2, 'Mayor@Example.com ', '{"display_name":"Mayoría","consent_version":"v2","terms_accepted":true,"marketing_opt_in":true,"adult_confirmed":true}');
select pg_temp.alta(3, 'salta@example.com', '{"display_name":"Salta","consent_version":"v2","terms_accepted":true}');
select pg_temp.alta(4, 'google@example.com', '{"full_name":"Google"}');
select pg_temp.alta(5, null, '{"display_name":"Invitada","consent_version":"v2","terms_accepted":true}');
select pg_temp.alta(6, null, '{"display_name":"Invitado","consent_version":"v2","terms_accepted":true,"adult_confirmed":true}');
do $$
declare i int; r text;
begin
  assert (select adult_confirmed_at is not null and not must_confirm_age from public.profiles where id = pg_temp.soy(2)), 'la casilla del alta no se guarda';
  assert (select count(*) from public.consent_events where user_id = pg_temp.soy(2) and kind = 'adult' and granted and version = 'v2') = 1, 'no queda constancia de la edad';
  foreach r in array array['/rpc/crear_grupo', '/rpc/unirse_con_invitacion', '/rpc/unirse_como_invitado', '/rpc/pedir_entrada', '/groups', '/expenses'] loop
    foreach i in array array[1, 2, 6] loop
      assert pg_temp.pide(i, r) = 'pasa', format('frena a quien no debe (%s en %s)', i, r);
    end loop;
    foreach i in array array[3, 4, 5] loop
      assert pg_temp.pide(i, r) = 'edad_sin_confirmar', format('entra sin decir la edad (%s en %s)', i, r);
    end loop;
  end loop;
  -- Lo justo para poder confirmarla, ver lo suyo o marcharse.
  foreach r in array array['/profiles', '/consent_events', '/rpc/registrar_consentimientos', '/rpc/confirmar_edad', '/rpc/borrar_mi_cuenta', '/rpc/borrar_mi_cuenta_invitado', '/rpc/ver_invitacion'] loop
    assert pg_temp.pide(3, r) = 'pasa', 'sin salida: ' || r;
  end loop;
end $$;

-- Ni aceptando los textos sin marcarla, ni escribiendo en el perfil.
set local role authenticated;
select pg_temp.soy(3);
select public.registrar_consentimientos('v2', false);
reset role;
do $$ begin assert pg_temp.pide(3, '/rpc/crear_grupo') = 'edad_sin_confirmar', 'aceptar los textos vale por decir la edad'; end $$;
set local role authenticated;
select pg_temp.soy(3);
do $$ begin
  update public.profiles set must_confirm_age = false; raise exception 'se quita el freno a mano';
exception when insufficient_privilege then null; end $$;
select public.confirmar_edad('v2');
select public.confirmar_edad('v3');
reset role;
do $$ begin
  assert pg_temp.pide(3, '/rpc/crear_grupo') = 'pasa', 'confirmada la edad, sigue sin entrar';
  assert (select adult_confirmed_at is not null from public.profiles where id = pg_temp.soy(3)), 'no guarda cuándo';
  assert (select string_agg(version, ',') from public.consent_events where user_id = pg_temp.soy(3) and kind = 'adult') = 'v2', 'dos toques, dos constancias';
end $$;

-- ---------- La prueba ----------
select pg_temp.soy(2);
select public.borrar_mi_cuenta();
select pg_temp.soy(6);
delete from auth.users where email is null;
do $$ begin
  assert not exists (select 1 from public.consent_events where user_id = '00000000-0000-0000-00ed-000000000002'), 'el registro ligado a la cuenta sigue';
  assert (select string_agg(kind || ':' || version, ',' order by kind) from private.consent_proofs) = 'adult:v2,privacy:v2,terms:v2',
    'la prueba no dice qué se aceptó, o guarda de más';
  assert (select bool_and(accepted_at <= account_deleted_at) from private.consent_proofs), 'sin fechas';
  assert not exists (select 1 from private.consent_proofs p where to_jsonb(p)::text ~* 'mayor|example|00ed-'), 'la prueba lleva nombre, correo o cuenta';
  -- La huella no se puede adivinar probando correos sin la clave, y con el correo se encuentra.
  assert not exists (select 1 from private.consent_proofs where email_hash = encode(sha256('mayor@example.com'), 'hex')), 'huella sin clave';
  assert (select count(*) from private.buscar_prueba(' MAYOR@example.com')) = 3, 'no se encuentra por el correo';
  assert (select count(*) from private.buscar_prueba('otra@example.com')) = 0, 'encuentra a quien no es';
  assert not has_function_privilege('authenticated', 'private.buscar_prueba(text)', 'execute') and not has_function_privilege('authenticated', 'private.exigir_edad(boolean)', 'execute')
     and not has_function_privilege('anon', 'public.confirmar_edad(text)', 'execute'), 'permisos de más';
  -- A los tres años se va sola, con la tarea de cada noche.
  perform private.tareas_diarias();
  assert (select count(*) from private.consent_proofs) = 3, 'se borra antes de tiempo';
  update private.consent_proofs set account_deleted_at = now() - interval '3 years 1 day';
  perform private.tareas_diarias();
  assert not exists (select 1 from private.consent_proofs), 'pasados tres años sigue ahí';
end $$;
rollback;
