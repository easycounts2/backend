-- =====================================================================
-- De otra persona solo se ve lo del grupo, y borrar es borrar.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-00dd-000000000001', 'ana@example.com', '{"display_name":"Anacleta Prueba","consent_version":"v1","terms_accepted":true,"marketing_opt_in":true}'),
  ('00000000-0000-0000-00dd-000000000002', 'bruno@example.com', '{"display_name":"Bruno"}'),
  ('00000000-0000-0000-00dd-000000000003', 'sola@example.com', '{"display_name":"Solana Prueba"}');
create function pg_temp.soy(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-00dd-' || lpad(i::text, 12, '0'), true) $$;
insert into storage.buckets (id, name) values ('receipts', 'receipts'), ('avatars', 'avatars') on conflict do nothing;
insert into storage.objects (bucket_id, name) values ('avatars', '00000000-0000-0000-00dd-000000000001/avatar-1.jpg');

select pg_temp.soy(1);
select set_config('t.g', public.crear_grupo('Casa')::text, true);
insert into public.group_members (group_id, user_id, display_name) values
  (current_setting('t.g')::uuid, '00000000-0000-0000-00dd-000000000002', 'Bruno');

set local role authenticated;
select pg_temp.soy(2);
do $$
begin
  assert (select count(*) from public.profiles) = 1, 'se leen consentimientos e idioma de otra persona';
  assert (select count(*) from storage.objects where bucket_id = 'avatars') = 0, 'se ve la foto de otra persona';
  assert exists (select 1 from public.group_members where display_name = 'Anacleta Prueba'), 'el nombre en el grupo sí';
  begin
    update public.profiles set avatar_url = 'https://ejemplo.invalid/pixel.png'; raise exception 'admite una imagen externa';
  exception when check_violation then null;
  end;
  update public.profiles set avatar_url = '00000000-0000-0000-00dd-000000000002/avatar-1.jpg';
end $$;
reset role;

-- Ni la app ni la sesión anónima tienen permisos de tabla de más. Se lee del catálogo: una tabla nueva también cuenta.
do $$
declare malas text;
begin
  select string_agg(distinct format('%s:%s:%s', table_name, grantee, privilege_type), ', ') into malas
  from information_schema.role_table_grants
  where table_schema in ('public', 'private') and grantee in ('anon', 'authenticated')
    and (privilege_type <> 'SELECT' or (grantee = 'anon' and table_name <> 'billing_config') or table_schema = 'private');
  assert malas is null, 'permisos de más: ' || malas;
  select string_agg(format('%s.%s', table_name, column_name), ', ' order by table_name, column_name) into malas
  from information_schema.column_privileges
  where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('INSERT', 'UPDATE');
  assert malas = 'groups.auto_accept, groups.currency, groups.decision_days, groups.kind, groups.name, groups.requires_approval, '
    || 'profiles.avatar_url, profiles.default_currency, profiles.display_name, profiles.locale', 'columnas que se escriben: ' || malas;
  create table public.tabla_nueva (id int);
  assert not has_table_privilege('authenticated', 'public.tabla_nueva', 'insert') and not has_table_privilege('anon', 'public.tabla_nueva', 'select'),
    'una tabla nueva nace abierta';
  drop table public.tabla_nueva;
  assert not has_table_privilege('service_role', 'public.ledger_chain', 'update') and not has_table_privilege('service_role', 'public.audit_log', 'delete'),
    'la clave del servidor cambia el historial';
end $$;

-- Ana borra su cuenta: su nombre no queda en ningún sitio que se pueda leer, y las cuentas de Bruno siguen.
select pg_temp.soy(1);
select public.guardar_gasto(current_setting('t.g')::uuid, 'Compra', 1000,
  jsonb_build_array(jsonb_build_object('member_id', (select id from public.group_members where role = 'owner'), 'amount_cents', 1000)),
  (select jsonb_agg(jsonb_build_object('member_id', id, 'amount_cents', 500)) from public.group_members), 'equal');
set constraints all immediate; set constraints all deferred;
select public.borrar_mi_cuenta();
set constraints all immediate; set constraints all deferred;
create function pg_temp.donde(q text) returns text language plpgsql as $$
declare t record; n bigint; sale text := '';
begin
  for t in select c.oid::regclass as r from pg_class c where c.relkind = 'r' and c.relnamespace in ('public'::regnamespace, 'private'::regnamespace, 'auth'::regnamespace) loop
    execute format('select count(*) from %s x where to_jsonb(x)::text like $1', t.r) using '%' || q || '%' into n;
    if n > 0 then sale := sale || t.r || ' '; end if;
  end loop;
  return sale;
end $$;
do $$ begin
  assert pg_temp.donde('Anacleta') = '', 'su nombre sigue en: ' || pg_temp.donde('Anacleta');
  assert pg_temp.donde('00000000-0000-0000-00dd-000000000001') = '', 'su cuenta sigue en: ' || pg_temp.donde('00000000-0000-0000-00dd-000000000001');
  assert (select count(*) from public.expenses where group_id = current_setting('t.g')::uuid) = 1, 'el gasto se conserva para Bruno';
  assert (private.ledger_check(current_setting('t.g')::uuid) ->> 'intact')::boolean, 'borrar la cuenta rompe el registro';
end $$;

-- Quien está a solas en un grupo se lo lleva entero, recibos incluidos.
select pg_temp.soy(3);
select set_config('t.s', public.crear_grupo('Lo de Vera', 'coparentalidad')::text, true);
select public.guardar_hijo(current_setting('t.s')::uuid, 'Veruska');
select public.anadir_miembro_sin_cuenta(current_setting('t.s')::uuid, 'El otro hogar');
do $$ declare yo uuid; otro uuid; e uuid; begin
  select id into yo from public.group_members where group_id = current_setting('t.s')::uuid and user_id is not null;
  select id into otro from public.group_members where group_id = current_setting('t.s')::uuid and user_id is null;
  e := public.guardar_gasto(current_setting('t.s')::uuid, 'Libros', 3000, jsonb_build_array(jsonb_build_object('member_id', yo, 'amount_cents', 3000)),
    jsonb_build_array(jsonb_build_object('member_id', otro, 'amount_cents', 3000)), 'exact');
  perform public.registrar_liquidacion(current_setting('t.s')::uuid, otro, yo, 1000);
  insert into storage.objects (bucket_id, name) values ('receipts', current_setting('t.s') || '/' || e || '/a.jpg');
end $$;
set constraints all immediate; set constraints all deferred;
select public.borrar_mi_cuenta();
set constraints all immediate; set constraints all deferred;
do $$ begin
  assert not exists (select 1 from public.groups where id = current_setting('t.s')::uuid), 'el grupo sigue ahí';
  assert pg_temp.donde('Veruska') = '' and pg_temp.donde('Solana') = '' and pg_temp.donde('Libros') = '',
    'queda rastro en: ' || pg_temp.donde('Veruska') || pg_temp.donde('Solana') || pg_temp.donde('Libros');
  assert (select count(*) from private.outbox where kind = 'borrar_archivo' and payload ->> 'path' like current_setting('t.s') || '/%') = 1,
    'nadie ha encargado borrar el recibo';
end $$;

-- Si se van todos, el grupo espera 90 días y se borra. Mientras quede alguien, nunca.
select pg_temp.soy(2);
select public.salir_del_grupo(current_setting('t.g')::uuid);
do $$ begin
  assert private.borrar_grupos_sin_nadie(90) = 0, 'se borra antes de tiempo';
  update public.group_members set left_at = now() - interval '91 days' where group_id = current_setting('t.g')::uuid;
  assert private.borrar_grupos_sin_nadie(90) = 1, 'no se borra nunca';
  assert not exists (select 1 from public.groups where id = current_setting('t.g')::uuid), 'dice que lo borra y no';
end $$;
rollback;
