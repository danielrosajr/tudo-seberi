#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export PATH="$PWD/tools/backend/node_modules/.bin:$PATH"
SEBERI_TEST=$(mktemp -d)
export SEBERI_TEST
export TEST_PROJECT="seberi-test-$(basename "$SEBERI_TEST" | tr -cd 'a-z0-9')"
mkdir "$SEBERI_TEST/supabase"
cp -r supabase/migrations "$SEBERI_TEST/supabase/"
sed -e "s/tudo-seberi/$TEST_PROJECT/" -e 's/5432/5532/g;s/5174/5274/g' supabase/config.toml > "$SEBERI_TEST/supabase/config.toml"
grep -Fxq "project_id = \"$TEST_PROJECT\"" "$SEBERI_TEST/supabase/config.toml"
stack() { supabase --workdir "$SEBERI_TEST" "$@"; }
docker network create --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 "supabase_network_$TEST_PROJECT"
cleanup() {
 if [[ -n ${panel:-} ]]; then kill "$panel" "$guide" || true; fi
 stack stop --no-backup
}
trap cleanup EXIT
stack start -x realtime,storage-api,imgproxy,edge-runtime,logflare,vector,supavisor,studio,postgres-meta >"$SEBERI_TEST/start.log" 2>&1 || { echo "Verifique $SEBERI_TEST/start.log"; exit 1; }
: > "$SEBERI_TEST/start.log"
node server.mjs --catalog &
guide=$!
cd tools/backend
node serve.mjs &
panel=$!
sleep 2
kill -0 "$panel" "$guide"
node test-local.mjs
