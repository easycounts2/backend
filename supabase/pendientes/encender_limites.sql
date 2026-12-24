-- =====================================================================
-- easycounts · Enciende la puerta única (private.antes_de_peticion, migración anterior).
-- FUERA de migrations/ a propósito: la integración de Supabase con GitHub mira esa carpeta al fusionar en main y podría
-- aplicarla sola. Al aplicarla, con el OK de Sergio, moverla allí con el número que le ponga Supabase.
-- Va aparte de la anterior: afecta a TODAS las peticiones. Tras aplicarla, abrir la web y apuntar un gasto.
-- Apagarla en segundos:  alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    alter role authenticator set pgrst.db_pre_request = 'private.antes_de_peticion';
    notify pgrst, 'reload config';
  end if;
end $$;
