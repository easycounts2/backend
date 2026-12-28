-- Lista del lanzamiento: cerrada por defecto, nadie la lee, no delata correos, se sale y caduca.
\set ON_ERROR_STOP on
begin;
set local role anon;
do $$
begin
  assert not public.lista_lanzamiento_abierta(), 'La lista nace abierta';
  assert public.apuntarme_lanzamiento('ana@example.com') = 'cerrada', 'Apunta con la lista cerrada';
end $$;
reset role;
do $$ begin assert (select count(*) from private.launch_waitlist) = 0, 'Ha guardado con la lista cerrada'; end $$;
update private.estado set valor = '{"abierta": true}' where clave = 'lista_lanzamiento';

set local request.headers = '{"cf-connecting-ip": "203.0.113.7"}';
set local role anon;
do $$
begin
  assert public.apuntarme_lanzamiento(' Ana@Example.com ', 'pareja', true) = 'bien', 'No apunta';
  assert public.apuntarme_lanzamiento('ana@example.com', 'piso', false) = 'bien', 'Repetir delata que ya estaba';
  assert public.apuntarme_lanzamiento('bruno@example.com', 'inventado') = 'bien', 'Un caso desconocido no entra';
  assert public.apuntarme_lanzamiento('no-es-un-correo') = 'correo', 'Acepta algo que no es un correo';
  assert public.apuntarme_lanzamiento(null) = 'correo', 'Un correo vacío da error';
  begin
    perform count(*) from private.launch_waitlist;
    raise exception 'La lista se puede leer';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  assert (select count(*) from private.launch_waitlist) = 2, 'Hay filas de más';
  assert (select wants_place and use_case = 'pareja' from private.launch_waitlist where email = 'ana@example.com'), 'Repetir ha pisado la plaza o el caso';
  assert (select use_case from private.launch_waitlist where email = 'bruno@example.com') = 'otro', 'Ha guardado un caso inventado';
end $$;

-- Salir borra solo ese, también con la lista cerrada.
update private.estado set valor = '{"abierta": false}' where clave = 'lista_lanzamiento';
set local role anon;
select public.salir_lanzamiento('ANA@example.com');
select public.salir_lanzamiento('nadie@example.com');
reset role;
do $$ begin assert (select array_agg(email) from private.launch_waitlist) = array['bruno@example.com'], 'Salir no ha borrado lo justo'; end $$;

-- Tope por conexión, y otra conexión no lo sufre.
update private.estado set valor = '{"abierta": true}' where clave = 'lista_lanzamiento';
do $$
begin
  for i in 1..12 loop perform public.apuntarme_lanzamiento('p' || i || '@example.com'); end loop;
  assert public.apuntarme_lanzamiento('otra@example.com') = 'demasiadas', 'No hay tope';
  perform set_config('request.headers', '{"cf-connecting-ip": "203.0.113.8"}', true);
  assert public.apuntarme_lanzamiento('otra@example.com') = 'bien', 'El tope afecta a otra conexión';
end $$;

update private.launch_waitlist set created_at = now() - interval '13 months' where email = 'bruno@example.com';
do $$
begin
  assert private.purgar_lista_lanzamiento() = 1, 'No borra lo de hace más de un año';
  raise notice 'lista_lanzamiento: OK';
end $$;
rollback;
