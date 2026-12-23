#!/usr/bin/env bash
# ¿Esta rama cambia o borra un archivo protegido que ya existía en la rama base?
# La lista se lee de la BASE, no de la rama: quitar una línea en la misma rama no sirve.
#   scripts/guardia.sh [base] [punta]   Sin punta compara la carpeta de trabajo. Sale con 1 si hay cambios.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
base=$(git merge-base "${1:-origin/main}" "${2:-HEAD}") || { echo "No encuentro la rama base"; exit 2; }
lista=$(git show "$base:scripts/protegidos.txt" 2>/dev/null) || { echo "La base aún no tiene lista de protegidos: no se ha comprobado nada."; exit 0; }
mal=0
while IFS=$'\t' read -r -d '' estado && read -r -d '' f; do
  [ "$estado" = A ] && continue
  while IFS= read -r p; do
    case "$p" in ''|\#*) continue ;; esac
    # shellcheck disable=SC2254
    case "$f" in $p) echo "Protegido y modificado: $f"; mal=1; break ;; esac
  done <<<"$lista"
done < <(git diff -z --name-status --no-renames "$base" ${2:+"$2"} --)
[ $mal -eq 0 ] && echo "Ningún archivo protegido modificado."
exit $mal
