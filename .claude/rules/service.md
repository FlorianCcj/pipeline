---
paths:
  - "src/service/**"
---

# Couche service

- Le service porte les règles métier de `INTENT.md`, par exemple : pas de clôture d'entretien sans date de prochain contact, ou la rotation du mot de passe tous les 3 mois.
- C'est du code pur : pas d'import de React, de Next.js, ni de `@/presentation`. Il commence par `import "server-only"`.
- Il ne connaît pas la base : il reçoit ses dépôts par injection (`createXService(repository)`) et ne dépend que de leurs interfaces (types de `@/data`).
- Les tests s'écrivent avant le code. On écrit d'abord `x-service.test.ts`, on le lance et on le voit échouer pour la bonne raison, puis on écrit le code qui le fait passer. Chaque règle métier a au moins un test, cas d'erreur compris.
- Les tests utilisent un faux dépôt en mémoire, jamais une vraie base.

## Comment vérifier

- Chaque fichier `src/service/*.ts` (hors tests et `index.ts`, qui ne fait que brancher les dépôts) a son `*.test.ts` à côté.
- `pnpm test` passe.
- Dans la PR, le test de chaque règle est présent dans le même commit que le code, ou dans un commit antérieur. Sur demande, montre la sortie de `pnpm test` en échec avant l'implémentation.
- `pnpm lint` passe : `layerRule` refuse tout import de la présentation depuis le service.
- Aucun import interdit ; cette commande ne doit rien afficher :
  `grep -rnE "from \"(react|next|@/presentation)" src/service`
