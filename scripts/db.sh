#!/usr/bin/env bash
# Base de datos de pruebas: migraciones desde cero y cada prueba SQL en su propia copia.
#
#   scripts/db.sh probar            todas las supabase/tests/*_test.sql y las de concurrencia
#   scripts/db.sh preparar <base>   crea <base> con el esquema completo (para PostgREST o e2e)
#
# Usa DATABASE_URL si existe (CI). Si no, arranca un Postgres temporal y lo borra al salir.
# Las pruebas se descubren solas: un archivo nuevo entra sin tocar package.json ni el CI.
# Nunca lo apuntes a producción: crea y borra bases. Por eso solo acepta localhost.
set -uo pipefail
cd "$(dirname "$0")/.."
orden=${1:-probar}

if [ -n "${DATABASE_URL:-}" ]; then
  case "$DATABASE_URL" in
    *@localhost:*|*@127.0.0.1:*) ;;
    *) echo "DATABASE_URL no es local. Este guion crea y borra bases: solo se usa en localhost."; exit 2 ;;
  esac
  raiz=${DATABASE_URL%/*}
else
  bin=$(ls -d /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql@*/bin /usr/local/opt/postgresql@*/bin 2>/dev/null | sort -V | tail -1)
  [ -z "$bin" ] && command -v initdb >/dev/null && bin=$(dirname "$(command -v initdb)")
  if [ -z "$bin" ]; then
    echo "Sin Postgres local ni DATABASE_URL: las pruebas SQL no se pueden ejecutar aquí."
    exit 77
  fi
  [ "$orden" = preparar ] && { echo "preparar necesita DATABASE_URL"; exit 2; }
  dir=$(mktemp -d /tmp/easycounts-pg.XXXXXX)
  como=""
  if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; como="runuser -u postgres --"; fi
  puerto=$((20000 + RANDOM % 20000))
  trap '$como "$bin/pg_ctl" -D "$dir/d" -m immediate stop >/dev/null 2>&1; rm -rf "$dir"' EXIT
  $como "$bin/initdb" -D "$dir/d" -U postgres -A trust >/dev/null || exit 1
  $como "$bin/pg_ctl" -D "$dir/d" -o "-p $puerto -k $dir -c fsync=off" -l "$dir/log" -w start >/dev/null || exit 1
  raiz="postgresql://postgres@localhost:$puerto"
fi

sql() { psql "$raiz/$1" -q -v ON_ERROR_STOP=1 "${@:2}"; }

preparar() {
  sql postgres -c "drop database if exists $1" -c "create database $1" 2>/dev/null || return 1
  sql "$1" -f supabase/tests/supabase_stub.sql >/dev/null || return 1
  local f salida
  for f in supabase/migrations/*.sql; do
    # -1: una transacción por archivo, como el editor SQL de Supabase.
    salida=$(sql "$1" -1 -f "$f" 2>&1) || { echo "FALLA la migración $f"; echo "$salida" | tail -5; return 1; }
  done
  sql "$1" -f supabase/tests/supabase_grants.sql >/dev/null
}

if [ "$orden" = preparar ]; then preparar "${2:?falta el nombre de la base}"; exit; fi

base="ec_base_$$"
preparar "$base" || exit 1
mal=0 n=0
for t in supabase/tests/*_test.sql supabase/tests/*_test.sh; do
  [ -e "$t" ] || continue
  copia="ec_t_$$_$n"; n=$((n + 1))
  sql postgres -c "create database $copia template $base" || exit 1
  case "$t" in
    *.sh) salida=$(BD="$raiz/$copia" bash "$t" 2>&1); r=$? ;;
    *) salida=$(sql "$copia" -f "$t" 2>&1); r=$? ;;
  esac
  if [ $r -ne 0 ]; then mal=$((mal + 1)); echo "FALLA $t"; echo "$salida" | grep -E 'ERROR|FALLA|CONTEXT' | head -6; fi
  sql postgres -c "drop database $copia"
done
sql postgres -c "drop database $base"
[ $n -gt 0 ] || { echo "No hay ninguna prueba que ejecutar"; exit 1; }
echo "$((n - mal)) de $n archivos de prueba de base de datos en verde"
[ $mal -eq 0 ]
