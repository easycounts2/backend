#!/usr/bin/env bash
# Dos trabajadores a la vez se reparten la bandeja: cada encargo lo coge uno solo. Lo lanza scripts/db.sh con $BD.
set -uo pipefail
s() { psql "$BD" -qAt -v ON_ERROR_STOP=1 "$@"; }
s -c "select private.encolar('borrar_archivo', 'c' || i, '{\"bucket\":\"receipts\",\"path\":\"x\"}') from generate_series(1, 60) i" >/dev/null
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
for i in 1 2 3 4; do
  s -c 'begin' -c 'select id from public.bandeja_tomar(20)' -c 'select pg_sleep(0.5)' -c 'commit' | grep -E '^[0-9a-f-]{36}$' >"$d/$i" &
done
wait
cogidos=$(cat "$d"/* | wc -l) distintos=$(cat "$d"/* | sort -u | wc -l)
[ "$cogidos" = 60 ] && [ "$distintos" = 60 ] || { echo "FALLA cogidos $cogidos, distintos $distintos: esperaba 60 y 60"; exit 1; }
