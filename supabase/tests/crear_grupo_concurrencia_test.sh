#!/usr/bin/env bash
# Crear un grupo con dos conexiones a la vez: el doble toque deja un solo grupo y las dos reciben el mismo.
# Lo lanza scripts/db.sh con BD=postgresql://…/<copia limpia>. Datos inventados.
set -uo pipefail
: "${BD:?falta BD}"
mal=0
es() { if [ "$2" = "$3" ]; then echo "ok $1"; else echo "FALLA $1: esperaba «$3» y hay «$2»"; mal=1; fi; }
q() { psql "$BD" -qAt -v ON_ERROR_STOP=1 -c "$1"; }
A=00000000-0000-0000-00ae-0000000000a1
q "insert into auth.users (id, email, raw_user_meta_data) values ('$A','ana-d@example.com','{\"display_name\":\"Ana\"}')"
r1=$(mktemp); r2=$(mktemp); trap 'rm -f "$r1" "$r2"' EXIT
toque() { q "set role authenticated; set request.jwt.claim.sub='$A'; begin; select public.crear_grupo('Piso','piso','EUR',null,'11111111-1111-4111-8111-111111111113'); select pg_sleep(0.4); commit"; }
toque >"$r1" 2>&1 & toque >"$r2" 2>&1 & wait
es "doble toque: las dos reciben el mismo grupo, sin error" "$(cat "$r1" "$r2" | grep -v '^$' | sort -u | wc -l | tr -d ' ')" 1
es "doble toque: un grupo y un miembro" "$(q "select (select count(*) from public.groups)||' '||(select count(*) from public.group_members)")" "1 1"
exit $mal
