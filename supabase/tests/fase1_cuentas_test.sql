-- =====================================================================
-- Pruebas de la fase 1: consentimientos RGPD, qué se puede editar del perfil y borrar cuenta.
-- Se ejecutan contra una base local:  npm run db:test
-- =====================================================================
\set ON_ERROR_STOP on
begin;

-- Registro con email: los consentimientos llegan en los metadatos
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dani@example.com',
   '{"display_name": "Dani", "consent_version": "2026-12-20", "terms_accepted": true, "marketing_opt_in": false}'),
  -- Registro con Google: sin consentimientos todavía
  ('00000000-0000-0000-0000-0000000000e1', 'eva@example.com', '{"full_name": "Eva Ruiz"}');

do $$ begin
  assert (select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000d1') = 'Dani',
    'El nombre del registro va al perfil';
  assert (select terms_accepted_at is not null and privacy_accepted_at is not null and consent_version = '2026-12-20'
          from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'),
    'Los consentimientos del registro se guardan con fecha y versión';
  assert (select count(*) from public.consent_events where user_id = '00000000-0000-0000-0000-0000000000d1') = 3,
    'Se registran 3 eventos de consentimiento';
  assert (select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000e1') = 'Eva Ruiz',
    'Con Google se usa el nombre completo';
  assert (select terms_accepted_at is null from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'),
    'Sin consentimientos, la app debe pedirlos';
end $$;

-- Eva acepta desde la app
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
select public.registrar_consentimientos('2026-12-20', true);
do $$ begin
  assert (select marketing_opt_in and terms_accepted_at is not null from public.profiles
          where id = '00000000-0000-0000-0000-0000000000e1'), 'Eva ha aceptado y quiere novedades';
  assert (select count(*) from public.consent_events) = 3, 'Eva solo ve sus propios consentimientos';
end $$;

-- Retira el consentimiento comercial
select public.cambiar_marketing(false);
do $$ begin
  assert (select not marketing_opt_in from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'),
    'Se puede retirar el consentimiento comercial';
  assert (select count(*) from public.consent_events where kind = 'marketing') = 2, 'Queda constancia de la retirada';
end $$;

-- Puede cambiar su nombre y divisa…
update public.profiles set display_name = 'Eva', default_currency = 'USD' where id = '00000000-0000-0000-0000-0000000000e1';
do $$ begin
  assert (select default_currency from public.profiles where id = '00000000-0000-0000-0000-0000000000e1') = 'USD',
    'Se puede cambiar la divisa por defecto';
end $$;

-- …pero no falsear la fecha de aceptación ni escribir el registro de consentimientos
do $$ begin
  begin
    update public.profiles set terms_accepted_at = '2020-01-01' where id = '00000000-0000-0000-0000-0000000000e1';
    raise exception 'Se ha podido falsear la fecha de los consentimientos';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.consent_events (user_id, kind, granted, version)
    values ('00000000-0000-0000-0000-0000000000e1', 'terms', true, 'x');
    raise exception 'Se ha podido escribir en el registro de consentimientos';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Sin sesión no se puede llamar a las funciones de cuenta
reset request.jwt.claim.sub;
set local role anon;
do $$ begin
  begin
    perform public.borrar_mi_cuenta();
    raise exception 'Un anónimo ha podido llamar a borrar_mi_cuenta';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Eva crea un grupo con Dani y un gasto; después borra su cuenta
reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
insert into public.groups (id, name, created_by)
values ('10000000-0000-0000-0000-0000000000e1', 'Piso', '00000000-0000-0000-0000-0000000000e1');
insert into public.group_members (group_id, user_id, display_name)
values ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000d1', 'Dani');
set local role authenticated;
insert into public.expenses (group_id, description, amount_cents, currency, group_amount_cents, created_by)
values ('10000000-0000-0000-0000-0000000000e1', 'Luz', 6000, 'EUR', 6000, '00000000-0000-0000-0000-0000000000e1');

select public.borrar_mi_cuenta();

reset role;
do $$ begin
  assert not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000e1'), 'La cuenta se borra';
  assert not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'), 'El perfil se borra';
  assert not exists (select 1 from public.consent_events where user_id = '00000000-0000-0000-0000-0000000000e1'),
    'Sus consentimientos se borran';
  assert (select count(*) from public.expenses where group_id = '10000000-0000-0000-0000-0000000000e1') = 1,
    'El gasto se conserva para el resto del grupo';
  assert (select created_by is null from public.groups where id = '10000000-0000-0000-0000-0000000000e1'),
    'El grupo queda sin creador';
  assert (select display_name from public.group_members
          where group_id = '10000000-0000-0000-0000-0000000000e1' and user_id is null) = 'Cuenta borrada',
    'El miembro queda como cuenta borrada, sin datos personales';
  assert (select role from public.group_members
          where group_id = '10000000-0000-0000-0000-0000000000e1' and user_id = '00000000-0000-0000-0000-0000000000d1') = 'owner',
    'Fase 2: el grupo pasa a Dani en vez de quedarse sin propietario';
end $$;

-- Dani sigue viendo el grupo y el gasto
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
do $$ begin
  assert (select count(*) from public.expenses) = 1, 'Dani sigue viendo el gasto';
end $$;

\echo 'Fase 1: todas las pruebas pasan'
rollback;
