-- Los fallos de la app se cuentan sin saber de quién son, y un texto inventado no cuela datos en el registro.
\set ON_ERROR_STOP on
begin;

create function pg_temp.fallos() returns integer language sql security definer as $$ select coalesce(sum(veces), 0)::integer from private.app_errors $$;
grant execute on function pg_temp.fallos() to authenticated;

-- Sin sesión no se puede; con ella, el mismo fallo suma en la misma línea, sea de quien sea.
set local role anon;
do $$ begin
  perform public.registrar_error('TypeError', '/x', '1:1', '0.1.0', 'web'); raise exception 'sin sesión se puede escribir en el registro';
exception when insufficient_privilege then null; end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a9';
select public.registrar_error('TypeError', '/grupos/[id]/gasto', '12:3456', '0.1.0', 'web');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b9';
select public.registrar_error('TypeError', '/grupos/[id]/gasto', '12:3456', '0.1.0', 'web');
do $$ begin
  assert pg_temp.fallos() = 2, 'no cuenta los fallos';
  begin
    perform 1 from private.app_errors; raise exception 'el registro se puede leer desde la app';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from private.app_errors) = 1 and (select veces from private.app_errors) = 2, 'no agrupa';
  assert not exists (select 1 from information_schema.columns where table_schema = 'private' and table_name = 'app_errors'
    and column_name ~ 'user|install|^ip|message|cuenta'), 'el registro guarda de quién es o el mensaje';
end $$;

-- Lo que no tiene la forma esperada se guarda como «?»: ni nombres, ni importes, ni identificadores.
select public.registrar_error('Ana debe 84,20', '/grupos/3f2b8c1e-aaaa-4bbb-8ccc-1234567890ab', 'Colegio de Lucas', 'ana@example.com', 'nevera');
select public.registrar_error(null, null, null, null, null);
select public.registrar_error(repeat('A', 5000), '/' || repeat('a', 5000), repeat('1', 5000), repeat('1', 5000), 'ios');
do $$ begin
  assert not exists (select 1 from private.app_errors e where concat_ws(' ', e.tipo, e.pantalla, e.sitio, e.version, e.plataforma) ~* 'ana|84|3f2b|lucas|nevera|aaaa'), 'se ha colado un dato';
  assert (select count(*) from private.app_errors where tipo = '?') = 2, 'lo raro no se agrupa en «?»';
end $$;

-- Tope: inventarse pantallas no llena la base, y lo que sobra se sigue contando.
do $$ declare antes integer := pg_temp.fallos(); begin
  for i in 1..400 loop
    perform public.registrar_error('TypeError', '/x', i || ':1', '0.1.0', 'web');
  end loop;
  assert (select count(*) from private.app_errors) <= 201, 'no hay tope de líneas por día';
  assert pg_temp.fallos() = antes + 400, 'el tope pierde fallos';
end $$;

-- La salud lo dice, con números. Pocos fallos se cuentan sin dar la alarma; muchos, la dan.
do $$ declare s jsonb; begin
  delete from private.app_errors;
  insert into private.estado (clave, valor) values ('diaria', '{"fallos": 0, "integridad": {}}')
  on conflict (clave) do update set valor = excluded.valor, at = now();
  assert (public.salud() ->> 'bien')::boolean, 'sin fallos y dice que va mal';
  perform public.registrar_error('TypeError', '/x', '1:1', '0.1.0', 'web'); s := public.salud();
  assert (s ->> 'bien')::boolean and s #>> '{errores,ultimos_dos_dias}' = '1', format('un fallo suelto: %s', s);
  for i in 1..9 loop perform public.registrar_error('TypeError', '/x', '1:1', '0.1.0', 'web'); end loop; s := public.salud();
  assert not (s ->> 'bien')::boolean and s #>> '{errores,ultimos_dos_dias}' = '10', format('diez fallos y sigue «bien»: %s', s);
  update private.app_errors set dia = dia - 2;
  assert (public.salud() ->> 'bien')::boolean, 'los de anteayer siguen dando la alarma';
end $$;

-- A los 90 días se borra, con la tarea de cada noche.
alter table auth.users add column if not exists is_anonymous boolean not null default false,
  add column if not exists last_sign_in_at timestamptz, add column if not exists created_at timestamptz default now();
create table if not exists auth.sessions (user_id uuid, refreshed_at timestamp, updated_at timestamptz, created_at timestamptz);
do $$ begin
  update private.app_errors set dia = current_date - 91;
  perform private.limpiar();
  assert (select count(*) from private.app_errors) = 0, 'no se borran a los 90 días';
end $$;

do $$ begin raise notice 'errores_de_la_app: OK'; end $$;
rollback;
