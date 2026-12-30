#!/bin/bash
# Recorrido completo con dos personas (Ana y Bruno) sobre la web exportada, sin tocar Supabase.
# Uso: scripts/e2e/run.sh   (preparar.sh busca o descarga Postgres, PostgREST y Playwright)
set -e
cd "$(dirname "$0")/../.."
source scripts/e2e/preparar.sh || exit $?
export PGPASSWORD=postgres DIST=/tmp/e2e/dist SHOTS=/tmp/e2e/shots
U="postgresql://postgres:postgres@localhost:5432"
pkill -x postgrest || true; pkill -f "scripts/e2e/gateway.cjs" || true; pkill -f "scripts/e2e/srv.cjs" || true
psql "$U/postgres" -qc "drop database if exists rest" -c "create database rest" >/dev/null
psql "$U/rest" -q -f supabase/tests/supabase_stub.sql >/dev/null
for f in supabase/migrations/*.sql; do psql "$U/rest" -q -v ON_ERROR_STOP=1 -1 -f "$f" >/dev/null 2>&1; done
psql "$U/rest" -q -v ON_ERROR_STOP=1 -f supabase/tests/supabase_grants.sql
# PostgREST 12 pasa el usuario en request.jwt.claims (el stub de CI lee request.jwt.claim.sub).
psql "$U/rest" -qc "create or replace function auth.uid() returns uuid language sql stable as \$\$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), current_setting('request.jwt.claims', true)::jsonb->>'sub')::uuid \$\$;"
psql "$U/rest" -qc "do \$\$begin if not exists(select 1 from pg_roles where rolname='authenticator') then create role authenticator login password 'auth' noinherit; end if; end\$\$" -c "grant anon, authenticated, service_role to authenticator" 2>/dev/null
# La misma puerta única que en producción (supabase/migrations/20261227105628_encender_limites.sql).
export PGRST_DB_PRE_REQUEST=private.antes_de_peticion
# La edad se exige como en producción después de publicar la web (docs/OPERACION.md).
psql "$U/rest" -qAtc "select private.exigir_edad(true), private.exigir_acuerdo(true)" >/dev/null
PGRST_DB_URI=postgres://authenticator:auth@localhost:5432/rest PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
  PGRST_JWT_SECRET='una-clave-local-de-pruebas-de-32-caracteres!!' PGRST_SERVER_PORT=3300 "$POSTGREST" > /tmp/e2e-postgrest.log 2>&1 &
# La exportación se rehace si el código ha cambiado, y sin la caché de Metro (-c), que el 23/12 sirvió un módulo
# viejo: cualquiera de las dos cosas daría por bueno lo que no se ha probado.
SELLO=$( (git rev-parse HEAD; git diff HEAD -- src assets public app.json package-lock.json scripts/tras-exportar.mjs scripts/sw.js; git ls-files -o --exclude-standard -- src | xargs -r cat) | sha256sum | cut -d' ' -f1)
[ "$(cat "$DIST/.sello" 2>/dev/null)" = "$SELLO" ] || rm -rf "$DIST"
[ -d "$DIST" ] || EXPO_PUBLIC_SUPABASE_URL=http://localhost:9000 EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_clave_local_de_pruebas \
  EXPO_PUBLIC_APP_ENV=preview npx expo export -p web -c --output-dir "$DIST" >/dev/null
[ -d "$DIST/ocr" ] || EXPO_PUBLIC_SUPABASE_URL=http://localhost:9000 node scripts/tras-exportar.mjs "$DIST" || exit 1
echo "$SELLO" > "$DIST/.sello"
node scripts/e2e/gateway.cjs > /tmp/e2e-gateway.log 2>&1 &
node scripts/e2e/srv.cjs > /dev/null 2>&1 &
sleep 2; mkdir -p "$SHOTS"; rm -f "$SHOTS"/*.png
node scripts/e2e/flow.cjs || exit 1
node scripts/e2e/toques.cjs || exit 1
node scripts/e2e/segunda-persona.cjs || exit 1
node scripts/e2e/edad.cjs || exit 1
node scripts/e2e/registro.cjs || exit 1
node scripts/e2e/entrada.cjs || exit 1
node scripts/e2e/dinero.cjs || exit 1
node scripts/e2e/pagos.cjs || exit 1
node scripts/e2e/red-mala.cjs || exit 1
node scripts/e2e/repartos.cjs || exit 1
node scripts/e2e/callejones.cjs || exit 1
node scripts/e2e/uso-diario.cjs || exit 1
node scripts/e2e/habito.cjs || exit 1
node scripts/e2e/sin-banco.cjs || exit 1
node scripts/e2e/fallos.cjs || exit 1
node scripts/e2e/acuerdo.cjs || exit 1
node scripts/e2e/recurrente.cjs || exit 1
node scripts/e2e/recibos.cjs || exit 1
node scripts/e2e/ordenar.cjs || exit 1
node scripts/e2e/plantillas.cjs || exit 1
node scripts/e2e/finanzas.cjs || exit 1
node scripts/e2e/denuncias.cjs || exit 1
node scripts/e2e/sin-conexion.cjs || exit 1
node scripts/e2e/seguridad.cjs || exit 1
node scripts/e2e/atacante.cjs || exit 1
if [ "$GALERIA" = 1 ]; then
  mkdir -p "$SHOTS/galeria" "$SHOTS/ingles"; rm -f "$SHOTS"/galeria/*.png "$SHOTS"/ingles/*.png
  SHOTS="$SHOTS/galeria" node scripts/e2e/galeria.cjs || exit 1
  SHOTS="$SHOTS/ingles" node scripts/e2e/ingles.cjs
fi
