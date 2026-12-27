---
paths:
  - "src/service/**"
---

# Couche service

- Le service porte les règles métier de `INTENT.md`, par exemple : pas de clôture d'entretien sans date de prochain contact, ou la rotation du mot de passe tous les 3 mois.
- C'est du code pur : pas d'import de React, de Next.js, ni de `@/presentation`. Il commence par `import "server-only"`.
- Il ne connaît pas la base : il reçoit ses dépôts par injection (`createXService(repository)`) et ne dépend que de leurs interfaces, prises dans `src/domain/` avec le modèle. Seul `src/service/index.ts`, qui branche les dépôts, importe `@/data` (D-31).
- Les tests s'écrivent avant le code. On écrit d'abord `x-service.test.ts`, on le lance et on le voit échouer pour la bonne raison, puis on écrit le code qui le fait passer. Chaque règle métier a au moins un test, cas d'erreur compris.
- Les tests utilisent un faux dépôt en mémoire, jamais une vraie base.
- Ne fais jamais confiance aux données envoyées par la présentation (formulaires, Server Actions, paramètres d'URL) : ce sont des entrées HTTP qu'un client peut forger, et les types TypeScript ne protègent rien à l'exécution. Avant toute règle métier, le service vérifie à l'exécution le type, la présence et le format de chaque valeur, ignore les champs inattendus, et renvoie une erreur explicite sinon (D-22).

## Comment vérifier

- Chaque fichier `src/service/*.ts` (hors tests et `index.ts`, qui ne fait que brancher les dépôts) a son `*.test.ts` à côté.
- `pnpm test` passe.
- Casse exprès la règle métier modifiée : au moins un test devient rouge. Rétablis-la ensuite.
- Chaque opération du service a au moins un test avec une entrée invalide (type inattendu, valeur absente ou vide) qui montre le refus, sans appel au dépôt.
- Dans la PR, le test de chaque règle est présent dans le même commit que le code, ou dans un commit antérieur. Sur demande, montre la sortie de `pnpm test` en échec avant l'implémentation.
- `pnpm lint` passe (et la CI le vérifie sur chaque PR) : ESLint refuse dans `src/service/` tout import de la présentation, de React, de Next.js ou d'un client de base, et toute lecture de `process.env`.
