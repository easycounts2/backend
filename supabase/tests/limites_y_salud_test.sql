-- =====================================================================
-- Los límites frenan a quien abusa y a nadie más, no guardan de quién son, y la salud dice la verdad.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-00ff-000000000001', 'ana@example.com', '{"display_name":"Ana"}'),
  ('00000000-0000-0000-00ff-000000000002', 'bruno@example.com', '{"display_name":"Bruno"}');
create function pg_temp.pide(i int, ruta text, ip text default '203.0.113.7') returns boolean language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-00ff-' || lpad(i::text, 12, '0'), true),
          set_config('request.path', ruta, true), set_config('request.headers', json_build_object('cf-connecting-ip', ip)::text, true);
  perform private.antes_de_peticion();
  return true;
exception when sqlstate 'PGRST' then return false;
end $$;
do $$
declare n int := 0;
begin
  for i in 1..40 loop if pg_temp.pide(1, '/rpc/crear_grupo') then n := n + 1; end if; end loop;
  -- 30 pasan; si la prueba cae justo en el cambio de hora puede empezar otra ventana.
  assert n between 30 and 39, format('pasan %s de 40 grupos por hora', n);
  assert pg_temp.pide(1, '/rpc/guardar_gasto'), 'quien se pasa creando grupos sigue apuntando gastos';
  assert pg_temp.pide(2, '/rpc/crear_grupo'), 'el tope de una persona frena a otra de la misma casa';
  assert not exists (select 1 from private.request_usage where quien like '%203.0%' or quien like '%00ff-%'), 'guarda la IP o la cuenta';
  assert (select bool_and(length(quien) = 64) from private.request_usage), 'no es una huella';
  -- Si contar falla, la petición sigue.
  alter table private.request_usage rename to roto;
  assert pg_temp.pide(1, '/rpc/guardar_gasto'), 'un fallo del contador deja a la gente sin sus cuentas';
  alter table private.roto rename to request_usage;
end $$;

-- Salud: parada hasta que corre la tarea; bien después; mal si algo no cuadra.
alter table auth.users add column if not exists is_anonymous boolean not null default false,
  add column if not exists last_sign_in_at timestamptz, add column if not exists created_at timestamptz default now();
create table if not exists auth.sessions (user_id uuid, refreshed_at timestamp, updated_at timestamptz, created_at timestamptz);
do $$
declare s jsonb; g uuid; yo uuid; e uuid;
begin
  assert (public.salud() ->> 'diaria_parada')::boolean, 'dice que va bien sin haber corrido nunca';
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-00ff-000000000001', true);
  g := public.crear_grupo('Casa'); select id into yo from public.group_members where group_id = g;
  e := public.guardar_gasto(g, 'Compra', 1000, jsonb_build_array(jsonb_build_object('member_id', yo, 'amount_cents', 1000)),
    jsonb_build_array(jsonb_build_object('member_id', yo, 'amount_cents', 1000)), 'equal');
  set constraints all immediate; set constraints all deferred;
  perform private.tareas_diarias(); s := public.salud();
  assert (s ->> 'bien')::boolean, format('todo está bien y dice que no: %s', s);
  -- El hueco conocido de dinero_en_la_base: solo el importe, a mano.
  update public.expenses set amount_cents = 1100, group_amount_cents = 1100 where id = e;
  set constraints all immediate; set constraints all deferred;
  perform private.tareas_diarias(); s := public.salud();
  assert not (s ->> 'bien')::boolean and s #>> '{diaria,integridad,gastos_descuadrados}' = '1', format('no ve el descuadre: %s', s);
  assert s::text !~ 'Compra|Casa|Ana|1100', 'la salud lleva datos';
end $$;
do $$ begin
  assert not has_function_privilege('authenticated', 'public.salud()', 'execute')
     and not has_function_privilege('anon', 'public.salud()', 'execute'), 'la salud la ve cualquiera';
end $$;
rollback;
