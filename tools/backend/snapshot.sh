#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
[[ $# == 1 && -n ${SEBERI_BACKUP_KEY:-} ]]
source tools/backend/destination.sh "$1" snapshot
root="$PWD/private/backups/sealed/$project"
if [[ $1 == test ]];then root="$SEBERI_TEST/sealed";fi
distributions="${SEBERI_TEST:-$PWD/private/operational}/distributions"
mkdir -p "$root"
[[ $(realpath "$root") == "$root" && $(realpath "$SEBERI_BACKUP_KEY") != "$root/"* ]]
exec 9>"$root/lock"
flock -n 9
tmp=$(mktemp -d "$root/.work-XXXXXXXX")
result=falha
trap 'printf "%s %s\n" "$(date -u +%FT%TZ)" "$result" >>"$root/resultados.log"; rm -rf -- "$tmp"' EXIT
mkdir "$tmp/content"
out="$tmp/content"
query(){ docker exec "$db" psql -XqAt -v ON_ERROR_STOP=1 -U postgres -c "$1"; }
# Recusar uma captura se dados, ponteiro ou revisão mudarem durante o processo.
control(){
 docker exec -i "$db" psql -XqAt -v ON_ERROR_STOP=1 -U postgres < tools/backend/recovery-check.sql
 query "select version from supabase_migrations.schema_migrations order by version"
 query "select count(*),md5(string_agg(name||metadata::text,'' order by name)) from storage.objects"
 if [[ -e "$distributions/current" ]];then sha256sum "$distributions/current";fi
}
control >"$out/inventory"
query "select version from supabase_migrations.schema_migrations order by version" >"$out/versions"
mkdir "$out/migrations"
[[ -s "$out/versions" ]]
while read -r version; do
 [[ $version =~ ^[0-9]{14}$ ]]
 shopt -s nullglob
 sql=(supabase/migrations/"$version"_*.sql tools/backend/editorial/"$version"_*.sql)
 [[ ${#sql[@]} == 1 ]]
 cp "${sql[0]}" "$out/migrations/"
done <"$out/versions"
if grep -qx 20261219000200 "$out/versions"; then
 query "$(cat tools/backend/editorial-approvals.sql)" >"$out/approvals.json"
else
 echo '[]' >"$out/approvals.json"
fi
docker exec "$db" pg_dump -U supabase_admin -Fc -n auth -n review -n directory -n public -n supabase_migrations postgres >"$out/data.dump"
docker exec -i "$db" pg_restore -l <"$out/data.dump" >/dev/null
node tools/backend/storage-backup.mjs backup "$out"
cp "$config" "$out/config.toml"
node tools/backend/editorial/archive.mjs copy "$distributions" "$out/approvals.json" "$out/distributions"
control >"$tmp/after"
cmp "$out/inventory" "$tmp/after"
echo "$project" >"$out/project"
docker exec "$db" psql -XAt -U postgres -c 'select public.app_contract()' >"$out/contract"
(cd "$out"; find . -type f ! -path ./hashes -print0 | sort -z | xargs -0 sha256sum > hashes)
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
