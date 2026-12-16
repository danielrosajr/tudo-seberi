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
sleep 2
kill -0 "$panel" "$guide"
node test-local.mjs
if [[ ${TEST_RECOVERY:-0} == 1 ]];then
 kill "$panel" "$guide"
 wait "$panel" "$guide" || true
 unset panel
 bash test-recovery.sh
fi
