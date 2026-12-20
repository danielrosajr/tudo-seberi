# Comum aos testes descartáveis e à homologação manual. Executar na raiz.
prepare_stack() {
  local api ui
  case "$TEST_PROJECT" in
    seberi-editorial) api=5732; ui=5574 ;;
    seberi-homolog) api=5632; ui=5374 ;;
    seberi-test-*) api=5532; ui=5274 ;;
    *) return 1 ;;
  esac
  [[ -d "$SEBERI_TEST" && ! -L "$SEBERI_TEST" && "$(realpath "$SEBERI_TEST")" != "$PWD" ]]
  mkdir -p "$SEBERI_TEST/supabase/migrations"
  cp supabase/migrations/*.sql "$SEBERI_TEST/supabase/migrations/"
  if [[ "$TEST_PROJECT" == seberi-editorial || "$TEST_PROJECT" == seberi-test-* ]]; then
    cp tools/backend/editorial/*.sql "$SEBERI_TEST/supabase/migrations/"
  fi
  sed -e "s/tudo-seberi/$TEST_PROJECT/" -e "s/5432/$api/g;s/5174/$ui/g" supabase/config.toml > "$SEBERI_TEST/supabase/config.toml"
  grep -Fxq "project_id = \"$TEST_PROJECT\"" "$SEBERI_TEST/supabase/config.toml"
}
stack() { supabase --workdir "$SEBERI_TEST" "$@"; }
prepare_network() {
  local network="supabase_network_$TEST_PROJECT"
  docker network inspect "$network" >/dev/null 2>&1 ||
    docker network create --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 "$network" >/dev/null
  [[ "$(docker network inspect "$network" --format '{{index .Options "com.docker.network.bridge.host_binding_ipv4"}}')" == 127.0.0.1 ]]
}
# A CLI conserva redes criadas antes de start. Remover só a rede vazia do ensaio atual.
stop_test_stack() {
 [[ $TEST_PROJECT =~ ^seberi-test-[a-z0-9]+$ && $SEBERI_TEST =~ ^/tmp/tmp\.[a-zA-Z0-9]+$ ]] || return 2
 grep -Fxq "project_id = \"$TEST_PROJECT\"" "$SEBERI_TEST/supabase/config.toml" || return 2
 stack stop --no-backup
 local network="supabase_network_$TEST_PROJECT"
 if [[ $(docker network inspect "$network" --format '{{len .Containers}}' 2>/dev/null) == 0 ]];then
  docker network rm "$network" >/dev/null
 fi
}
