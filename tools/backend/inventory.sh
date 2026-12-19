#!/usr/bin/env bash
# Comparação local, sem imprimir resumos ou linhas na saída padrão.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
[[ $# == 1 && ( $1 == operational || $1 == homolog ) ]]
source tools/backend/destination.sh "$1"
out=$(mktemp "private/backups/inventory-$project.XXXXXXXX")
sed '/^\\i /{r tools/backend/recovery-check.sql
d;}' tools/backend/continuity.sql |
  docker exec -i "$db" psql -XqAt -v ON_ERROR_STOP=1 -U postgres >"$out"
echo "$out"
