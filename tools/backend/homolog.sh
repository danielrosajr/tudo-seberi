#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ ${NODE_ENV:-} != production && ${SEBERI_ENV:-local} == local ]] || exit 2
export DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT SUPABASE_DB_URL SUPABASE_ACCESS_TOKEN SUPABASE_PROJECT_ID
cd "$(dirname "$0")/../.."
export PATH="$PWD/tools/backend/node_modules/.bin:$PATH" DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT SUPABASE_PROJECT_ID SUPABASE_DB_URL SUPABASE_ACCESS_TOKEN
export TEST_PROJECT=seberi-homolog SEBERI_TEST="$PWD/private/homolog"
readonly SEBERI_TEST TEST_PROJECT
source tools/backend/sandbox-stack.sh
[[ $# == 1 && "$1" =~ ^(start|status|stop|reset)$ ]] || exit 2
[[ ! -L private && ! -L "$SEBERI_TEST" ]]
if [[ "$1" == reset ]]; then
  [[ ${SEBERI_CONFIRM_RESET:-} == seberi-homolog ]] || { echo 'Confirme o descarte da homologação conforme o roteiro.'; exit 2; }
  grep -Fxq 'project_id = "seberi-homolog"' "$SEBERI_TEST/supabase/config.toml"
fi
mkdir -p "$SEBERI_TEST"
chmod 700 "$SEBERI_TEST"
[[ "$(realpath "$SEBERI_TEST")" == "$PWD/private/homolog" ]]
exec 9>"$SEBERI_TEST/lock"
flock -n 9 || { echo "Já existe uma operação em andamento."; exit 1; }
db=supabase_db_seberi-homolog
active_db() { [[ "$(docker inspect -f '{{.State.Running}}' "$db" 2>/dev/null)" == true ]]; }
check_web() {
  curl -fsS --max-time 3 "http://127.0.0.1:$1/" | grep -q 'AMBIENTE DE HOMOLOGAÇÃO'
}
status() {
  local state=0
  echo "AMBIENTE DE HOMOLOGAÇÃO — DADOS FICTÍCIOS"
  if active_db && curl -fsS --max-time 3 http://127.0.0.1:56321/rest/v1/rpc/app_contract >/dev/null 2>&1; then
    echo "Supabase ativo em http://127.0.0.1:56321"
    state=1
  else echo "Supabase parado ou indisponível"; fi
  for port in 5374 5375; do
    if check_web "$port" 2>/dev/null; then echo "Ativo em http://127.0.0.1:$port"; else echo "Porta $port sem serviço de homologação"; fi
  done
  if [[ -f "$SEBERI_TEST/acesso.txt" && $state == 1 ]]; then echo "Acesso em private/homolog/acesso.txt"; fi
}
if [[ "$1" == status ]]; then status; exit; fi
docker info >/dev/null
if [[ "$1" == stop || "$1" == reset ]]; then
  for unit in seberi-homolog-admin seberi-homolog-catalog; do
    if systemctl --user is-active --quiet "$unit"; then systemctl --user stop "$unit"; fi
  done
  if [[ "$1" == stop ]]; then
    if active_db; then supabase stop --project-id seberi-homolog; fi
    status
    exit
  fi
  # Alvo literal. Nenhuma opção de CLI fornecida pelo chamador é repassada.
  supabase stop --project-id seberi-homolog --no-backup
  [[ ! -f "$SEBERI_TEST/acesso.txt" ]] || unlink "$SEBERI_TEST/acesso.txt"
fi
if [[ -d "$SEBERI_TEST/supabase" ]]; then
  [[ -z "$(find "$SEBERI_TEST/supabase" -type l -print -quit)" ]] || exit 1
fi
prepare_stack
prepare_network
if ! active_db; then
  stack start -x realtime,imgproxy,edge-runtime,logflare,vector,supavisor,studio,postgres-meta >"$SEBERI_TEST/start.log" 2>&1 || { echo 'Confira o log protegido em private/homolog/start.log'; exit 1; }
  : > "$SEBERI_TEST/start.log"
fi
[[ "$(docker port supabase_kong_seberi-homolog 8000/tcp)" == 127.0.0.1:56321 ]]
[[ "$(docker port "$db" 5432/tcp)" == 127.0.0.1:56322 ]]
launch() {
  local unit=$1
  shift
  if ! systemctl --user is-active --quiet "$unit"; then
    systemd-run --user --quiet --collect --unit="$unit" --working-directory="$PWD" \
      --setenv="PATH=$PATH" --setenv="SEBERI_TEST=$SEBERI_TEST" --setenv="TEST_PROJECT=$TEST_PROJECT" \
      --setenv="DOCKER_HOST=$DOCKER_HOST" "$(command -v node)" "$@"
  fi
}
launch seberi-homolog-admin tools/backend/serve.mjs
launch seberi-homolog-catalog server.mjs --catalog
for port in 5374 5375; do
  for attempt in {1..30}; do check_web "$port" 2>/dev/null && break; sleep 1; done
  check_web "$port"
done
node tools/backend/homolog-seed.mjs
status
