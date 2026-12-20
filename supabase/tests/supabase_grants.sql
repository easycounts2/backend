-- Permisos que Supabase concede por defecto al rol authenticated (solo para CI).
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to authenticated;
grant all on all sequences in schema public to authenticated;
revoke insert, update, delete on public.audit_log from anon, authenticated;
