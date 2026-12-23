#!/usr/bin/env bash
# La comprobación única. La misma en local, en el hook de fin de turno y en el CI.
#
#   scripts/check.sh            rápido (~1,5 min): lo que tiene que estar verde siempre
#   scripts/check.sh --lentos   además lo que el CI pasa en cada petición de cambios
#   CHECK_ESTRICTO=1            un paso que no se puede ejecutar cuenta como fallo (CI)
#
# Lentos: exportar la web, consultas contra PostgREST y recorrido con dos personas en el navegador.
# Fuera de aquí, a mano: móvil real, lector de pantalla, 60 fps y compilaciones de EAS.
set -uo pipefail
cd "$(dirname "$0")/.."
lentos=0; [ "${1:-}" = --lentos ] && lentos=1
rojos=(); sinhacer=()
log=$(mktemp); trap 'rm -f "$log"' EXIT

paso() {
  local nombre=$1 t0=$SECONDS r; shift
  "$@" >"$log" 2>&1; r=$?
  if [ $r -eq 0 ]; then printf 'VERDE  %-28s %3ss\n' "$nombre" $((SECONDS - t0))
  elif [ $r -eq 77 ] && [ -z "${CHECK_ESTRICTO:-}" ]; then
    printf 'SIN EJECUTAR  %s: %s\n' "$nombre" "$(tail -1 "$log")"; sinhacer+=("$nombre")
  else printf 'ROJO   %-28s %3ss\n' "$nombre" $((SECONDS - t0)); tail -40 "$log"; rojos+=("$nombre"); fi
}

if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  paso 'dependencias' npm ci --no-audit --no-fund
fi
paso 'secretos' bash scripts/secretos.sh
paso 'hooks y permisos' node scripts/probar-hooks.mjs
paso 'formato' npx prettier --check --log-level warn '**/*.{ts,tsx,js,cjs,mjs,json}'
paso 'tipos' npm run --silent typecheck
paso 'lint' npm run --silent lint
paso 'pruebas de la app' npm test --silent -- --ci
paso 'base de datos' bash scripts/db.sh probar

if [ $lentos -eq 1 ]; then
  export POSTGREST=${POSTGREST:-postgrest}
  paso 'dos personas (e2e)' bash scripts/e2e/run.sh
  paso 'consultas de la app' env REST_URL=http://localhost:3300 \
    JWT_SECRET='una-clave-local-de-pruebas-de-32-caracteres!!' node scripts/consultas-rest.cjs
fi

echo
if [ ${#rojos[@]} -gt 0 ]; then echo "ROJO: ${rojos[*]}"; exit 1; fi
if [ ${#sinhacer[@]} -gt 0 ]; then echo "VERDE PARCIAL. Sin ejecutar: ${sinhacer[*]}. No digas que está todo comprobado."; exit 0; fi
echo "TODO VERDE"
