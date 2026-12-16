#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ ${NODE_ENV:-} != production && ${SEBERI_ENV:-local} == local ]] || exit 2
export DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT SUPABASE_DB_URL SUPABASE_ACCESS_TOKEN SUPABASE_PROJECT_ID
cd "$(dirname "$0")/../.."
source tools/backend/destination.sh operational
run() { docker exec -i "$db" "$@"; }
case "${1:-backup}" in
 backup)
 mkdir -p private/backups
 chmod 700 private/backups
 dest=$(mktemp -d "private/backups/$(date -u +%Y%m%dT%H%M%SZ)-v0.3.0-dev-XXXXXX")
 run pg_dump -U supabase_admin -Fc -n auth -n directory -n review -n public -n supabase_migrations postgres > "$dest/data.dump"
 node tools/backend/storage-backup.mjs backup "$dest"
 (cd "$dest" && sha256sum data.dump > checksum)
 echo "$dest"
 bash "$0" verify "$dest";;
 verify)
 if [[ -d "${2:?diretório}/media" ]]; then node tools/backend/storage-backup.mjs verify "$2"; fi
 cd "${2:?diretório do backup}"
 sha256sum -c checksum
 run pg_restore -l < data.dump >/dev/null
 # Banco novo sem permissão de conexão para clientes da API.
 target="restore_$(date +%s)_$RANDOM"
 run createdb -U supabase_admin -T template0 "$target"
 trap 'run dropdb -U supabase_admin "$target"' EXIT
 run psql -U supabase_admin -X -v ON_ERROR_STOP=1 -d postgres -c "revoke connect on database $target from public"
 run psql -U supabase_admin -X -v ON_ERROR_STOP=1 -d "$target" -c "drop schema public"
 run pg_restore -U supabase_admin -e -d "$target" < data.dump
 run psql -U supabase_admin -X -v ON_ERROR_STOP=1 -d "$target" -c "select count(*) as administradores from review.roles join auth.users on users.id=user_id where role_name='admin'; select count(*) as candidatos from review.candidates; select count(*) as eventos from review.history; select count(*) as publicados from public.businesses";;
 *) exit 2;;
esac
