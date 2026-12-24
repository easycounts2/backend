#!/usr/bin/env bash
# Copia de seguridad cifrada, restauración y ensayo.
#
#   COPIA_CLAVE=… scripts/copia.sh crear <url> <archivo.dump.enc>       copia cifrada (AES-256) de una base
#   COPIA_CLAVE=… scripts/copia.sh restaurar <archivo.dump.enc> <url>   solo en una base local
#   scripts/copia.sh ensayar                                           todo el recorrido en local, con datos inventados
#
# El repositorio es público: la copia nunca se guarda aquí ni como artefacto de GitHub. Pasos y plazos: docs/OPERACION.md.
# No incluye los archivos (recibos y fotos), que viven en Storage.
set -euo pipefail
cd "$(dirname "$0")/.."
B=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1); PATH=${B:+$B:}$PATH
cifrar() { openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:COPIA_CLAVE "$@"; }

crear() {
  [ ${#COPIA_CLAVE} -ge 20 ] || { echo "COPIA_CLAVE: 20 caracteres o más, y guardada fuera de aquí"; exit 2; }
  local carpeta; carpeta=$(cd "$(dirname "$2")" && pwd -P) || { echo "No existe la carpeta de $2"; exit 2; }
  case "$carpeta/" in "$(pwd -P)"/*) echo "Dentro del repositorio (público), no"; exit 2 ;; esac
  # auth: sin las cuentas, los grupos no tienen dueño.
  pg_dump "$1" -Fc --no-owner --schema=public --schema=private --schema=auth | cifrar -out "$2"
  chmod 600 "$2"; echo "Copia creada: $(du -h "$2" | cut -f1)"
}
restaurar() {
  # Solo local: reemplaza esquemas enteros, y en Supabase «auth» lo gestiona Supabase. Ese ensayo está pendiente.
  case "$2" in *@localhost:*|*@127.0.0.1:*) ;; *) echo "Solo restaura en localhost. Para Supabase: docs/OPERACION.md"; exit 2 ;; esac
  # A un archivo temporal, porque pg_restore necesita saltar adelante y atrás.
  local t; t=$(mktemp)
  cifrar -d -in "$1" -out "$t"
  psql "$2" -qc 'drop schema if exists public cascade' -c 'drop schema if exists private cascade' -c 'drop schema if exists auth cascade' 2>/dev/null
  pg_restore -d "$2" --no-owner --exit-on-error "$t"; rm -f "$t"
}
# Lo que tiene que ser idéntico antes y después: filas, dinero, registros y reglas de acceso.
huella() {
  psql "$1" -At -v ON_ERROR_STOP=1 <<'S'
create temp table h (t text, v text);
do $$ declare t record; v text; begin
  for t in select c.oid::regclass r from pg_class c where c.relkind = 'r' and c.relpersistence = 'p'
           and c.relnamespace in ('public'::regnamespace, 'private'::regnamespace, 'auth'::regnamespace) loop
    execute format('select count(*) || '' '' || coalesce(md5(string_agg(x::text, ''|'' order by x::text)), '''') from %s x', t.r) into v;
    insert into h values (t.r::text, v);
  end loop; end $$;
insert into h select 'integridad', private.integridad()::text;
insert into h select 'reglas de acceso', count(*)::text from pg_policies where schemaname = 'public';
insert into h select 'disparadores', count(*)::text from pg_trigger where not tgisinternal;
insert into h select 'permisos', md5(string_agg(table_name || grantee || privilege_type, '|' order by table_name, grantee, privilege_type))
  from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated');
select t || ': ' || v from h order by t;
S
}
ensayar() {
  local d; d=$(mktemp -d /tmp/ensayo.XXXXXX); local como=(); [ "$(id -u)" = 0 ] && { chown postgres "$d"; como=(runuser -u postgres --); }
  local p=$((20000 + RANDOM % 20000))
  trap '"${como[@]}" pg_ctl -D "'"$d"'/d" -m immediate stop >/dev/null 2>&1; rm -rf "'"$d"'" "'"$d"'.enc"' EXIT
  "${como[@]}" "$(command -v initdb)" -D "$d/d" -U postgres -A trust >/dev/null
  "${como[@]}" "$(command -v pg_ctl)" -D "$d/d" -o "-p $p -k $d -c fsync=off" -l "$d/log" -w start >/dev/null
  local u="postgresql://postgres@localhost:$p"
  DATABASE_URL="$u/postgres" bash scripts/db.sh preparar origen
  psql "$u/origen" -q -v ON_ERROR_STOP=1 >/dev/null <<'S'
insert into auth.users (id, email, raw_user_meta_data) select ('00000000-0000-0000-0ea5-' || lpad(i::text, 12, '0'))::uuid,
  'p' || i || '@example.com', jsonb_build_object('display_name', 'Persona ' || i) from generate_series(1, 40) i;
do $$ declare g uuid; a uuid; b uuid; e uuid; x uuid; y uuid; begin
  for i in 1..20 loop
    x := ('00000000-0000-0000-0ea5-' || lpad(i::text, 12, '0'))::uuid; y := ('00000000-0000-0000-0ea5-' || lpad((i + 20)::text, 12, '0'))::uuid;
    perform set_config('request.jwt.claim.sub', x::text, true);
    g := public.crear_grupo('Grupo ' || i);
    insert into public.group_members (group_id, user_id, display_name) values (g, y, 'Persona ' || (i + 20)) returning id into b;
    select id into a from public.group_members where group_id = g and user_id = x;
    for j in 1..50 loop
      perform set_config('request.jwt.claim.sub', x::text, true);
      e := public.guardar_gasto(g, 'Gasto ' || j, 8421, jsonb_build_array(jsonb_build_object('member_id', a, 'amount_cents', 8421)),
        jsonb_build_array(jsonb_build_object('member_id', a, 'amount_cents', 4211), jsonb_build_object('member_id', b, 'amount_cents', 4210)));
      perform set_config('request.jwt.claim.sub', y::text, true);
      if j % 3 > 0 then perform public.decidir_gasto(e, true); end if;
    end loop;
    perform public.registrar_liquidacion(g, b, a, 2675, 'bizum', current_date, null, gen_random_uuid());
  end loop; end $$;
S
  export COPIA_CLAVE="ensayo-local-$RANDOM-$RANDOM-$RANDOM"
  local t0=$SECONDS; huella "$u/origen" >"$d/antes"
  crear "$u/origen" "$d.enc"
  ! grep -aq 'Persona 1' "$d.enc" || { echo "FALLA la copia no va cifrada"; exit 1; }
  # El desastre: se pierde la base entera.
  psql "$u/postgres" -qc 'drop database origen' -c 'create database vuelta'
  restaurar "$d.enc" "$u/vuelta"
  huella "$u/vuelta" >"$d/despues"
  diff "$d/antes" "$d/despues" || { echo "FALLA lo restaurado no es igual"; exit 1; }
  grep -E '^(integridad|expenses|settlements|ledger_chain|auth.users|reglas|disparadores)' "$d/despues"
  # Y sigue funcionando: se puede apuntar otro gasto con sus reglas.
  psql "$u/vuelta" -Atq -v ON_ERROR_STOP=1 -c "select set_config('request.jwt.claim.sub', '00000000-0000-0000-0ea5-000000000001', false); select 'crear un grupo tras restaurar: ' || (public.crear_grupo('Después') is not null)" | tail -1
  # Con otra clave no se abre.
  ! COPIA_CLAVE=otra-clave-que-no-es-la-buena cifrar -d -in "$d.enc" -out /dev/null 2>/dev/null || { echo "FALLA se abre con otra clave"; exit 1; }
  echo "ENSAYO OK: copia, pérdida total y restauración idéntica en $((SECONDS - t0)) s"
}
case "${1:-}" in
  crear) crear "$2" "$3" ;; restaurar) restaurar "$2" "$3" ;; ensayar) ensayar ;;
  *) sed -n 2,10p "$0"; exit 2 ;;
esac
