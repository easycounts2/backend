#!/usr/bin/env bash
# Repetir un gasto con dos conexiones a la vez: el doble toque y dos móviles dejan una sola regla.
# Lo lanza scripts/db.sh con BD=postgresql://…/<copia limpia>. Datos inventados.
set -uo pipefail
: "${BD:?falta BD}"
mal=0
es() { if [ "$2" = "$3" ]; then echo "ok $1"; else echo "FALLA $1: esperaba «$3» y hay «$2»"; mal=1; fi; }
q() { psql "$BD" -qAt -v ON_ERROR_STOP=1 -c "$1"; }
como() { q "set role authenticated; set request.jwt.claims='{\"is_anonymous\": false}'; set request.jwt.claim.sub='$1'; $2"; }

A=00000000-0000-0000-00ad-0000000000a1 B=00000000-0000-0000-00ad-0000000000b1
q "insert into auth.users (id, email, raw_user_meta_data) values
   ('$A','ana-c@example.com','{\"display_name\":\"Ana\"}'),('$B','bruno-c@example.com','{\"display_name\":\"Bruno\"}')"
G=$(como $A "select public.crear_grupo('Prueba','piso')")
q "insert into public.group_members (group_id,user_id,display_name,role) values ('$G','$B','Bruno','admin')"
MA=$(q "select id from public.group_members where group_id='$G' and user_id='$A'")
MB=$(q "select id from public.group_members where group_id='$G' and user_id='$B'")
parte() { echo "jsonb_build_object('member_id','$1','amount_cents',$2)"; }
r1=$(mktemp); r2=$(mktemp); trap 'rm -f "$r1" "$r2"' EXIT

ALTA="select public.guardar_gasto_recurrente('$G','Luz',5351,jsonb_build_array($(parte $MA 5351)),jsonb_build_array($(parte $MA 2676),$(parte $MB 2675)),'equal',current_date,'11111111-1111-4111-8111-111111111112','monthly')"
como $A "begin; $ALTA; select pg_sleep(0.4); commit" >"$r1" 2>&1 & como $A "begin; $ALTA; select pg_sleep(0.4); commit" >"$r2" 2>&1 & wait
es "doble toque al apuntar: las dos reciben el mismo gasto, sin error" "$(cat "$r1" "$r2" | grep -v '^$' | sort -u | wc -l | tr -d ' ')" 1
es "doble toque al apuntar: un gasto y una regla" "$(q "select (select count(*) from public.expenses)||' '||(select count(*) from public.recurring_expenses)")" "1 1"

E=$(como $A "select public.guardar_gasto('$G','Agua',1000,jsonb_build_array($(parte $MA 1000)),jsonb_build_array($(parte $MB 1000)),'exact')")
MARCAR="select public.hacer_recurrente('$E','monthly',gen_random_uuid())"
como $A "begin; $MARCAR; select pg_sleep(0.4); commit" >"$r1" 2>&1 & como $B "begin; $MARCAR; select pg_sleep(0.4); commit" >"$r2" 2>&1 & wait
es "marcado desde dos móviles a la vez: la misma regla" "$(cat "$r1" "$r2" | grep -v '^$' | sort -u | wc -l | tr -d ' ')" 1
es "marcado desde dos móviles a la vez: una regla" "$(q "select count(*) from public.recurring_expenses where source_expense='$E'")" 1

# Uno la pausa mientras otro vuelve a tocar «repetir»: se espera, no se bloquean entre sí.
R=$(q "select recurring_id from public.expenses where id='$E'")
q "begin; select 1 from public.recurring_expenses where id='$R' for update; select pg_sleep(0.5);
   insert into public.expense_messages (expense_id, group_id, kind, body) values ('$E','$G','system','Prueba'); commit" >"$r1" 2>&1 &
sleep 0.2; como $A "$MARCAR" >"$r2" 2>&1; wait
es "pausar y marcar a la vez: sin interbloqueo" "$(cat "$r1" "$r2" | grep -ciE 'deadlock|error')" 0

# Llega la fecha y lo apuntan a la vez la tarea de la noche y dos móviles: una vez.
q "update public.expenses set spent_at=spent_at-31; update public.recurring_expenses set anchor_on=anchor_on-31, next_on=private.recurring_date(anchor_on-31,'monthly',1)"
for u in $A $B $A; do como $u "begin; select public.generar_recurrentes('$G'); select pg_sleep(0.3); commit" >/dev/null 2>&1 & done; wait
es "la fecha llega para todos a la vez: uno por regla" "$(q "select count(*) from public.expenses where spent_at > current_date - 31 and recurring_id is not null")" 2
exit $mal
