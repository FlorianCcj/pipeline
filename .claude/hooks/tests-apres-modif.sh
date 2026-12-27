#!/bin/bash
# PostToolUse sur Edit|Write : lance les tests Vitest liés au fichier que l'agent vient de modifier.
fichier=$(jq -r '.tool_input.file_path // empty')
racine=$(git -C "$(dirname "$fichier")" rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$racine" || exit 0
case "$fichier" in
  */src/*.ts|*/src/*.tsx|*/test/*.ts|*/test/*.tsx) ;;
  *) exit 0 ;;
esac
[ -x node_modules/.bin/vitest ] || exit 0
if ! sortie=$(node_modules/.bin/vitest related --run --passWithNoTests "$fichier" 2>&1); then
  echo "Tests en échec après la modification de $fichier (attendu en phase rouge du TDD, à corriger sinon) :" >&2
  echo "$sortie" | tail -n 60 >&2
  exit 2
fi
exit 0
