-- =====================================================================
-- Fase 5 · Privacidad entre grupos y entre personas, con dos usuarios de cada rol.
--
-- Dos grupos completos (A y B), cada uno con propietario, administrador, dos miembros,
-- dos observadores y dos invitados sin cuenta (sesión anónima). En los dos hay gastos,
-- pagos, reglas, presupuesto, hijos, avisos, consentimientos, invitaciones, informes,
-- accesos de mediador, recurrentes y recibos.
--
-- Se comprueba, para CADA tabla de public y para CADA persona:
--   · no ve ni una fila de un grupo al que no pertenece (por group_id o por su gasto/miembro);
--   · lo personal (avisos, consentimientos, métricas) solo lo ve su dueño;
--   · los enlaces de invitación solo los ven quienes administran;
--   · los recibos de otro grupo no se pueden leer en Storage;
--   · las funciones de lectura (saldos, informe) rechazan a quien no es del grupo.
-- La lista de tablas se lee del catálogo: una tabla nueva sin regla aquí hace fallar la prueba.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

-- ---------- Personas: 8 por grupo + 1 sin grupo ----------
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-0005-' || lpad(to_hex(g * 16 + i), 12, '0'))::uuid,
       case when r = 'guest' then null else format('%s%s-%s@example.com', r, i, g) end,
       jsonb_build_object('display_name', format('%s %s %s', r, i, g))
from (values (1), (2)) as gs(g),
     (values (1, 'owner'), (2, 'admin'), (3, 'member'), (4, 'member'), (5, 'observer'), (6, 'observer'),
             (7, 'guest'), (8, 'guest')) as ps(i, r);
insert into auth.users (id, email) values ('00000000-0000-0000-0005-0000000000ff', 'nadie@example.com');

create temp table personas (uid uuid primary key, grupo int, rol text, anonima boolean) on commit drop;
insert into personas
select ('00000000-0000-0000-0005-' || lpad(to_hex(g * 16 + i), 12, '0'))::uuid, g, r, r = 'guest'
from (values (1), (2)) as gs(g),
     (values (1, 'owner'), (2, 'admin'), (3, 'member'), (4, 'member'), (5, 'observer'), (6, 'observer'),
             (7, 'guest'), (8, 'guest')) as ps(i, r);
insert into personas values ('00000000-0000-0000-0005-0000000000ff', 0, 'nadie', false);
grant select on personas to authenticated;

create temp table grupos (n int primary key, id uuid) on commit drop;
grant select, insert on grupos to authenticated;

-- ---------- Cada propietario crea su grupo y lo llena con la API ----------
create function pg_temp.poblar(n int) returns void language plpgsql as $$
declare
  g uuid;
  yo uuid;
  otro uuid;
  e uuid;
begin
  g := public.crear_grupo(format('Grupo %s', n), 'coparentalidad');
  insert into grupos values (n, g);
end $$;
grant execute on function pg_temp.poblar(int) to authenticated;

create function pg_temp.datos(n int) returns void language plpgsql as $$
declare
  g uuid := (select id from grupos where grupos.n = datos.n);
  yo uuid;
  otro uuid;
  e uuid;
begin
  select id into yo from public.group_members where group_id = g and role = 'owner';
  select m.id into otro from public.group_members m join personas p on p.uid = m.user_id
   where m.group_id = g and p.rol = 'member' order by m.display_name limit 1;
  e := public.guardar_gasto(g, format('Comedor %s', n), 9000,
    jsonb_build_array(jsonb_build_object('member_id', yo, 'amount_cents', 9000)),
    jsonb_build_array(jsonb_build_object('member_id', yo, 'amount_cents', 4500),
                      jsonb_build_object('member_id', otro, 'amount_cents', 4500)),
    'exact', 'colegio', current_date, 'nota privada del grupo', false, null, null);
  perform public.guardar_regla(g, 'ask', 'colegio', 50000::bigint, null::smallint, null);
  perform public.fijar_presupuesto(g, null, 100000);
  perform public.guardar_hijo(g, format('Hijo %s', n));
  perform public.guardar_avisos(g, true, array['reminder']::public.notice_kind[]);
  perform public.registrar_consentimientos('2026-12', false);
  perform public.crear_invitacion(g);
  perform public.generar_informe(g, current_date - 30, current_date);
  perform public.proponer_mediador(g, 'Mediadora', 7);
  perform public.pactar_silencio(g, true);
  perform public.guardar_recurrente(g, format('Luz %s', n), 6000, yo, array[yo, otro], 'monthly', current_date, 'casa', null, null);
end $$;
grant execute on function pg_temp.datos(int) to authenticated;

-- El miembro acepta el gasto (solo entonces hay deuda) y después paga 10 € por Bizum.
create function pg_temp.aceptar_y_pagar(n int) returns void language plpgsql as $$
declare
  g uuid := (select id from grupos where grupos.n = aceptar_y_pagar.n);
  yo uuid := (select id from public.group_members where group_id = g and user_id = auth.uid());
  duena uuid := (select id from public.group_members where group_id = g and role = 'owner');
begin
  perform public.decidir_gasto((select id from public.expenses where group_id = g limit 1), true, null);
  perform public.registrar_liquidacion(g, yo, duena, 1000, 'bizum', current_date, null, gen_random_uuid());
  perform public.registrar_consentimientos('2026-12', true);
  perform public.guardar_avisos(g, false, array[]::public.notice_kind[]);
end $$;
grant execute on function pg_temp.aceptar_y_pagar(int) to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"is_anonymous": false}';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0005-000000000011', true);
select pg_temp.poblar(1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0005-000000000021', true);
select pg_temp.poblar(2);
reset role;

-- Altas de los demás roles (como en el resto de pruebas, preparadas como administrador de la base).
insert into public.group_members (group_id, user_id, display_name, role)
select g.id, p.uid, p.rol || ' ' || p.grupo || ' ' || p.uid,
       case p.rol when 'guest' then 'member' else p.rol end::public.member_role
from personas p join grupos g on g.n = p.grupo
where p.rol <> 'owner';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0005-000000000011', true);
select pg_temp.datos(1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0005-000000000021', true);
select pg_temp.datos(2);
-- El primer «member» de cada grupo (…13 y …23, primero por nombre) es el que comparte el gasto.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0005-000000000013', true);
select pg_temp.aceptar_y_pagar(1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0005-000000000023', true);
select pg_temp.aceptar_y_pagar(2);
reset role;

-- Datos que la API crea en otros momentos: métricas y recibos (se preparan como administrador).
insert into public.product_events (name, install, occurred_at)
select 'group_created', gen_random_uuid(), now() from generate_series(1, 2);
-- La persona sin grupo ha pedido entrar en los dos: solo lo ven ella y quienes administran cada uno.
insert into public.group_join_requests (group_id, invitation_id, user_id, display_name, role)
select i.group_id, i.id, '00000000-0000-0000-0005-0000000000ff', 'Nadie', 'member' from public.group_invitations i;
insert into storage.buckets (id, name) values ('receipts', 'receipts') on conflict do nothing;
insert into storage.objects (bucket_id, name, owner)
select 'receipts', g.id || '/' || e.id || '/foto.jpg', null
from grupos g join public.expenses e on e.group_id = g.id;

-- Comprobación de que hay datos que filtrar: el propietario de cada grupo ve sus filas.
create function pg_temp.filas(t text) returns bigint language plpgsql as $$
declare c bigint;
begin
  execute format('select count(*) from public.%I', t) into c;
  return c;
end $$;
grant execute on function pg_temp.filas(text) to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0005-000000000021', true);
do $$
declare t text;
begin
  foreach t in array array['expenses', 'expense_payers', 'expense_shares', 'expense_approvals', 'settlements',
    'approval_rules', 'group_budgets', 'group_children', 'notification_prefs', 'consent_events',
    'group_invitations', 'group_join_requests', 'legal_reports', 'mediator_grants', 'group_agreements', 'recurring_expenses', 'audit_log'] loop
    assert pg_temp.filas(t) > 0, format('La prueba no ha preparado datos en %s', t);
  end loop;
end $$;
reset role;

-- ---------- Reglas de visibilidad por tabla ----------
-- 'grupo'      → solo filas de mis grupos (por group_id)
-- 'gasto'      → solo filas de gastos de mis grupos (por expense_id)
-- 'miembro'    → solo filas de miembros de mis grupos (por member_id)
-- 'mio'        → solo mis filas (por user_id)
-- 'nadie'      → nadie las lee por la API
-- 'admin'      → solo quien administra ese grupo
-- 'admin_o_mia' → quien administra ese grupo y quien hizo la petición
-- 'grupos'     → la tabla groups (por id)
-- 'perfiles'   → yo y quienes comparten grupo conmigo
-- 'publica'    → todo el mundo (precios)
-- 'referidor'  → solo los grupos que traje yo
create temp table reglas (tabla text primary key, regla text not null) on commit drop;
insert into reglas values
  ('approval_rules', 'grupo'), ('audit_log', 'grupo'), ('consent_events', 'mio'),
  ('expense_approvals', 'grupo'), ('expense_messages', 'grupo'), ('expense_payers', 'gasto'),
  ('expense_preapprovals', 'grupo'), ('expense_shares', 'gasto'), ('expenses', 'grupo'),
  ('group_agreements', 'grupo'), ('group_budgets', 'grupo'), ('group_children', 'grupo'),
  ('group_invitations', 'admin'), ('group_join_requests', 'admin_o_mia'), ('group_members', 'grupo'), ('groups', 'grupos'),
  ('legal_reports', 'grupo'), ('mediator_access_log', 'grupo'), ('mediator_approvals', 'grupo'),
  ('mediator_grants', 'grupo'), ('month_closings', 'grupo'), ('notification_prefs', 'mio'),
  ('product_events', 'nadie'), ('profiles', 'perfiles'), ('push_tokens', 'nadie'), ('recurring_expenses', 'grupo'),
  ('settlements', 'grupo'), ('split_presets', 'grupo'),
  ('billing_config', 'publica'), ('group_entitlements', 'grupo'), ('referral_codes', 'mio'), ('referral_redemptions', 'referidor'),
  ('bank_waitlist', 'mio'), ('ledger_chain', 'grupo'), ('group_safety', 'grupo');
grant select on reglas to authenticated, anon;

do $$
declare
  t text;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' loop
    assert exists (select 1 from reglas where tabla = t),
      format('La tabla public.%s no tiene regla de privacidad en esta prueba: añádela', t);
  end loop;
end $$;

-- Mis grupos según la base (como administrador, sin RLS), para comparar con lo que se ve.
create temp table pertenencia as
select m.user_id as uid, m.group_id, m.role from public.group_members m where m.user_id is not null;
grant select on pertenencia to authenticated;
create temp table gasto_grupo as select id, group_id from public.expenses;
grant select on gasto_grupo to authenticated;
create temp table miembro_grupo as select id, group_id from public.group_members;
grant select on miembro_grupo to authenticated;

-- Cuenta las filas que la persona actual ve y NO debería ver según la regla de la tabla.
create function pg_temp.fugas(t text, regla text, yo uuid) returns bigint language plpgsql as $$
declare c bigint;
begin
  case regla
    when 'grupo' then
      execute format('select count(*) from public.%I x where x.group_id not in
        (select group_id from pertenencia where uid = $1)', t) using yo into c;
    when 'gasto' then
      execute format('select count(*) from public.%I x join gasto_grupo e on e.id = x.expense_id
        where e.group_id not in (select group_id from pertenencia where uid = $1)', t) using yo into c;
    when 'miembro' then
      execute format('select count(*) from public.%I x join miembro_grupo m on m.id = x.member_id
        where m.group_id not in (select group_id from pertenencia where uid = $1)', t) using yo into c;
    when 'mio' then
      execute format('select count(*) from public.%I x where x.user_id is distinct from $1', t) using yo into c;
    when 'nadie' then
      begin
        execute format('select count(*) from public.%I', t) into c;
      exception when insufficient_privilege then c := 0; -- ni siquiera hay permiso de lectura
      end;
    when 'admin' then
      execute format('select count(*) from public.%I x where x.group_id not in
        (select group_id from pertenencia where uid = $1 and role in (''owner'', ''admin''))', t) using yo into c;
    when 'admin_o_mia' then
      execute format('select count(*) from public.%I x where x.user_id is distinct from $1 and x.group_id not in
        (select group_id from pertenencia where uid = $1 and role in (''owner'', ''admin''))', t) using yo into c;
    when 'grupos' then
      execute 'select count(*) from public.groups x where x.id not in
        (select group_id from pertenencia where uid = $1)' using yo into c;
    when 'publica' then
      c := 0; -- precios públicos: no hay nada que filtrar
    when 'referidor' then
      execute format('select count(*) from public.%I x where x.referrer is distinct from $1', t) using yo into c;
    when 'perfiles' then
      execute 'select count(*) from public.profiles x where x.id <> $1 and x.id not in
        (select o.uid from pertenencia o join pertenencia y on y.group_id = o.group_id where y.uid = $1)'
        using yo into c;
  end case;
  return c;
end $$;
grant execute on function pg_temp.fugas(text, text, uuid) to authenticated;

-- ---------- La comprobación: cada persona, cada tabla ----------
create function pg_temp.revisar(yo uuid) returns void language plpgsql as $$
declare
  r record;
  n bigint;
  ajeno uuid := (select g.id from grupos g join personas p on p.uid = yo where g.n <> p.grupo limit 1);
  ajeno_gasto uuid;
begin
  for r in select * from reglas loop
    n := pg_temp.fugas(r.tabla, r.regla, yo);
    assert n = 0, format('%s ve %s filas de public.%s que no le corresponden', yo, n, r.tabla);
  end loop;
  -- Recibos: solo los de mis grupos.
  select count(*) into n from storage.objects o
   where o.bucket_id = 'receipts'
     and (storage.foldername(o.name))[1]::uuid not in (select group_id from pertenencia where uid = yo);
  assert n = 0, format('%s ve %s recibos de otro grupo', yo, n);
  -- Funciones de lectura: rechazan un grupo ajeno.
  if ajeno is null then
    ajeno := (select id from grupos where n = 1);
  end if;
  begin
    perform public.saldos_grupo(ajeno);
    raise exception 'saldos_grupo devuelve datos de un grupo ajeno a %', yo;
  exception when insufficient_privilege or no_data_found then null;
  end;
  begin
    perform public.generar_informe(ajeno, current_date - 30, current_date);
    raise exception 'generar_informe funciona en un grupo ajeno para %', yo;
  exception when insufficient_privilege or no_data_found then null;
  end;
  select id into ajeno_gasto from gasto_grupo where group_id = ajeno limit 1;
  begin
    perform public.pedir_informacion(ajeno_gasto, '¿Qué es esto?');
    raise exception 'pedir_informacion funciona en un gasto ajeno para %', yo;
  exception when insufficient_privilege or no_data_found then null;
  end;
end $$;
grant execute on function pg_temp.revisar(uuid) to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', p.uid::text, true),
       set_config('request.jwt.claims', json_build_object('is_anonymous', p.anonima)::text, true),
       pg_temp.revisar(p.uid)
from personas p order by p.grupo, p.rol;

-- Sin sesión (anon): no ve nada de nada.
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
do $$
declare t text; n bigint;
begin
  for t in select tabla from reglas where regla <> 'publica' loop
    begin
      execute format('select count(*) from public.%I', t) into n;
      assert n = 0, format('Sin sesión se ven %s filas de public.%s', n, t);
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;

do $$ begin raise notice 'fase5_privacidad: OK (% personas × % tablas)',
  (select count(*) from personas), (select count(*) from reglas); end $$;
rollback;
