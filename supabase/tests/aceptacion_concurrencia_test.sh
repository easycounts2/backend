#!/usr/bin/env bash
# Aceptación: dos móviles a la vez, de verdad (dos conexiones abiertas al mismo tiempo).
# Las pruebas .sql van en una sola conexión y no pueden ver estos fallos.
#   1. Doble toque al apuntar un gasto: un solo gasto.
#   2. Los dos registran el mismo pago a la vez: un solo pago y nadie queda a deber del revés.
#   3. Enlace de un solo uso abierto por dos personas a la vez: entra una.
#   4. Una preaprobación usada por dos gastos a la vez: solo vale para uno.
# Lo lanza scripts/db.sh con BD=postgresql://…/<copia limpia>. Datos inventados.
set -uo pipefail
: "${BD:?falta BD}"
mal=0
es() { if [ "$2" = "$3" ]; then echo "ok $1"; else echo "FALLA $1: esperaba «$3» y hay «$2»"; mal=1; fi; }
q() { psql "$BD" -qAt -v ON_ERROR_STOP=1 -c "$1"; }
# Ejecuta como una persona. La pausa antes del commit obliga a que las dos transacciones se crucen.
como() { q "set role authenticated; set request.jwt.claims='{\"is_anonymous\": ${3:-false}}'; set request.jwt.claim.sub='$1'; $2"; }
a_la_vez() { como "$1" "begin; $2; select pg_sleep(0.4); commit" "${3:-false}" >/dev/null 2>&1 & }

A=00000000-0000-0000-00ac-0000000000a1 B=00000000-0000-0000-00ac-0000000000b1
F1=00000000-0000-0000-00ac-0000000000f1 F2=00000000-0000-0000-00ac-0000000000f2
q "insert into auth.users (id, email, raw_user_meta_data) values
   ('$A','ana@example.com','{\"display_name\":\"Ana\"}'),('$B','bruno@example.com','{\"display_name\":\"Bruno\"}'),
   ('$F1',null,'{}'),('$F2',null,'{}')"
G=$(como $A "select public.crear_grupo('Prueba','piso')")
q "insert into public.group_members (group_id,user_id,display_name,role) values ('$G','$B','Bruno','member')"
MA=$(q "select id from public.group_members where group_id='$G' and user_id='$A'")
MB=$(q "select id from public.group_members where group_id='$G' and user_id='$B'")
parte() { echo "jsonb_build_object('member_id','$1','amount_cents',$2)"; }

K=11111111-1111-4111-8111-111111111111
ALTA="select public.guardar_gasto('$G','Compra',5351,jsonb_build_array($(parte $MA 5351)),jsonb_build_array($(parte $MA 2676),$(parte $MB 2675)),p_client_key=>'$K')"
r1=$(mktemp); r2=$(mktemp); trap 'rm -f "$r1" "$r2"' EXIT
como $A "begin; $ALTA; select pg_sleep(0.4); commit" >"$r1" 2>&1 & como $A "begin; $ALTA; select pg_sleep(0.4); commit" >"$r2" 2>&1 & wait
es "doble toque: las dos peticiones reciben el mismo gasto, sin error" "$(cat "$r1" "$r2" | grep -v '^$' | sort -u | wc -l | tr -d ' ')" 1
es "doble toque: un solo gasto" "$(q "select count(*) from public.expenses where group_id='$G'")" 1

como $B "select public.decidir_gasto((select id from public.expenses where group_id='$G'), true)" >/dev/null
PAGO="select public.registrar_liquidacion('$G','$MB','$MA',2675,'bizum',current_date,null,gen_random_uuid())"
a_la_vez $A "$PAGO"; a_la_vez $B "$PAGO"; wait
es "el mismo pago desde dos móviles: un solo pago" "$(q "select count(*)||' de '||sum(amount_cents) from public.settlements where group_id='$G'")" "1 de 2675"
es "todos a cero, al céntimo" "$(como $A "select string_agg(net_cents::text, ',') from public.saldos_grupo('$G')")" "0,0"

T=$(como $A "select token from public.crear_invitacion('$G','member',7,1,false)")
a_la_vez $F1 "select public.unirse_como_invitado('$T',null,'Uno')" true
a_la_vez $F2 "select public.unirse_como_invitado('$T',null,'Dos')" true; wait
es "enlace de un uso: entra una persona" "$(q "select count(*) from public.group_members where group_id='$G' and user_id in ('$F1','$F2')")" 1

C=$(como $A "select public.crear_grupo('Hijos','coparentalidad')")
q "insert into public.group_members (group_id,user_id,display_name,role) values ('$C','$B','Bruno','member')"
MA=$(q "select id from public.group_members where group_id='$C' and user_id='$A'")
MB=$(q "select id from public.group_members where group_id='$C' and user_id='$B'")
PRE=$(como $A "select public.pedir_preaprobacion('$C','Dentista',10000)")
como $B "select public.decidir_preaprobacion('$PRE',true)" >/dev/null
for i in 1 2; do
  a_la_vez $A "select public.guardar_gasto('$C','Dentista $i',10000,jsonb_build_array($(parte $MA 10000)),jsonb_build_array($(parte $MA 5000),$(parte $MB 5000)),p_is_extraordinary=>true,p_preapproval=>'$PRE')"
done; wait
es "preaprobación: vale para un gasto" "$(q "select count(*) from public.expenses where preapproval_id='$PRE'")" 1
es "preaprobación: Bruno debe 50,00 €, no 100,00 €" "$(como $B "select net_cents from public.saldos_grupo('$C') where member_id='$MB'")" -5000

# 5. Uno edita y otro borra a la vez un gasto con preaprobación: se espera, no se bloquean entre sí.
E=$(q "select id from public.expenses where preapproval_id='$PRE' limit 1")
q "begin; select 1 from public.expenses where id='$E' for update; select pg_sleep(0.6);
   select 1 from public.expense_preapprovals where id='$PRE' for update; commit" >"$r1" 2>&1 &
sleep 0.2
como $A "select public.guardar_gasto('$C','Dentista',9000,jsonb_build_array($(parte $MA 9000)),jsonb_build_array($(parte $MA 4500),$(parte $MB 4500)),p_is_extraordinary=>true,p_preapproval=>'$PRE',p_expense=>'$E')" >"$r2" 2>&1
wait
es "editar y borrar a la vez: sin interbloqueo" "$(cat "$r1" "$r2" | grep -c deadlock)" 0
exit $mal
# prueba temporal de la guardia
