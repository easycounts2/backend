-- =====================================================================
-- 400 operaciones al azar (siempre las mismas: semilla fija) entre cuatro personas y una observadora.
-- Una libreta aparte apunta lo que debería contar, sin leer las tablas de la app, y tras CADA paso se compara:
--   · los saldos suman cero y coinciden con la libreta al céntimo;
--   · un gasto solo cuenta si lo han aceptado todas las personas implicadas, y deja de contar al editarlo,
--     rechazarlo, disputarlo o borrarlo;
--   · repetir un alta o un pago con la misma clave no cambia nada.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
select setseed(0.30);
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-00ca-00000000000' || i)::uuid, 'p' || i || '@example.com',
       jsonb_build_object('display_name', 'P' || i) from generate_series(1, 5) i;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-00ca-000000000001', true);
select set_config('t.g', public.crear_grupo('Azar', 'piso')::text, true);
insert into public.group_members (group_id, user_id, display_name, role)
select current_setting('t.g')::uuid, ('00000000-0000-0000-00ca-00000000000' || i)::uuid, 'P' || i,
       case when i = 5 then 'observer' else 'member' end::public.member_role from generate_series(2, 5) i;

create temp table gente as
  select substr(display_name, 2)::int as n, id, user_id from public.group_members where group_id = current_setting('t.g')::uuid;
-- La libreta.
create temp table l_gasto (id uuid primary key, autor int, total bigint, clave uuid, pagos jsonb, partes jsonb,
                           faltan int[], estado text);
create temp table l_pago (id uuid primary key, de int, a int, cents bigint, clave uuid, autor int, anulado boolean default false);

create function pg_temp.soy(p int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', (select user_id::text from gente where n = p), true) $$;
create function pg_temp.azar(a int, b int) returns int language sql volatile as $$ select a + floor(random() * (b - a + 1))::int $$;

-- Trocea un total en importes enteros entre algunas de las cuatro personas. Una puede quedarse en 0.
create function pg_temp.trocear(total bigint) returns jsonb language plpgsql as $$
declare quien int[]; r jsonb := '[]'; queda bigint := total; c bigint; i int;
begin
  select array_agg(n order by random()) into quien from gente where n <= 4;
  quien := quien[1:pg_temp.azar(1, 4)];
  for i in 1 .. array_length(quien, 1) loop
    c := case when i = array_length(quien, 1) then queda else floor(random() * (queda + 1))::bigint end;
    queda := queda - c;
    r := r || jsonb_build_object('member_id', (select id from gente where n = quien[i]), 'amount_cents', c);
  end loop;
  return r;
end $$;

-- Quién tiene que decir que sí: toda persona con algo pagado o repartido, menos quien lo apunta.
create function pg_temp.implicadas(autor int, pagos jsonb, partes jsonb) returns int[] language sql as $$
  select coalesce(array_agg(distinct g.n), '{}') from jsonb_array_elements(pagos || partes) x
    join gente g on g.id = (x ->> 'member_id')::uuid
   where (x ->> 'amount_cents')::bigint <> 0 and g.n <> autor $$;

create function pg_temp.cuadra(paso int, que text) returns void language plpgsql as $$
declare mal text; total bigint;
begin
  perform pg_temp.soy(1);
  select sum(net_cents) into total from public.saldos_grupo(current_setting('t.g')::uuid);
  if total <> 0 then raise exception 'Paso % (%): los saldos suman % céntimos', paso, que, total; end if;
  select string_agg('P' || g.n || ' tiene ' || s.net_cents || ' y debería ' || coalesce(e.v, 0), '; ') into mal
    from public.saldos_grupo(current_setting('t.g')::uuid) s
    join gente g on g.id = s.member_id
    left join (
      select n, sum(v)::bigint as v from (
        select g2.n, (x ->> 'amount_cents')::bigint as v from l_gasto l, jsonb_array_elements(l.pagos) x
          join gente g2 on g2.id = (x ->> 'member_id')::uuid where l.estado = 'viva' and l.faltan = '{}'
        union all
        select g2.n, -(x ->> 'amount_cents')::bigint from l_gasto l, jsonb_array_elements(l.partes) x
          join gente g2 on g2.id = (x ->> 'member_id')::uuid where l.estado = 'viva' and l.faltan = '{}'
        union all select de, cents from l_pago where not anulado
        union all select a, -cents from l_pago where not anulado
      ) t group by n
    ) e on e.n = g.n
   where s.net_cents <> coalesce(e.v, 0);
  if mal is not null then raise exception 'Paso % (%): %', paso, que, mal; end if;
end $$;

do $$
declare
  gid uuid := current_setting('t.g')::uuid;
  paso int; op int; que text; autor int; total bigint; pagos jsonb; partes jsonb; k uuid; id1 uuid; quien int;
  g l_gasto; p l_pago; deudor record; acreedor record; cents bigint;
  veces jsonb := '{}';
begin
  for paso in 1 .. 400 loop
    op := pg_temp.azar(1, 100); que := null;
    if op <= 30 then
      que := 'apuntar dos veces con la misma clave';
      autor := pg_temp.azar(1, 4); k := gen_random_uuid();
      total := case when random() < 0.2 then pg_temp.azar(1, 3) else pg_temp.azar(1, 200000) end;
      pagos := pg_temp.trocear(total); partes := pg_temp.trocear(total);
      perform pg_temp.soy(autor);
      id1 := public.guardar_gasto(gid, 'Gasto ' || paso, total, pagos, partes, 'exact', p_client_key => k);
      if id1 <> public.guardar_gasto(gid, 'Gasto ' || paso, total, pagos, partes, 'exact', p_client_key => k) then
        raise exception 'Paso %: el alta reenviada creó otro gasto', paso;
      end if;
      insert into l_gasto values (id1, autor, total, k, pagos, partes, pg_temp.implicadas(autor, pagos, partes), 'viva');
    elsif op <= 65 then
      que := 'aceptar';
      select * into g from l_gasto where estado = 'viva' and faltan <> '{}' order by random() limit 1;
      if g.id is not null then
        quien := g.faltan[pg_temp.azar(1, array_length(g.faltan, 1))];
        perform pg_temp.soy(quien);
        perform public.decidir_gasto(g.id, true);
        perform public.decidir_gasto(g.id, true); -- el doble toque
        update l_gasto set faltan = array_remove(faltan, quien) where id = g.id;
      end if;
    elsif op <= 70 then
      que := 'rechazar';
      select * into g from l_gasto where estado = 'viva' and faltan <> '{}' order by random() limit 1;
      if g.id is not null then
        perform pg_temp.soy(g.faltan[1]);
        perform public.decidir_gasto(g.id, false, 'No me cuadra');
        update l_gasto set estado = 'rechazada' where id = g.id;
      end if;
    elsif op <= 76 then
      que := 'editar';
      select * into g from l_gasto where estado <> 'borrada' order by random() limit 1;
      if g.id is not null then
        total := pg_temp.azar(1, 200000); pagos := pg_temp.trocear(total); partes := pg_temp.trocear(total);
        perform pg_temp.soy(g.autor);
        perform public.guardar_gasto(gid, 'Editado ' || paso, total, pagos, partes, 'exact', p_expense => g.id);
        delete from l_gasto where id = g.id;
        insert into l_gasto values (g.id, g.autor, total, g.clave, pagos, partes,
                                    pg_temp.implicadas(g.autor, pagos, partes), 'viva');
      end if;
    elsif op <= 80 then
      que := 'disputar';
      select * into g from l_gasto l where estado = 'viva' and faltan = '{}'
         and pg_temp.implicadas(l.autor, l.pagos, l.partes) <> '{}' order by random() limit 1;
      if g.id is not null then
        perform pg_temp.soy((pg_temp.implicadas(g.autor, g.pagos, g.partes))[1]);
        perform public.disputar_gasto(g.id, 'El importe no es ese');
        update l_gasto set estado = 'disputada' where id = g.id;
      end if;
    elsif op <= 84 then
      que := 'borrar';
      select * into g from l_gasto where estado <> 'borrada' order by random() limit 1;
      if g.id is not null then
        perform pg_temp.soy(g.autor);
        perform public.borrar_gasto(g.id, 'Repetido');
        update l_gasto set estado = 'borrada' where id = g.id;
      end if;
    elsif op <= 96 then
      que := 'pagar dos veces con la misma clave';
      perform pg_temp.soy(1);
      select x.n, -s.net_cents as v into deudor from public.saldos_grupo(gid) s join gente x on x.id = s.member_id
       where s.net_cents < 0 order by random() limit 1;
      select x.n, s.net_cents as v into acreedor from public.saldos_grupo(gid) s join gente x on x.id = s.member_id
       where s.net_cents > 0 order by random() limit 1;
      if deudor.n is not null and acreedor.n is not null then
        cents := least(deudor.v, acreedor.v);
        if random() < 0.5 then cents := greatest(1, floor(cents * random())::bigint); end if;
        k := gen_random_uuid();
        perform pg_temp.soy(deudor.n);
        id1 := public.registrar_liquidacion(gid, (select id from gente where n = deudor.n),
                 (select id from gente where n = acreedor.n), cents, 'bizum', p_client_key => k);
        if id1 <> public.registrar_liquidacion(gid, (select id from gente where n = deudor.n),
                 (select id from gente where n = acreedor.n), cents, 'bizum', p_client_key => k) then
          raise exception 'Paso %: el pago reenviado se apuntó otra vez', paso;
        end if;
        insert into l_pago values (id1, deudor.n, acreedor.n, cents, k, deudor.n);
      end if;
    else
      que := 'anular un pago';
      select * into p from l_pago where not anulado order by random() limit 1;
      if p.id is not null then
        perform pg_temp.soy(p.autor);
        perform public.anular_liquidacion(p.id, 'No llegó');
        update l_pago set anulado = true where id = p.id;
      end if;
    end if;
    perform pg_temp.cuadra(paso, que);
    veces := jsonb_set(veces, array[que], to_jsonb(coalesce((veces ->> que)::int, 0) + 1));
  end loop;
  if (select count(*) from jsonb_object_keys(veces)) < 8 then raise exception 'Faltan operaciones por probar: %', veces; end if;
  if not exists (select 1 from l_gasto where estado = 'viva' and faltan = '{}')
     or not exists (select 1 from l_gasto where estado = 'viva' and faltan <> '{}') then
    raise exception 'La prueba no ha dejado gastos que cuentan y gastos que esperan: no demuestra nada';
  end if;
  raise notice 'cuadre: % ', veces;
end $$;
rollback;
