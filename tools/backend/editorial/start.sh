#!/usr/bin/env bash
# Somente o laboratório sintético dedicado. Não implementa reset.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../../.."
[[ $# == 0 && ${NODE_ENV:-} != production && ${SEBERI_ENV:-local} == local ]]
export PATH="$PWD/tools/backend/node_modules/.bin:$PATH" DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT SUPABASE_ACCESS_TOKEN SUPABASE_DB_URL SUPABASE_PROJECT_ID
export TEST_PROJECT=seberi-editorial SEBERI_TEST="$PWD/private/editorial"
mkdir -p "$SEBERI_TEST"
[[ $(realpath "$SEBERI_TEST") == "$SEBERI_TEST" ]]
exec 9>"$SEBERI_TEST/lock"
flock -n 9
source tools/backend/sandbox-stack.sh
if [[ ! -f "$SEBERI_TEST/supabase/config.toml" ]];then
  ! docker inspect supabase_db_seberi-editorial >/dev/null 2>&1 || exit 1
  prepare_stack
fi
grep -Fxq 'project_id = "seberi-editorial"' "$SEBERI_TEST/supabase/config.toml"
grep -Fxq 'port = 57321' "$SEBERI_TEST/supabase/config.toml"
grep -Fxq 'port = 57322' "$SEBERI_TEST/supabase/config.toml"
prepare_network
if ! docker port supabase_db_seberi-editorial 5432/tcp >/dev/null 2>&1; then
  stack start -x realtime,imgproxy,edge-runtime,logflare,vector,supavisor,studio,postgres-meta >"$SEBERI_TEST/start.log" 2>&1
  : > "$SEBERI_TEST/start.log"
fi
[[ $(docker port supabase_db_seberi-editorial 5432/tcp) == 127.0.0.1:57322 ]]
[[ $(docker port supabase_kong_seberi-editorial 8000/tcp) == 127.0.0.1:57321 ]]
if ! systemctl --user is-active --quiet seberi-editorial-admin; then
  systemd-run --user --quiet --collect --unit=seberi-editorial-admin --working-directory="$PWD" \
    --setenv="PATH=$PATH" --setenv="SEBERI_TEST=$SEBERI_TEST" --setenv="TEST_PROJECT=$TEST_PROJECT" \
    --setenv="DOCKER_HOST=$DOCKER_HOST" /usr/bin/sg docker -c 'exec node tools/backend/serve.mjs'
fi
for attempt in {1..20}; do
  if curl -fsS http://127.0.0.1:5574/ 2>/dev/null | grep -q 'AMBIENTE DE HOMOLOGAÇÃO'; then
    node tools/backend/homolog-seed.mjs
    echo 'Painel de ensaio em http://127.0.0.1:5574/#/admin/publicacao'
    exit
  fi
  sleep 1
done
exit 1
