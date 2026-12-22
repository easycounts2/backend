-- Lista de espera del banco: apuntarse es idempotente, cada uno ve lo suyo, salir borra.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a9', 'ana-w@example.com'),
  ('00000000-0000-0000-0000-0000000000b9', 'bruno-w@example.com');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a9';
select public.apuntarme_lista_banco('BBVA');
select public.apuntarme_lista_banco(null);
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b9';
select public.apuntarme_lista_banco();
do $$
begin
  assert (select count(*) from public.bank_waitlist) = 1, 'Bruno ve filas ajenas';
  begin
    insert into public.bank_waitlist (user_id) values ('00000000-0000-0000-0000-0000000000a9');
    raise exception 'Se ha escrito la lista por la API';
  exception when insufficient_privilege then null;
  end;
end $$;
select public.salir_lista_banco();
reset role;
do $$
begin
  assert (select count(*) from public.bank_waitlist) = 1, 'Salir no ha borrado';
  assert (select bank_name from public.bank_waitlist) = 'BBVA', 'Apuntarse otra vez sin banco ha borrado el banco';
end $$;
do $$ begin raise notice 'banco_lista_espera: OK'; end $$;
rollback;
