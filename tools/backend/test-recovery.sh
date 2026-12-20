#!/usr/bin/env bash
# Chamado pela suíte. Somente dois projetos efêmeros criados no mesmo ensaio.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
source tools/backend/destination.sh test
[[ $(realpath "$SEBERI_TEST") == "$SEBERI_TEST" ]]
source tools/backend/sandbox-stack.sh
old="$SEBERI_TEST"
export SEBERI_BACKUP_KEY="$old/test.key"
openssl rand 32 >"$SEBERI_BACKUP_KEY"
trap 'unlink "$SEBERI_BACKUP_KEY"' EXIT
inventory(){
 docker exec -i "$db" psql -XqAt -U postgres -v ON_ERROR_STOP=1 <tools/backend/recovery-check.sql
}
inventory >"$old/before"
bash tools/backend/snapshot.sh test
file=("$old"/sealed/*.tsb)
[[ ${#file[@]} == 1 ]]
cp "${file[0]}" "$old/broken"
printf X >>"$old/broken"
if node tools/backend/seal.mjs verify "$old/broken" 2>/dev/null;then exit 1;fi
echo 'OK arquivo adulterado recusado'
node tools/backend/seal.mjs open "${file[0]}" "$old/checked.tar"
mkdir "$old/plain"
trap 'unlink "$SEBERI_BACKUP_KEY"; rm -rf -- "$old/plain" "$old/checked.tar"' EXIT
tar -xf "$old/checked.tar" -C "$old/plain"
(cd "$old/plain"; sha256sum --quiet -c hashes)
[[ $(cat "$old/plain/project") == "$TEST_PROJECT" ]]
cmp "$config" "$old/plain/config.toml"
diff -qr "$old/supabase/migrations" "$old/plain/migrations"
for sql in supabase/migrations/*.sql tools/backend/editorial/[0-9]*_*.sql; do
  cmp "$sql" "$old/plain/migrations/$(basename "$sql")"
done
# Libera as portas da origem sintética. Nenhuma instância persistente é alvo.
stop_test_stack
SEBERI_TEST=$(mktemp -d /tmp/tmp.XXXXXXXXXX)
TEST_PROJECT="seberi-test-$(basename "$SEBERI_TEST" | tr -cd 'a-z0-9')"
[[ $SEBERI_TEST != "$old" && $TEST_PROJECT != "$project" ]]
prepare_stack
prepare_network
cleanup_recovery(){
 unlink "$SEBERI_BACKUP_KEY"
 rm -rf -- "$old/plain" "$old/checked.tar"
 stop_test_stack
}
trap cleanup_recovery EXIT
stack start -x realtime,imgproxy,edge-runtime,logflare,vector,supavisor,studio,postgres-meta >"$SEBERI_TEST/start.log" 2>&1
: >"$SEBERI_TEST/start.log"
source tools/backend/destination.sh test
[[ $(realpath "$SEBERI_TEST") == "$SEBERI_TEST" ]]
query(){ docker exec "$db" psql -U postgres -XAt -v ON_ERROR_STOP=1 -c "$1"; }
[[ $(query 'select public.app_contract()') == "$(cat "$old/plain/contract")" ]]
[[ $(query 'select (select count(*) from auth.users)+(select count(*) from review.history)+(select count(*) from review.candidates)') == 0 ]]
# Não restaurar sessões, tokens, desafios nem configurações de provedores.
dump="$old/plain/data.dump"
docker exec -i "$db" pg_restore -l <"$dump" | grep -E ' (TABLE DATA (directory|review) |TABLE DATA auth (users|identities|mfa_factors) |SEQUENCE SET (directory|review) )' >"$old/list"
docker cp "$old/list" "$db:/tmp/restore.list"
query 'delete from review.security_settings' >/dev/null
docker exec -i "$db" pg_restore -U supabase_admin -d postgres -a --disable-triggers --single-transaction -L /tmp/restore.list <"$dump" 2>"$SEBERI_TEST/restore.log" || { grep -o 'ERROR: [^:]*' "$SEBERI_TEST/restore.log" |head -c 120;exit 1; }
inventory >"$old/after"
cmp "$old/before" "$old/after"
node tools/backend/storage-backup.mjs restore-test "$old/plain"
query "$(cat tools/backend/editorial-approvals.sql)" >"$SEBERI_TEST/restored-approvals.json"
cmp "$old/plain/approvals.json" "$SEBERI_TEST/restored-approvals.json"
# Recuperar fora do diretório ativo. Nunca promover um histórico restaurado automaticamente.
node tools/backend/editorial/archive.mjs copy "$old/plain/distributions" "$SEBERI_TEST/restored-approvals.json" "$SEBERI_TEST/quarantine"
if [[ -n ${TEST_BROWSER:-} ]]; then
 [[ $(query "select count(*) from review.editorial_events where action='revogar'") -gt 0 ]]
 [[ $(query "select last_value >= (select max(seq) from review.editorial_events) from review.editorial_events_seq_seq") == t ]]
 [[ $(query "select relrowsecurity and not has_table_privilege('authenticated','review.editorial_events','select,insert,update,delete') from pg_class where oid='review.editorial_events'::regclass") == t ]]
 node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { active, load } from './tools/pilot/releases.mjs';
const root = process.env.SEBERI_TEST+'/quarantine';
const current = await active(root);
assert.equal(Object.keys(current.decisions).length,0);
assert.equal(Object.keys((await load(root,current.parent)).decisions).length,1);
console.log('OK versões anterior e retirada, recibos, revogação, RLS e sequência editorial');
JS
fi
node tools/backend/test-restored.mjs
echo 'OK recuperação independente de Auth, MFA, dados, auditoria, RLS e Storage'
