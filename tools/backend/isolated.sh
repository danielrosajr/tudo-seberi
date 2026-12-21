#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ ${NODE_ENV:-} != production && ${SEBERI_ENV:-local} == local ]] || exit 2
export DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT SUPABASE_DB_URL SUPABASE_ACCESS_TOKEN SUPABASE_PROJECT_ID
cd "$(dirname "$0")/../.."
export PATH="$PWD/tools/backend/node_modules/.bin:$PATH"
SEBERI_TEST=$(mktemp -d /tmp/tmp.XXXXXXXXXX)
export SEBERI_TEST
export TEST_PROJECT="seberi-test-$(basename "$SEBERI_TEST" | tr -cd 'a-z0-9')"
source tools/backend/sandbox-stack.sh
prepare_stack
prepare_network
cleanup() {
 if [[ -n ${panel:-} ]]; then kill "$panel" "$guide" || true; fi
 stop_test_stack
}
trap cleanup EXIT
stack start -x realtime,imgproxy,edge-runtime,logflare,vector,supavisor,studio,postgres-meta >"$SEBERI_TEST/start.log" 2>&1 || { echo "Verifique $SEBERI_TEST/start.log"; exit 1; }
: > "$SEBERI_TEST/start.log"
source tools/backend/destination.sh test
node server.mjs --catalog &
guide=$!
cd tools/backend
node serve.mjs &
panel=$!
# A consulta de status do Supabase pode atrasar a abertura do painel.
for port in 5274 5275; do
  deadline=$((SECONDS + 60))
  until curl --noproxy '*' -fs --max-time 2 -o /dev/null "http://127.0.0.1:$port/"; do
    kill -0 "$panel" "$guide"
    if (( SECONDS >= deadline )); then
      echo "Serviço de teste indisponível na porta $port" >&2
      exit 1
    fi
    sleep 0.5
  done
done
kill -0 "$panel" "$guide"
node test-gateway.mjs
query_test(){ docker exec "$db" psql -XqAt -U postgres -v ON_ERROR_STOP=1 -c "$1"; }
query_test "insert into review.diagnostics(happened,code,operation,uncertain)
 select now()-interval '1 day','TS-SYS-001','sistema',false from generate_series(1,105)"
bash monitor.sh test
[[ $(query_test 'select count(*) from review.diagnostics') == 100 ]]
query_test "update review.diagnostics set happened=now()-interval '8 days'"
bash monitor.sh test
[[ $(query_test 'select count(*) from review.diagnostics') == 0 ]]
echo 'OK retenção por volume e prazo no projeto descartável'
if [[ ${TEST_RECOVERY:-0} == 1 ]];then
 # Canal anônimo pequeno, sem gravar senha ou fator no disco ou na saída da suíte.
 exec {login}< <(node test-local.mjs 3>&1 >&2)
 worker=$!
 wait "$worker"
 kill "$panel" "$guide"
 wait "$panel" "$guide" || true
 unset panel
 bash test-recovery.sh 3<&"$login"
else
 node test-local.mjs
fi
