# Se carga con «source» desde run.sh. Deja listo lo que el recorrido necesita, sin instalar nada en el repo:
# Postgres en localhost:5432 (postgres/postgres), PostgREST 12 en $POSTGREST y Playwright en NODE_PATH.
H=${E2E_TOOLS:-/tmp/easycounts-tools}; mkdir -p "$H"
if ! PGPASSWORD=postgres psql -h localhost -U postgres -qAtc 'select 1' >/dev/null 2>&1; then
  B=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)
  [ -n "$B" ] || { echo "Falta Postgres en localhost:5432 (postgres/postgres)"; return 77; }
  C=""; [ "$(id -u)" = 0 ] && { C="runuser -u postgres --"; mkdir -p "$H/pg" && chown postgres "$H" "$H/pg"; }
  [ -d "$H/pg/d" ] || $C "$B/initdb" -D "$H/pg/d" -U postgres -A trust >/dev/null
  $C "$B/pg_ctl" -D "$H/pg/d" -o "-p 5432 -k $H/pg -c fsync=off" -l "$H/pg/log" -w start >/dev/null || return 1
fi
POSTGREST=$(command -v "${POSTGREST:-postgrest}" 2>/dev/null || echo "$H/postgrest")
if [ ! -x "$POSTGREST" ]; then
  curl -fsSL https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz |
    tar xJ -C "$H" || { echo "No se pudo descargar PostgREST"; return 1; }
fi
export POSTGREST
if ! node -e "require('playwright')" 2>/dev/null; then
  G=$(npm root -g 2>/dev/null)
  if [ -n "$G" ] && NODE_PATH="$G" node -e "require('playwright')" 2>/dev/null; then export NODE_PATH="$G"
  else
    npm install --silent --no-save --prefix "$H" playwright@1.63.0 && export NODE_PATH="$H/node_modules" || return 1
    npx --prefix "$H" playwright install chromium >/dev/null 2>&1 || true
  fi
fi
