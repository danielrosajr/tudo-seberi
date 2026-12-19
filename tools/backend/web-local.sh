#!/usr/bin/env bash
# Apenas processos HTTP de bases já iniciadas. Sem seed, reset ou migrations.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $# == 1 && ( $1 == operational || $1 == homolog ) ]]
source tools/backend/destination.sh "$1"
export PATH="$PWD/tools/backend/node_modules/.bin:$PATH"
node_bin=$(command -v node)
# A sessão systemd do usuário pode ser anterior à sua entrada no grupo docker.
# sg só ativa o grupo já atribuído à conta. O catálogo não precisa desse acesso.
id -nG "$(id -un)" | tr ' ' '\n' | grep -Fxq docker
launch() {
  local unit="seberi-$1-$2"
  shift 2
  if ! systemctl --user is-active --quiet "$unit"; then
    systemd-run --user --quiet --collect --unit="$unit" --working-directory="$PWD" \
      --setenv="PATH=$PATH" --setenv="SEBERI_TEST=${SEBERI_TEST:-}" --setenv="TEST_PROJECT=${TEST_PROJECT:-}" \
      --setenv="DOCKER_HOST=$DOCKER_HOST" "$@"
  fi
}
launch "$1" admin /usr/bin/sg docker -c 'exec node tools/backend/serve.mjs'
launch "$1" catalog "$node_bin" server.mjs --catalog
port=5174
if [[ $1 == homolog ]]; then port=5374; fi
for endpoint in "$port/health" "$((port+1))/catalog.json"; do
  curl -fsS --retry 5 --retry-connrefused --max-time 15 "http://127.0.0.1:$endpoint" -o /dev/null
done
