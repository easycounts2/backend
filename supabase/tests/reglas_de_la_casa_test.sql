-- =====================================================================
-- Reglas de la casa: lo que toda tabla y función nueva tiene que cumplir, comprobado sobre el catálogo.
-- No depende de que alguien se acuerde de escribir la prueba de su tabla: lo nuevo entra solo.
-- =====================================================================
\set ON_ERROR_STOP on
begin;

do $$ declare mal text; begin
  -- 1. Ninguna tabla publicada sin control de acceso por filas.
  select string_agg(c.relname, ', ') into mal from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity;
  assert mal is null, 'Tablas sin RLS: ' || mal;

  -- 2. Una vista se salta el RLS de sus tablas salvo que use los permisos de quien pregunta.
  select string_agg(c.relname, ', ') into mal from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
     and (c.relkind = 'm' or not coalesce(c.reloptions::text ~* 'security_invoker=(true|on|1)', false));
  assert mal is null, 'Vistas que se saltan el RLS: ' || mal;

  -- 3. El dinero, en céntimos enteros: ni decimales ni coma flotante.
  select string_agg(a.attrelid::regclass || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod), ', ') into mal
    from pg_attribute a join pg_class c on c.oid = a.attrelid
   where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace) and c.relkind in ('r', 'p', 'v')
     and a.attnum > 0 and not a.attisdropped
     and ((a.attname like '%\_cents' and a.atttypid not in ('int4'::regtype, 'int8'::regtype))
       or a.atttypid in ('float4'::regtype, 'float8'::regtype, 'money'::regtype));
  assert mal is null, 'Dinero que no va en céntimos enteros: ' || mal;

  -- 4. Una función con permisos de dueño fija su ruta de búsqueda: si no, se le cambia una tabla por otra.
  select string_agg(p.oid::regprocedure::text, ', ') into mal from pg_proc p
   where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef
     and not exists (select 1 from unnest(p.proconfig) x where x in ('search_path=', 'search_path=""'));
  assert mal is null, 'Funciones con permisos de dueño sin search_path vacío: ' || mal;

  -- 5. La app no escribe en ninguna tabla: todo pasa por funciones que comprueban permisos.
  select string_agg(distinct c.relname || ' (' || r || ')', ', ') into mal
    from pg_class c cross join unnest(array['anon', 'authenticated']) r cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) x
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and has_table_privilege(r, c.oid, x);
  assert mal is null, 'La app puede escribir a mano en: ' || mal;
end $$;

\echo 'Reglas de la casa: todas las pruebas pasan'
rollback;
