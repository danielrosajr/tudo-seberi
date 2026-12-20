#!/usr/bin/env bash
# Conferência offline de cópias conjuntas. Não inicia serviços nem restaura no banco.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
[[ $# == 2 && -n ${SEBERI_BACKUP_KEY:-} && -f $2 && ! -L $2 ]]
case "$1" in
 operational) project=tudo-seberi ;;
 homolog) project=seberi-homolog ;;
 editorial) project=seberi-editorial ;;
 *) exit 2 ;;
esac
[[ -d private && ! -L private ]]
tmp=$(mktemp -d "$PWD/private/.verify-XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
node tools/backend/seal.mjs open "$2" "$tmp/data.tar"
mkdir "$tmp/plain"
tar --no-same-owner --no-same-permissions -xf "$tmp/data.tar" -C "$tmp/plain"
base="$tmp/plain"
[[ $(cat "$base/project") == "$project" && -s "$base/versions" && -s "$base/data.dump" ]]
[[ -z $(find "$base" -type l -print -quit) ]]
(cd "$base"; sha256sum --quiet -c hashes)
diff -q "$base/versions" <(find "$base/migrations" -name '*.sql' -printf '%f\n' |cut -c1-14 |sort)
node tools/backend/storage-backup.mjs verify "$base"
node tools/backend/editorial/archive.mjs verify "$base/distributions" "$base/approvals.json"
echo "Cópia autenticada de $project · $(wc -l <"$base/versions") migrations. Nenhum banco foi alterado."
