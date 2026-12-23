#!/usr/bin/env bash
# Busca claves con forma de secreto en lo versionado y en lo que se va a versionar.
# No imprime el valor: solo archivo y línea. El repositorio es público.
set -uo pipefail
cd "$(dirname "$0")/.."
patron='sb_secret_[A-Za-z0-9_-]{10}|sbp_[a-f0-9]{20}|[sr]k_(live|test)_[A-Za-z0-9]{10}|whsec_[A-Za-z0-9]{10}|gh[pousr]_[A-Za-z0-9]{20}|github_pat_[A-Za-z0-9_]{20}|AKIA[A-Z0-9]{16}|sk-ant-[A-Za-z0-9_-]{10}|AIza[A-Za-z0-9_-]{30}|-----BEGIN [A-Z ]*PRIVATE KEY-----|eyJhbGciOi[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}\.'
mal=0
hallado=$(git grep --untracked -nIE -e "$patron" -- . ':!package-lock.json' ':!scripts/secretos.sh'); r=$?
[ $r -gt 1 ] && { echo "git grep ha fallado: no se ha comprobado nada"; exit 1; }
hallado=$(cut -d: -f1,2 <<<"$hallado")
[ -n "$hallado" ] && { echo "Parece un secreto en:"; echo "$hallado"; mal=1; }
sueltos=$(git ls-files | grep -E '(^|/)(\.env(\..+)?|google-services\.json|GoogleService-Info\.plist|credentials\.json)$|\.(p8|p12|jks|keystore|mobileprovision)$' | grep -vE '\.env\.example$')
[ -n "$sueltos" ] && { echo "No se versiona:"; echo "$sueltos"; mal=1; }
exit $mal
