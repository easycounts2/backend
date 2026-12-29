-- =====================================================================
-- Metas del grupo: quién puede qué, sin duplicar al reintentar, sin quitar de más y sin tocar los saldos.
-- Las tablas son privadas y permisos_cruzados_test.sql no las ve: aquí se prueba cada papel.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-00b7-' || lpad(i::text, 12, '0'))::uuid, n || '7@example.com', jsonb_build_object('display_name', n)
from (values (1, 'Ana'), (2, 'Bruno'), (3, 'Observa'), (4, 'Exmiembro'), (5, 'Fuera'), (6, 'Invitada')) x(i, n);
create function pg_temp.soy(i int, anonima boolean default false) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00b7-' || lpad(i::text, 12, '0'), true),
         set_config('request.jwt.claims', json_build_object('is_anonymous', anonima)::text, true) $$;
create function pg_temp.g() returns uuid language sql as $$ select current_setting('t.g')::uuid $$;
create function pg_temp.m() returns uuid language sql as $$ select current_setting('t.m')::uuid $$;
-- Tiene que fallar, y con ese código.
create function pg_temp.no(q text, codigo text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    assert sqlstate = codigo, format('%s: esperaba %s y da %s (%s)', q, codigo, sqlstate, sqlerrm); return;
  end;
  raise exception 'Tenía que fallar: %', q;
end $$;

select pg_temp.soy(1);
select set_config('t.g', public.crear_grupo('Nosotros', 'pareja')::text, true);
insert into public.group_members (group_id, user_id, display_name, role, left_at) values
  (pg_temp.g(), '00000000-0000-0000-00b7-000000000002', 'Bruno', 'member', null),
  (pg_temp.g(), '00000000-0000-0000-00b7-000000000003', 'Observa', 'observer', null),
  (pg_temp.g(), '00000000-0000-0000-00b7-000000000004', 'Exmiembro', 'admin', now()),
  (pg_temp.g(), '00000000-0000-0000-00b7-000000000006', 'Invitada', 'member', null);
set local role authenticated;

-- Crear dos veces con la misma clave es crear una.
select set_config('t.m', public.guardar_meta(pg_temp.g(), ' Lisboa ', 90000, null, '00000000-0000-4000-8000-0000000000aa')::text, true);
do $$ begin
  assert public.guardar_meta(pg_temp.g(), 'Lisboa', 90000, null, '00000000-0000-4000-8000-0000000000aa') = pg_temp.m(), 'Meta duplicada';
  assert (select count(*) = 1 and min(name) = 'Lisboa' from public.metas(pg_temp.g())), 'Una meta y sin espacios';
end $$;
select pg_temp.no(format('select public.guardar_meta(%L, ''x'', 0)', pg_temp.g()), '22023');
select pg_temp.no(format('select public.guardar_meta(%L, '' '', 5)', pg_temp.g()), '22023');

-- Apartar: idempotente, cada cual lo suyo, y nunca se quita más de lo puesto.
do $$ declare r record; begin
  perform public.apuntar_en_meta(pg_temp.m(), 30000, '00000000-0000-4000-8000-0000000000bb');
  perform public.apuntar_en_meta(pg_temp.m(), 30000, '00000000-0000-4000-8000-0000000000bb');
  perform pg_temp.soy(2);
  perform public.apuntar_en_meta(pg_temp.m(), 24000);
  select * into r from public.metas(pg_temp.g());
  assert r.saved_cents = 54000 and r.mine_cents = 24000, format('%s y %s', r.saved_cents, r.mine_cents);
  perform pg_temp.no(format('select public.apuntar_en_meta(%L, -24001)', pg_temp.m()), '22023');
  perform public.apuntar_en_meta(pg_temp.m(), -4000);
  select * into r from public.metas(pg_temp.g());
  assert r.saved_cents = 50000 and r.mine_cents = 20000, 'Quitar parte';
  assert (select sum(amount_cents) = 20000 from public.mis_metas()), 'Mis datos: solo lo mío';
  assert not exists (select 1 from public.expenses where group_id = pg_temp.g()), 'Una meta no es un gasto';
  assert not exists (select 1 from public.audit_log where entity = 'goal_entries'), 'Lo que aparta cada cual no se cuenta al grupo';
end $$;

-- Quien observa lee y no cambia; quien entró sin cuenta, igual; fuera del grupo, nada.
do $$ declare p int; begin
  foreach p in array array[3, 6] loop
    perform pg_temp.soy(p, p = 6);
    assert (select count(*) from public.metas(pg_temp.g())) = 1, 'Lee';
    perform pg_temp.no(format('select public.guardar_meta(%L, ''x'', 5)', pg_temp.g()), '42501');
    -- A quien entró sin cuenta se le para antes, y se le dice por qué.
    perform pg_temp.no(format('select public.apuntar_en_meta(%L, 5)', pg_temp.m()), case p when 6 then '42501' else 'P0002' end);
    perform pg_temp.no(format('select public.archivar_meta(%L)', pg_temp.m()), case p when 6 then '42501' else 'P0002' end);
  end loop;
  foreach p in array array[4, 5] loop
    perform pg_temp.soy(p);
    perform pg_temp.no(format('select * from public.metas(%L)', pg_temp.g()), '42501');
    perform pg_temp.no(format('select public.guardar_meta(%L, ''x'', 5)', pg_temp.g()), '42501');
    perform pg_temp.no(format('select public.guardar_meta(%L, ''x'', 5, %L)', pg_temp.g(), pg_temp.m()), '42501');
    perform pg_temp.no(format('select public.apuntar_en_meta(%L, 5)', pg_temp.m()), 'P0002');
    perform pg_temp.no(format('select public.archivar_meta(%L)', pg_temp.m()), 'P0002');
    assert not exists (select 1 from public.mis_metas()), 'De otra persona';
  end loop;
  -- Con un grupo propio tampoco se llega a la meta de otro.
  perform pg_temp.soy(5);
  perform pg_temp.no(format('select public.guardar_meta(%L, ''x'', 5, %L)', public.crear_grupo('Mío', 'pareja'), pg_temp.m()), 'P0002');
end $$;
select pg_temp.no('select 1 from private.goals', '42501');
select pg_temp.no('select 1 from private.goal_entries', '42501');

-- Quitarla no borra lo apuntado.
do $$ begin
  perform pg_temp.soy(2);
  perform public.archivar_meta(pg_temp.m());
  assert not exists (select 1 from public.metas(pg_temp.g())), 'Sigue a la vista';
  assert exists (select 1 from public.mis_metas()), 'Se ha perdido lo apuntado';
end $$;
reset role;
\echo 'Metas: todas las pruebas pasan'
rollback;
