#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export PATH="$PWD/tools/backend/node_modules/.bin:$PATH"
SEBERI_TEST=$(mktemp -d)
export SEBERI_TEST
export TEST_PROJECT="seberi-test-$(basename "$SEBERI_TEST" | tr -cd 'a-z0-9')"
source tools/backend/sandbox-stack.sh
prepare_stack
prepare_network
cleanup() {
 if [[ -n ${panel:-} ]]; then kill "$panel" "$guide" || true; fi
 stack stop --no-backup
}
trap cleanup EXIT
stack start -x realtime,imgproxy,edge-runtime,logflare,vector,supavisor,studio,postgres-meta >"$SEBERI_TEST/start.log" 2>&1 || { echo "Verifique $SEBERI_TEST/start.log"; exit 1; }
: > "$SEBERI_TEST/start.log"
node server.mjs --catalog &
guide=$!
cd tools/backend
node serve.mjs &
panel=$!
sleep 2
kill -0 "$panel" "$guide"
node test-local.mjs
