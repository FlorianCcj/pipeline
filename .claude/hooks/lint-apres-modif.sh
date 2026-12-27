#!/bin/bash
# PostToolUse sur Edit|Write : lance ESLint sur le fichier que l'agent vient de modifier.
fichier=$(jq -r '.tool_input.file_path // empty')
case "$fichier" in
  *.ts|*.tsx|*.mts|*.js|*.jsx|*.mjs) ;;
  *) exit 0 ;;
esac
# Racine du dépôt qui contient le fichier : le dossier principal ou un worktree.
racine=$(git -C "$(dirname "$fichier")" rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$racine" || exit 0
# Worktree sans dépendances installées : rien à lancer.
[ -x node_modules/.bin/eslint ] || exit 0
if ! sortie=$(node_modules/.bin/eslint "$fichier" 2>&1); then
  echo "Lint en échec sur $fichier :" >&2
  echo "$sortie" >&2
  exit 2
fi
exit 0
