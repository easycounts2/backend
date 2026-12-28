-- =====================================================================
-- Invitar y seguir: cuánta gente se une a cada grupo y cuántos grupos se siguen usando a los 30 días.
-- Solo recuentos, y nadie los pide desde la app.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data)
  select ('00000000-0000-0000-00ee-' || lpad(i::text, 12, '0'))::uuid, 'p' || i || '@example.com',
         jsonb_build_object('display_name', 'P' || i) from generate_series(1, 4) i;
create function pg_temp.soy(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00ee-' || lpad(i::text, 12, '0'), true) $$;
-- Un grupo de hace p_dias, con p_gente personas que entran al día siguiente.
create function pg_temp.grupo(n text, p_dias int, p_gente int) returns uuid language plpgsql as $$
declare g uuid; begin
  perform pg_temp.soy(1);
  g := public.crear_grupo(n, 'piso');
  update public.groups set created_at = now() - make_interval(days => p_dias) where id = g;
  update public.group_members set joined_at = now() - make_interval(days => p_dias) where group_id = g;
  insert into public.group_members (group_id, user_id, display_name, joined_at)
    select g, ('00000000-0000-0000-00ee-' || lpad(i::text, 12, '0'))::uuid, 'P' || i, now() - make_interval(days => p_dias - 1)
    from generate_series(2, p_gente + 1) i;
  return g;
end $$;
create function pg_temp.gasto(g uuid, p_dias int) returns void language plpgsql as $$
declare e uuid; m uuid; begin
  perform pg_temp.soy(1);
  select id into m from public.group_members where group_id = g order by joined_at limit 1;
  e := public.guardar_gasto(g, 'Luz', 1000, jsonb_build_array(jsonb_build_object('member_id', m, 'amount_cents', 1000)),
    jsonb_build_array(jsonb_build_object('member_id', m, 'amount_cents', 1000)), 'exact');
  update public.expenses set created_at = now() - make_interval(days => p_dias) where id = e;
  update public.expense_approvals set decided_at = now() - make_interval(days => p_dias) where expense_id = e;
end $$;

do $$
declare r jsonb; g uuid;
begin
  r := private.invitar_y_seguir();
  assert (r ->> 'grupos')::int = 0 and r -> 'personas_por_grupo' = 'null'::jsonb and r -> 'siguen_por_ciento' = 'null'::jsonb,
    'sin grupos no hay media que dar: ' || r::text;

  perform pg_temp.grupo('Solo', 10, 0);
  perform pg_temp.grupo('Tres', 10, 3);
  g := pg_temp.grupo('Con uno sin cuenta', 10, 1);
  insert into public.group_members (group_id, display_name, joined_at) values (g, 'Sin cuenta', now() - interval '9 days');
  g := pg_temp.grupo('Entra tarde', 20, 0);
  insert into public.group_members (group_id, user_id, display_name, joined_at)
    values (g, '00000000-0000-0000-00ee-000000000002', 'P2', now() - interval '10 days');
  perform pg_temp.grupo('Aún en su primera semana', 3, 3);
  r := private.invitar_y_seguir();
  assert (r ->> 'grupos')::int = 4, 'cuenta un grupo que aún no ha tenido su semana: ' || r::text;
  assert (r ->> 'personas_por_grupo')::numeric = 1.00, '0 + 3 + 1 + 0 entre 4: ' || r::text;
  assert (r ->> 'grupos_con_alguien')::int = 2, r::text;

  -- A los 30 días: usado en su última semana del primer mes (días 24 a 30).
  perform pg_temp.gasto(pg_temp.grupo('Sigue', 40, 1), 12);
  perform pg_temp.gasto(pg_temp.grupo('Se paró', 40, 1), 30);
  perform pg_temp.gasto(pg_temp.grupo('Volvió tarde', 40, 1), 2);
  perform pg_temp.grupo('Nadie apuntó', 40, 1);
  r := private.invitar_y_seguir();
  assert (r ->> 'con_30_dias')::int = 4 and (r ->> 'siguen_a_los_30_dias')::int = 1, r::text;
  assert (r ->> 'siguen_por_ciento')::int = 25, r::text;
  assert r::text !~ 'Solo|Tres|Sigue|00ee', 'enseña nombres o identificadores';

  assert not has_function_privilege('authenticated', 'private.invitar_y_seguir(timestamptz)', 'execute')
     and not has_function_privilege('anon', 'private.invitar_y_seguir(timestamptz)', 'execute'), 'se puede llamar desde la app';
end $$;
do $$ begin raise notice 'invitar_y_seguir: OK'; end $$;
rollback;
