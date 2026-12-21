-- =====================================================================
-- Fase 5 · Toda clave ajena de public tiene índice y toda tabla tiene clave primaria.
-- Una tabla o relación nueva sin ellos hace fallar esta prueba.
-- =====================================================================
\set ON_ERROR_STOP on
do $$
declare r record; n int := 0;
begin
  for r in
    select c.conrelid::regclass as t, c.conname
    from pg_constraint c join pg_class k on k.oid = c.conrelid join pg_namespace s on s.oid = k.relnamespace
    where c.contype = 'f' and s.nspname = 'public'
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid
                      and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey)
  loop
    raise warning 'Clave ajena sin índice: %.%', r.t, r.conname;
    n := n + 1;
  end loop;
  assert n = 0, format('%s claves ajenas sin índice', n);
  for r in
    select k.relname from pg_class k join pg_namespace s on s.oid = k.relnamespace
    where s.nspname = 'public' and k.relkind = 'r'
      and not exists (select 1 from pg_constraint p where p.conrelid = k.oid and p.contype = 'p')
  loop
    raise exception 'Tabla sin clave primaria: public.%', r.relname;
  end loop;
  raise notice 'fase5_indices: OK';
end $$;
