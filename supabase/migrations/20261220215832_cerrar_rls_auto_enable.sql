-- rls_auto_enable la crea Supabase para activar RLS en tablas nuevas (event trigger ensure_rls).
-- No tiene sentido llamarla por la API: se quita el permiso. El event trigger sigue funcionando.
do $$
begin
  if exists (select 1 from pg_proc where proname = 'rls_auto_enable' and pronamespace = 'public'::regnamespace) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
