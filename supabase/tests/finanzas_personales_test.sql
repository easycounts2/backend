-- =====================================================================
-- Finanzas personales: solo su dueño lee y escribe, sin duplicar al reintentar, sin reescribir el pasado y sin tocar grupos.
-- Las tablas son privadas y permisos_cruzados_test.sql no las ve: aquí se prueba cada función contra otra persona.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-00f9-' || lpad(i::text, 12, '0'))::uuid, n || '9@example.com', jsonb_build_object('display_name', n)
from (values (1, 'Ana'), (2, 'Bruno'), (3, 'Invitada')) x(i, n);
create function pg_temp.soy(i int, anonima boolean default false) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00f9-' || lpad(i::text, 12, '0'), true),
         set_config('request.jwt.claims', json_build_object('is_anonymous', anonima)::text, true) $$;
create function pg_temp.no(q text, codigo text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    assert sqlstate = codigo, format('%s: esperaba %s y da %s (%s)', q, codigo, sqlstate, sqlerrm); return;
  end;
  raise exception 'Tenía que fallar: %', q;
end $$;
create function pg_temp.n(que text) returns int language sql as $$ select jsonb_array_length(public.mis_finanzas() -> que) $$;

-- Comparten grupo, y Bruno lo administra: aun así no ve nada de Ana.
select pg_temp.soy(2);
select set_config('t.g', public.crear_grupo('Nosotros', 'pareja')::text, true);
insert into public.group_members (group_id, user_id, display_name, role)
values (current_setting('t.g')::uuid, '00000000-0000-0000-00f9-000000000001', 'Ana', 'member');
set local role authenticated;

do $$
declare e uuid; f uuid; f2 uuid; f3 uuid; m uuid; k uuid := '00000000-0000-4000-8000-0000000000aa'; r jsonb;
begin
  perform pg_temp.soy(1);
  -- Repetir el mismo intento no duplica.
  e := public.guardar_apunte('gasto', ' Zapatos ', 5990, '2026-12-10', 'ropa', 'EUR', null, k);
  assert e = public.guardar_apunte('gasto', 'Zapatos', 5990, '2026-12-10', 'ropa', 'EUR', null, k), 'Apunte duplicado';
  assert pg_temp.n('entries') = 1 and public.mis_finanzas() #>> '{entries,0,concept}' = 'Zapatos', 'Uno y sin espacios';
  assert jsonb_array_length(public.mis_finanzas('2026-12-11') -> 'entries') = 0, 'Desde una fecha';
  perform public.guardar_apunte('gasto', 'Botas', 6100, '2026-12-11', 'ropa', 'EUR', e);
  assert public.mis_finanzas() #>> '{entries,0,amount_cents}' = '6100', 'Editar';
  perform pg_temp.no('select public.guardar_apunte(''gasto'', ''x'', 0, ''2026-12-01'')', '22023');
  perform pg_temp.no('select public.guardar_apunte(''gasto'', '' '', 5, ''2026-12-01'')', '22023');
  perform pg_temp.no('select public.guardar_apunte(''otro'', ''x'', 5, ''2026-12-01'')', '22023');
  perform pg_temp.no('select public.guardar_apunte(''gasto'', ''x'', 5, null)', '22023');
  perform pg_temp.no('select public.guardar_apunte(''gasto'', ''x'', 5, ''2026-12-01'', null, ''eur'')', '22023');
  perform pg_temp.no(format('select public.guardar_apunte(''gasto'', ''x'', 0, ''2026-12-01'', null, ''EUR'', %L)', e), '22023');

  -- Un fijo que sube de precio no cambia lo que ya pasó, y reintentar el cambio no abre un tercero.
  f := public.guardar_fijo('gasto', 'Gimnasio', 3000, 'mes', '2026-01-31', '2026-01-31', 'salud');
  perform public.guardar_apunte('gasto', 'Gimnasio', 2500, '2026-11-30', 'salud', 'EUR', null, null, f, '2026-11-30');
  perform public.guardar_apunte('gasto', 'Gimnasio', 0, '2027-01-31', 'salud', 'EUR', null, null, f, '2027-01-31');
  perform public.guardar_apunte('gasto', 'Gimnasio', 2600, '2026-11-30', 'salud', 'EUR', null, null, f, '2026-11-30');
  assert pg_temp.n('entries') = 3, 'Una corrección por vez';
  f2 := public.guardar_fijo('gasto', 'Gimnasio', 3500, 'mes', '2026-01-31', '2026-12-15', 'salud', 'EUR', f, gen_random_uuid());
  assert f2 <> f, 'Debía seguir otro';
  select x into r from jsonb_array_elements(public.mis_finanzas() -> 'fixed') x where x ->> 'id' = f::text;
  assert r ->> 'amount_cents' = '3000' and r ->> 'ends_on' = '2026-12-14', 'El pasado ha cambiado: ' || r;
  select x into r from jsonb_array_elements(public.mis_finanzas() -> 'fixed') x where x ->> 'id' = f2::text;
  assert r ->> 'amount_cents' = '3500' and r ->> 'starts_on' = '2026-12-15' and r ->> 'anchor_on' = '2026-01-31', 'El nuevo: ' || r;
  assert (select count(*) = 1 from jsonb_array_elements(public.mis_finanzas() -> 'entries') x
          where x ->> 'fixed_id' = f2::text and x ->> 'fixed_on' = '2027-01-31'), 'La corrección futura sigue al nuevo';
  f3 := public.guardar_fijo('ingreso', 'Nómina', 180000, 'mes', '2026-01-28', '2026-01-28', null, 'EUR', null, k);
  assert f3 = public.guardar_fijo('ingreso', 'Nómina', 180000, 'mes', '2026-01-28', '2026-01-28', null, 'EUR', null, k), 'Fijo duplicado';
  assert pg_temp.n('fixed') = 3, 'Tres fijos';
  -- Aún sin empezar: se cambia en su sitio.
  assert f2 = public.guardar_fijo('gasto', 'Gimnasio', 3600, 'mes', '2026-01-31', '2026-12-15', 'salud', 'EUR', f2), 'Debía ser el mismo';
  perform public.parar_fijo(f2, '2026-12-31');
  perform public.parar_fijo(f2);
  perform pg_temp.no('select public.guardar_fijo(''gasto'', ''x'', 5, ''nunca'', ''2026-01-01'', ''2026-01-01'')', '22023');

  perform public.guardar_limite('ropa', 8000);
  perform public.guardar_limite('ropa', 9000);
  assert pg_temp.n('limits') = 1 and public.mis_finanzas() #>> '{limits,0,amount_cents}' = '9000', 'Un límite por categoría';

  m := public.guardar_mi_meta('Colchón', 300000, '2027-06-30', 'EUR', null, k);
  assert m = public.guardar_mi_meta('Colchón', 300000, '2027-06-30', 'EUR', null, k), 'Meta duplicada';
  perform public.apartar_en_mi_meta(m, 20000, '2026-12-05', k);
  perform public.apartar_en_mi_meta(m, 20000, '2026-12-05', k);
  perform pg_temp.no(format('select public.apartar_en_mi_meta(%L, -20001, ''2026-12-06'')', m), '22023');
  perform pg_temp.no(format('select public.apartar_en_mi_meta(%L, 0, ''2026-12-06'')', m), '22023');
  perform public.apartar_en_mi_meta(m, -5000, '2026-12-06');
  assert public.mis_finanzas() #>> '{goals,0,saved_cents}' = '15000', 'Apartado';
  perform public.quitar_mi_meta(m);
  assert (public.mis_finanzas() #>> '{goals,0,archived}')::boolean and pg_temp.n('aside') = 2, 'Quitarla no borra lo apartado';
  perform pg_temp.no(format('select public.apartar_en_mi_meta(%L, 5, ''2026-12-06'')', m), 'P0002');
  perform public.quitar_mi_meta(m, true);

  -- Bruno, que administra el grupo de las dos personas: ni ve, ni toca, ni sabe si existe.
  perform pg_temp.soy(2);
  assert public.mis_finanzas() = '{"entries":[],"fixed":[],"limits":[],"goals":[],"aside":[]}'::jsonb, 'Bruno ve lo de Ana';
  perform pg_temp.no(format('select public.guardar_apunte(''gasto'', ''x'', 5, ''2026-12-01'', null, ''EUR'', %L)', e), 'P0002');
  perform pg_temp.no(format('select public.guardar_apunte(''gasto'', ''x'', 5, ''2026-12-01'', null, ''EUR'', null, null, %L, ''2026-11-30'')', f), 'P0002');
  perform pg_temp.no(format('select public.borrar_apunte(%L)', e), 'P0002');
  perform pg_temp.no(format('select public.guardar_fijo(''gasto'', ''x'', 5, ''mes'', ''2026-12-01'', ''2026-12-01'', null, ''EUR'', %L)', f), 'P0002');
  perform pg_temp.no(format('select public.parar_fijo(%L)', f), 'P0002');
  perform pg_temp.no(format('select public.borrar_fijo(%L)', f), 'P0002');
  perform pg_temp.no(format('select public.guardar_mi_meta(''x'', 5, null, ''EUR'', %L)', m), 'P0002');
  perform pg_temp.no(format('select public.apartar_en_mi_meta(%L, 5, ''2026-12-01'')', m), 'P0002');
  perform pg_temp.no(format('select public.quitar_mi_meta(%L)', m), 'P0002');
  -- La misma clave en otra cuenta no devuelve lo de Ana.
  assert public.guardar_apunte('gasto', 'Mío', 5, '2026-12-01', null, 'EUR', null, k) <> e, 'Clave ajena';
  perform public.guardar_limite('ropa', null);

  -- Sin cuenta no se guarda nada.
  perform pg_temp.soy(3, true);
  perform pg_temp.no('select public.guardar_apunte(''gasto'', ''x'', 5, ''2026-12-01'')', '42501');
  perform pg_temp.no('select public.guardar_limite(''ropa'', 5)', '42501');

  perform pg_temp.soy(1);
  assert pg_temp.n('limits') = 1, 'Bruno ha quitado el límite de Ana';
  perform public.borrar_fijo(f);
  assert not exists (select 1 from jsonb_array_elements(public.mis_finanzas() -> 'entries') x where x ->> 'fixed_on' = '2026-11-30'), 'Queda suelta';
  perform public.borrar_apunte(e);
  assert not exists (select 1 from public.expenses) or not exists (
    select 1 from public.expenses where group_id = current_setting('t.g')::uuid), 'Lo personal no es un gasto del grupo';
end $$;
select pg_temp.no('select 1 from private.' || x, '42501')
  from unnest(array['my_entries', 'my_fixed', 'my_limits', 'my_goals', 'my_goal_entries']) x;
reset role;
set local role anon;
select pg_temp.no('select public.mis_finanzas()', '42501');
reset role;

-- No queda rastro en lo que comparte el grupo, y al borrar la cuenta se va todo.
do $$ begin
  assert not exists (select 1 from public.audit_log where entity like 'my\_%'), 'Lo personal ha llegado al registro del grupo';
  perform pg_temp.soy(1);
  perform public.borrar_mi_cuenta();
  assert not exists (select 1 from private.my_fixed) and not exists (select 1 from private.my_goals)
     and not exists (select 1 from private.my_goal_entries) and not exists (select 1 from private.my_limits)
     and (select count(*) = 1 from private.my_entries), 'Borrar la cuenta deja datos';
end $$;
\echo 'Finanzas personales: todas las pruebas pasan'
rollback;
