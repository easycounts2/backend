-- =====================================================================
-- Permisos cruzados: TODAS las funciones públicas, llamadas con los identificadores de un grupo ajeno.
--
-- La lista sale del catálogo y los argumentos, de su nombre. Una función nueva con un argumento desconocido, o que
-- deje a quien no debe cambiar o leer algo, hace fallar la prueba. Se mira de verdad: tras cada llamada se compara la
-- huella de todas las tablas del grupo con la de antes.
--   · alguien de fuera, un exmiembro y nadie (sin sesión): ni cambian ni leen;
--   · una observadora y un invitado sin cuenta que observa: leen, no cambian;
--   · un enlace caducado y uno revocado no dejan entrar.
-- =====================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-00a1-' || lpad(i::text, 12, '0'))::uuid, n || '@example.com', jsonb_build_object('display_name', n)
from (values (1, 'Ana'), (2, 'Bruno'), (3, 'Observa'), (4, 'Exmiembro'), (5, 'Fuera'), (6, 'Invitada')) x(i, n);
create function pg_temp.soy(i int, anonima boolean default false) returns void language sql as $$
  select set_config('request.jwt.claim.sub', case when i > 0 then '00000000-0000-0000-00a1-' || lpad(i::text, 12, '0') else '' end, true),
         set_config('request.jwt.claims', json_build_object('is_anonymous', anonima)::text, true) $$;
create temp table v (k text primary key, id text) on commit drop;
create function pg_temp.v(x text) returns text language sql stable as $$ select id from v where k = x $$;
insert into storage.buckets (id, name) values ('receipts', 'receipts') on conflict do nothing;

select pg_temp.soy(1);
do $$
declare g uuid; a uuid; b uuid; e uuid; r record; ruta text;
begin
  g := public.crear_grupo('Casa', 'coparentalidad');
  insert into public.group_members (group_id, user_id, display_name, role, left_at) values
    (g, '00000000-0000-0000-00a1-000000000002', 'Bruno', 'member', null),
    (g, '00000000-0000-0000-00a1-000000000003', 'Observa', 'observer', null),
    (g, '00000000-0000-0000-00a1-000000000004', 'Exmiembro', 'admin', now()),
    (g, '00000000-0000-0000-00a1-000000000006', 'Invitada', 'observer', null);
  select id into a from public.group_members where group_id = g and role = 'owner';
  select id into b from public.group_members where group_id = g and display_name = 'Bruno';
  e := public.guardar_gasto(g, 'Colegio', 9000, jsonb_build_array(jsonb_build_object('member_id', a, 'amount_cents', 9000)),
    jsonb_build_array(jsonb_build_object('member_id', b, 'amount_cents', 9000)), 'exact');
  ruta := g || '/' || e || '/a.jpg';
  insert into storage.objects (bucket_id, name) values ('receipts', ruta);
  perform public.adjuntar_recibo(e, ruta);
  insert into v values ('grupo', g), ('gasto', e), ('yo', a), ('otro', b), ('ruta', ruta),
    ('hijo', public.guardar_hijo(g, 'Vera')), ('regla', public.guardar_regla(g, 'ask', 'colegio')),
    ('pre', public.pedir_preaprobacion(g, 'Gafas', 5000)),
    ('recurrente', public.guardar_recurrente(g, 'Comedor', 1000, a, array[a, b], 'monthly', current_date + 1)),
    ('informe', public.generar_informe(g, current_date - 9, current_date)),
    ('cierre', public.cerrar_mes(g, (current_date - interval '1 month')::date)),
    ('sin_cuenta', public.anadir_miembro_sin_cuenta(g, 'Abuela'));
  select * into r from public.crear_invitacion(g, 'member', 7, 5, false);
  insert into v values ('invitacion', r.invitation_id), ('caducado', r.token);
  update public.group_invitations set expires_at = now() - interval '1 minute' where id = r.invitation_id;
  select * into r from public.crear_invitacion(g, 'admin', 7, 5, false);
  insert into v values ('revocado', r.token);
  perform public.revocar_invitacion(r.invitation_id);
  select * into r from public.proponer_mediador(g, 'Laura', 7);
  insert into v values ('mediador', r.grant_id), ('token_mediador', r.token);
  perform pg_temp.soy(2); perform public.decidir_gasto(e, true);
  insert into v values ('pago', public.registrar_liquidacion(g, b, a, 1000));
  perform pg_temp.soy(1);
end $$;
set constraints all immediate; set constraints all deferred;

-- La huella de todo lo que cuelga del grupo, más los grupos que existen.
create function pg_temp.huella() returns text language plpgsql security definer as $$
declare t text; h text; todo text := '';
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
           and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname in ('group_id', 'expense_id') and not a.attisdropped)
           -- Leer deja constancia de que se ha leído: no es un cambio del grupo.
           and c.relname not in ('mediator_access_log') order by 1 loop
    execute format('select coalesce(md5(string_agg(x::text, %L order by x::text)), %L) from public.%I x', '|', '', t) into h;
    todo := todo || t || h;
  end loop;
  select todo || md5(string_agg(x::text, '|' order by x.id)) into todo from public.groups x;
  return md5(todo);
end $$;
grant execute on function pg_temp.huella() to anon, authenticated;

-- Un valor creíble para cada argumento, siempre del grupo ajeno. null = argumento desconocido.
create function pg_temp.arg(fn text, nombre text, tipo text) returns text language sql stable as $$
  select case
    when nombre = 'p_group' then quote_literal(pg_temp.v('grupo')) || '::uuid'
    when nombre = 'p_expense' then case when fn = 'guardar_gasto' then 'null' else quote_literal(pg_temp.v('gasto')) || '::uuid' end
    when nombre = 'p_member' and fn in ('unirse_con_invitacion', 'unirse_como_invitado') then 'null::uuid'
    when nombre = 'p_member' and fn = 'renombrar_miembro' then quote_literal(pg_temp.v('sin_cuenta')) || '::uuid'
    when nombre in ('p_member', 'p_from') then quote_literal(pg_temp.v('otro')) || '::uuid'
    when nombre in ('p_to', 'p_payer') then quote_literal(pg_temp.v('yo')) || '::uuid'
    when nombre = 'p_members' then format('array[%L, %L]::uuid[]', pg_temp.v('yo'), pg_temp.v('otro'))
    when nombre = 'p_settlement' then quote_literal(pg_temp.v('pago')) || '::uuid'
    when nombre = 'p_child' then case when fn = 'guardar_hijo' then 'null' else quote_literal(pg_temp.v('hijo')) || '::uuid' end
    when nombre = 'p_rule' then case when fn = 'guardar_regla' then 'null' else quote_literal(pg_temp.v('regla')) || '::uuid' end
    when nombre = 'p_preapproval' then case when fn = 'guardar_gasto' then 'null' else quote_literal(pg_temp.v('pre')) || '::uuid' end
    when nombre = 'p_id' then case when fn = 'guardar_recurrente' then 'null' else quote_literal(pg_temp.v('recurrente')) || '::uuid' end
    when nombre = 'p_report' then quote_literal(pg_temp.v('informe')) || '::uuid'
    when nombre = 'p_closing' then quote_literal(pg_temp.v('cierre')) || '::uuid'
    when nombre = 'p_invitation' then quote_literal(pg_temp.v('invitacion')) || '::uuid'
    when nombre = 'p_grant' then quote_literal(pg_temp.v('mediador')) || '::uuid'
    when nombre = 'p_request' then quote_literal(gen_random_uuid()) || '::uuid'
    when nombre = 'p_token' then quote_literal(pg_temp.v('caducado'))
    when nombre = 'p_path' then quote_literal(pg_temp.v('ruta'))
    when nombre in ('p_payers') then format('%L::jsonb', jsonb_build_array(jsonb_build_object('member_id', pg_temp.v('yo'), 'amount_cents', 100)))
    when nombre in ('p_shares') then format('%L::jsonb', jsonb_build_array(jsonb_build_object('member_id', pg_temp.v('otro'), 'amount_cents', 100)))
    when nombre = 'p_values' then format('%L::jsonb', jsonb_build_object(pg_temp.v('yo'), 10000))
    when nombre in ('p_amount_cents', 'p_max_amount_cents') then '100::bigint'
    when nombre = 'p_kind' then '''otro'''
    when nombre = 'p_role' then '''member'''
    when nombre = 'p_mode' then '''preapproved'''
    when nombre = 'p_frequency' then '''monthly'''
    when nombre = 'p_method' then '''otro'''
    when nombre = 'p_split' then '''exact'''
    when nombre = 'p_platform' then '''ios'''
    when nombre in ('p_muted_kinds', 'p_weights', 'p_doc_days', 'p_client_key', 'p_version', 'p_note', 'p_orig_amount_cents',
      'p_orig_currency', 'p_fx_rate', 'p_fx_date', 'p_fx_source') then 'null'
    when nombre in ('p_from_date', 'p_spent_at', 'p_settled_on', 'p_start_on') then 'current_date'
    when nombre = 'p_month' then '(current_date - interval ''2 months'')::date'
    when nombre in ('p_target_cents') then '100::bigint'
    when nombre in ('p_fixed', 'p_fixed_on') then 'null'
    when nombre = 'p_every' then '''mes'''
    when nombre in ('p_accept', 'p_back', 'p_active', 'p_archived', 'p_agree', 'p_on', 'p_muted', 'p_opt_in', 'p_marketing', 'p_is_extraordinary',
      'p_requires_approval', 'p_needs_approval') then 'true'
    when nombre in ('p_days', 'p_max_uses') then '5'
    when nombre in ('p_name', 'p_description', 'p_concept', 'p_label', 'p_reason', 'p_question', 'p_answer', 'p_category', 'p_version', 'p_bank') then '''Intruso'''
    when nombre = 'p_currency' then '''EUR'''
    when nombre = 'p_code' then '''ABCDEFGH'''
    when nombre = 'p_hash' then quote_literal(repeat('a', 64))
    when nombre = 'p_events' then '''[]''::jsonb'
  end $$;
-- generar_informe usa p_from y p_to como fechas; registrar_consentimientos, p_version como texto.
create function pg_temp.llamada(f oid) returns text language plpgsql stable as $$
declare p pg_proc; i int; x text; partes text[] := '{}'; tipos oid[];
begin
  select * into p from pg_proc where oid = f; tipos := p.proargtypes::oid[];
  for i in 1..p.pronargs loop
    x := case when tipos[i - 1] = 'date'::regtype then coalesce(nullif(pg_temp.arg(p.proname, p.proargnames[i], 'date'), 'null'), 'current_date')
              when p.proname = 'registrar_consentimientos' and p.proargnames[i] = 'p_version' then '''v1'''
              else pg_temp.arg(p.proname, p.proargnames[i], format_type(tipos[i - 1], null)) end;
    if tipos[i - 1] = 'date'::regtype and x like '%uuid%' then x := 'current_date'; end if;
    if x is null then raise exception 'permisos_cruzados: no sé qué pasar a %.% : añádelo en pg_temp.arg', p.proname, p.proargnames[i]; end if;
    partes := partes || format('%I => %s', p.proargnames[i], x);
  end loop;
  return format('select to_jsonb(r)::text from public.%I(%s) r', p.proname, array_to_string(partes, ', '));
end $$;

-- Lo que cada cual puede hacer con lo suyo: no toca el grupo ajeno.
create temp table propias (fn text primary key) on commit drop;
insert into propias values ('borrar_mi_cuenta'), ('borrar_mi_cuenta_invitado'), ('salir_del_grupo');

create function pg_temp.atacar(quien text, lee boolean) returns int language plpgsql as $$
declare f record; antes text := pg_temp.huella(); res text; n int := 0; q text; fallo text;
begin
  for f in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
           and p.proname not in (select fn from propias) and has_function_privilege(p.oid, 'execute') order by p.proname loop
    q := pg_temp.llamada(f.oid); res := null; fallo := null;
    begin
      execute q into res;
      if pg_temp.huella() <> antes and not (f.proname in ('crear_grupo')) then fallo := 'cambia datos del grupo'; end if;
      -- Quien está fuera no puede sacar nada del grupo: ni un nombre, ni un concepto, ni un importe.
      if not lee and res ~ 'Colegio|Bruno|Observa|Vera|Abuela|9000' then fallo := 'lee datos del grupo: ' || left(res, 200); end if;
      raise exception using errcode = 'ZZ001';
    exception
      when sqlstate 'ZZ001' then null;
      when insufficient_privilege or no_data_found or invalid_parameter_value or check_violation or unique_violation then null;
    end;
    if fallo is not null then raise exception '% con %: %', quien, f.proname, fallo; end if;
    n := n + 1;
  end loop;
  return n;
end $$;
grant select on v, propias to anon, authenticated;

set local role authenticated;
do $$
declare n int;
begin
  perform pg_temp.soy(5); n := pg_temp.atacar('Alguien de fuera', false); assert n >= 65, format('solo %s funciones', n);
  perform pg_temp.soy(4); perform pg_temp.atacar('Un exmiembro', false);
  perform pg_temp.soy(3);
end $$;
reset role;

-- Quien observa lee, y puede ajustar solo lo suyo (sus avisos), hacer un informe o cortar el acceso de una mediadora
-- (decisión del 21/12, probada en fase2_mediador_test.sql). Nada más cambia.
create function pg_temp.observa(quien text) returns void language plpgsql as $$
declare f record; antes text := pg_temp.huella(); fallo text;
begin
  for f in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
           and p.proname not in (select fn from propias) and p.proname not in ('guardar_avisos', 'generar_informe', 'crear_grupo', 'revocar_mediador')
           and has_function_privilege(p.oid, 'execute') order by p.proname loop
    fallo := null;
    begin
      execute pg_temp.llamada(f.oid);
      if pg_temp.huella() <> antes then fallo := 'cambia datos del grupo'; end if;
      raise exception using errcode = 'ZZ001';
    exception
      when sqlstate 'ZZ001' then null;
      when insufficient_privilege or no_data_found or invalid_parameter_value or check_violation or unique_violation then null;
    end;
    if fallo is not null then raise exception '% con %: %', quien, f.proname, fallo; end if;
  end loop;
end $$;
set local role authenticated;
select pg_temp.soy(3), pg_temp.observa('Una observadora');
select pg_temp.soy(6, true), pg_temp.observa('Una invitada que observa');
do $$ begin
  perform pg_temp.soy(5);
  begin perform public.unirse_con_invitacion(pg_temp.v('caducado')); raise exception 'entra con un enlace caducado';
  exception when invalid_parameter_value then null; end;
  begin perform public.unirse_con_invitacion(pg_temp.v('revocado')); raise exception 'entra con un enlace revocado';
  exception when invalid_parameter_value then null; end;
  -- Recibos: ni quien está fuera ni quien salió. La observadora sí.
  perform pg_temp.soy(5); assert (select count(*) from storage.objects) = 0, 'alguien de fuera ve el recibo';
  perform pg_temp.soy(4); assert (select count(*) from storage.objects) = 0, 'un exmiembro ve el recibo';
  assert (select count(*) from public.expenses) = 0 and (select count(*) from public.group_members where user_id is distinct from auth.uid()) = 0
     and (select count(*) from public.audit_log) = 0 and (select count(*) from public.ledger_chain) = 0, 'un exmiembro sigue leyendo';
  perform pg_temp.soy(3); assert (select count(*) from storage.objects) = 1, 'la observadora sí ve el recibo';
end $$;
reset role;
set local role anon;
select pg_temp.soy(0);
do $$ declare n int; begin
  n := pg_temp.atacar('Sin sesión', false);
  -- 5 hasta el 27/12/2026; 8 con el formulario público de denuncias (aprobado por Sergio).
  assert n <= 8, format('sin sesión se pueden llamar %s funciones: eran 8', n);
end $$;
reset role;
rollback;
