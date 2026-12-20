-- Antes concedía permisos después de las migraciones y deshacía sus restricciones.
-- Ahora los permisos por defecto de Supabase se imitan en supabase_stub.sql, antes de migrar.
grant usage on schema public to anon, authenticated;
