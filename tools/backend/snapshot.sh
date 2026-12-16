#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
[[ $# == 1 && -n ${SEBERI_BACKUP_KEY:-} ]]
source tools/backend/destination.sh "$1"
root="$PWD/private/backups/sealed/$project"
if [[ $1 == test ]];then root="$SEBERI_TEST/sealed";fi
if [[ $1 == test ]];then migrations="$SEBERI_TEST/supabase/migrations";else migrations="supabase/migrations";fi
mkdir -p "$root"
[[ $(realpath "$root") == "$root" && $(realpath "$SEBERI_BACKUP_KEY") != "$root/"* ]]
exec 9>"$root/lock"
flock -n 9
tmp=$(mktemp -d "$root/.work-XXXXXXXX")
result=falha
trap 'printf "%s %s\n" "$(date -u +%FT%TZ)" "$result" >>"$root/resultados.log"; rm -rf -- "$tmp"' EXIT
mkdir "$tmp/content"
out="$tmp/content"
docker exec "$db" pg_dump -U supabase_admin -Fc -n auth -n review -n directory -n public -n supabase_migrations postgres >"$out/data.dump"
docker exec -i "$db" pg_restore -l <"$out/data.dump" >/dev/null
node tools/backend/storage-backup.mjs backup "$out"
cp "$config" "$out/config.toml"
cp -r "$migrations" "$out/"
echo "$project" >"$out/project"
docker exec "$db" psql -XAt -U postgres -c 'select public.app_contract()' >"$out/contract"
(cd "$out"; sha256sum data.dump config.toml contract project migrations/*.sql media/* > hashes)
tar -C "$out" -cf "$tmp/data.tar" .
node tools/backend/seal.mjs seal "$tmp/data.tar" "$tmp/copy"
node tools/backend/seal.mjs verify "$tmp/copy"
name=$(date -u +%Y%m%dT%H%M%SZ).tsb
mv -n "$tmp/copy" "$root/$name"
[[ ! -e $tmp/copy ]]
result="verificado $name"
echo "$result"
# Retenção opt-in, só arquivos deste formato e projeto. Sempre manter o novo.
if [[ ${SEBERI_RETENTION_DAYS:-} =~ ^[1-9][0-9]{0,3}$ ]];then
 find "$root" -maxdepth 1 -type f -name '????????T??????Z.tsb' ! -name "$name" -mtime "+$SEBERI_RETENTION_DAYS" -delete
fi
