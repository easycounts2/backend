-- =====================================================================
-- Pruebas de seguridad (RLS) del esquema inicial.
-- Se ejecutan contra una base local:  npm run db:test
-- Cada bloque simula a un usuario distinto y falla si ve o escribe lo que no debe.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'bruno@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'abogada@example.com');

do $$ begin
  assert (select count(*) from public.profiles) = 3, 'Debe crearse un perfil por usuario';
end $$;

-- Ana crea un grupo de coparentalidad (preparación como administrador de la base: desde la
-- fase 2 la app crea grupos y miembros con funciones, probadas en fase2_grupos_test.sql)
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.groups (id, name, kind, requires_approval, created_by)
values ('10000000-0000-0000-0000-000000000001', 'Lucas y Martina', 'coparentalidad', true, '00000000-0000-0000-0000-00000000000a');

do $$ begin
  assert (select count(*) from public.group_members where role = 'owner') = 1, 'La creadora entra como owner';
end $$;

-- La abogada entra como observadora
insert into public.group_members (group_id, user_id, display_name, role)
values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'Abogada', 'observer');

-- Los gastos se preparan como superusuario: desde la fase 3 solo se escriben con funciones.
insert into public.expenses (id, group_id, description, amount_cents, currency, group_amount_cents, created_by)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Comedor de enero', 18400, 'EUR', 18400,
        '00000000-0000-0000-0000-00000000000a');

set local role authenticated;


-- Bruno no es miembro: no ve nada
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from public.groups) = 0, 'Un extraño no debe ver el grupo';
  assert (select count(*) from public.expenses) = 0, 'Un extraño no debe ver gastos';
  assert (select count(*) from public.audit_log) = 0, 'Un extraño no debe ver la auditoría';
end $$;

do $$ begin
  begin
    insert into public.expenses (group_id, description, amount_cents, currency, group_amount_cents, created_by)
    values ('10000000-0000-0000-0000-000000000001', 'Intruso', 100, 'EUR', 100, '00000000-0000-0000-0000-00000000000b');
    raise exception 'Un extraño ha podido crear un gasto';
  exception when insufficient_privilege then null;
  end;
end $$;

-- La abogada (observer) ve todo pero no puede escribir
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  assert (select count(*) from public.expenses) = 1, 'La observadora debe ver los gastos';
  assert (select count(*) from public.audit_log) >= 1, 'La observadora debe ver la auditoría';
end $$;

do $$ begin
  begin
    insert into public.expenses (group_id, description, amount_cents, currency, group_amount_cents, created_by)
    values ('10000000-0000-0000-0000-000000000001', 'No debería', 100, 'EUR', 100, '00000000-0000-0000-0000-00000000000c');
    raise exception 'La observadora ha podido crear un gasto';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Nadie puede reescribir la auditoría, ni siquiera la dueña
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  begin
    delete from public.audit_log;
    raise exception 'Se ha podido borrar la auditoría';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Los gastos no se borran físicamente
do $$ declare n int; begin
  begin
    delete from public.expenses;
    get diagnostics n = row_count;
    assert n = 0, 'Los gastos no deben poder borrarse físicamente';
  exception when insufficient_privilege then null;
  end;
end $$;

\echo 'RLS: todas las pruebas pasan'
rollback;
