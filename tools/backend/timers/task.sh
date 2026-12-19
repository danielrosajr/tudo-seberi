#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../../.."
[[ $# == 2 && ( $2 == operational || $2 == homolog ) ]]
unset SEBERI_RETENTION_DAYS SEBERI_NOTIFY
export SEBERI_BACKUP_KEY="$PWD/private/keys/backup-v71.bin"
status=0
case "$1" in
  backup) bash tools/backend/snapshot.sh "$2" || status=1 ;;
  monitor)
    bash tools/backend/monitor.sh "$2" || status=1
    node tools/backend/backup-health.mjs "$2" || status=1 ;;
  *) exit 2 ;;
esac
if ((status)); then
  echo 'TS-MON-001 · Verifique a rotina local e a última cópia protegida.' >&2
  notify-send 'Tudo Seberi' 'Verifique os serviços locais e a última cópia protegida.' || true
fi
exit "$status"
