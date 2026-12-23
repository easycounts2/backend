#!/usr/bin/env bash
# ¿Esta rama cambia o borra un archivo protegido que ya existía en la rama base?
# La lista se lee de la BASE, no de la rama: quitar una línea en la misma rama no sirve.
#   scripts/guardia.sh [base]   (por defecto origin/main)   Sale con 1 si hay cambios.
set -uo pipefail
cd "$(dirname "$0")/.."
base=$(git merge-base "${1:-origin/main}" HEAD) || { echo "No encuentro la rama base"; exit 2; }
lista=$(git show "$base:scripts/protegidos.txt" 2>/dev/null) || { echo "La base aún no tiene lista de protegidos."; exit 0; }
tocados=$(git diff --name-status --no-renames "$base" -- | awk '$1!="A"{print $2}')
mal=0
while IFS= read -r p; do
  case "$p" in ''|\#*) continue ;; esac
  while IFS= read -r f; do
    # shellcheck disable=SC2254
    case "$f" in $p) echo "Protegido y modificado: $f"; mal=1 ;; esac
  done <<<"$tocados"
done <<<"$lista"
[ $mal -eq 0 ] && echo "Ningún archivo protegido modificado."
exit $mal
