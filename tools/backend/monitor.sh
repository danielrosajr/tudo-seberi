#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
alert(){
 echo 'TS-MON-001 · Confira serviços locais, espaço em disco e erros recentes.' >&2
 if [[ ${SEBERI_NOTIFY:-0} == 1 ]];then notify-send 'Tudo Seberi' 'Verifique disponibilidade, disco e falhas recentes.' || true;fi
}
trap 'alert' ERR
source tools/backend/destination.sh "${1:?informe operational ou homolog}"
docker exec "$db" psql -XqAt -U postgres -v ON_ERROR_STOP=1 -c 'select review.purge_diagnostics()' >/dev/null
case "$project" in
 tudo-seberi) port=5174;;
 seberi-homolog) port=5374;;
 *) port=5274;;
esac
# Somente contagens e disponibilidade. Nunca imprimir corpo de respostas com erro.
curl -fsS --max-time 5 "http://127.0.0.1:$port/health" |
 node -e 'const h=JSON.parse(require("fs").readFileSync(0));if(!["Banco","Storage","Autenticação"].every(k=>h[k]===true))process.exit(1)'
curl -fsS --max-time 5 "http://127.0.0.1:$((port+1))/" -o /dev/null
curl -fsS --max-time 15 "http://127.0.0.1:$((port+1))/catalog.json" |
 node -e 'if(!Array.isArray(JSON.parse(require("fs").readFileSync(0))))process.exit(1)'
counts=$(docker exec "$db" psql -XqAt -U postgres -v ON_ERROR_STOP=1 -c "select count(*),count(*) filter(where operation='login' or code like 'TS-AUTH-%') from review.diagnostics where happened>now()-interval '15 minutes'")
IFS='|' read -r errors auth <<<"$counts"
failures=$(docker logs --since 15m "supabase_auth_$project" 2>&1 | python3 -I tools/backend/count-auth.py)
disk=$(docker exec "$db" df -P /var/lib/postgresql/data | awk 'NR==2{gsub(/%/,"",$5);print $5}')
objects=$(docker exec "$db" psql -XqAt -U postgres -c "select coalesce(sum((metadata->>'size')::bigint),0) from storage.objects where bucket_id='commercial-local'")
echo "Serviços disponíveis · disco $disk% · mídia $objects bytes · erros em 15 min $errors · autenticação no painel $auth · falhas Auth detectadas $failures"
[[ $disk =~ ^[0-9]+$ && $disk -lt 85 && $errors -lt 20 && $auth -lt 5 && $failures -lt 5 ]]
