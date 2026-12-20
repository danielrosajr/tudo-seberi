# Determinar o contêiner apenas pela combinação local conhecida.
export DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT SUPABASE_ACCESS_TOKEN SUPABASE_DB_URL SUPABASE_PROJECT_ID
[[ ${NODE_ENV:-} != production && ${SEBERI_ENV:-local} == local ]]
case "$1" in
 operational)
  [[ -z ${SEBERI_TEST:-} && -z ${TEST_PROJECT:-} ]]
  project=tudo-seberi; api=54321; config="$PWD/supabase/config.toml";;
 homolog)
  export SEBERI_TEST="$PWD/private/homolog" TEST_PROJECT=seberi-homolog
  project=$TEST_PROJECT; api=56321; config="$SEBERI_TEST/supabase/config.toml";;
 editorial)
  [[ ${2:-} == snapshot ]] || exit 2
  export SEBERI_TEST="$PWD/private/editorial" TEST_PROJECT=seberi-editorial
  project=$TEST_PROJECT; api=57321; config="$SEBERI_TEST/supabase/config.toml";;
 test)
  [[ ${TEST_PROJECT:-} =~ ^seberi-test-[a-z0-9]+$ && ${SEBERI_TEST:-} =~ ^/tmp/tmp\.[a-zA-Z0-9]+$ ]]
  project=$TEST_PROJECT; api=55321; config="$SEBERI_TEST/supabase/config.toml";;
 *) exit 2;;
esac
db="supabase_db_$project"
grep -Fxq "project_id = \"$project\"" "$config"
[[ $(docker port "$db" 5432/tcp) == "127.0.0.1:$((api+1))" ]]
[[ $(docker port "supabase_kong_$project" 8000/tcp) == "127.0.0.1:$api" ]]
