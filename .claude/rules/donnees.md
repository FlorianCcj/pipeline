---
paths:
  - "src/data/**"
---

# Couche données

- C'est la seule couche qui parle à la base. Le client de base (SQLite en local et en test, service managé type Turso en production) n'est importé que dans `src/data/`.
- Elle expose des dépôts, sous forme d'interface et d'implémentation. Elle ne contient aucune règle métier : celles-ci vivent dans le service.
- `src/data/index.ts` est le seul fichier qui choisit l'implémentation à partir de la configuration. Passer à une base managée ne modifie que cette couche et sa configuration (critère d'acceptation de `INTENT.md`).
- Chaque fichier commence par `import "server-only"`. Les accès (chemin de la base, URL, jeton) viennent de variables d'environnement documentées dans `.env.example`, jamais du code. Elles se lisent par `@/config` (`readDatabaseConfig`), jamais par `process.env`.
- Elle n'importe ni le service ni la présentation.

## Comment vérifier

- Le client de base n'est importé que dans `src/data/` ; cette commande ne doit rien afficher :
  `grep -rnE "from \"(@libsql/|better-sqlite3|drizzle-orm|@prisma/|kysely)" src --exclude-dir=data`
- `pnpm lint` passe : `layerRule` refuse tout import du service ou de la présentation depuis les données.
- Chaque dépôt a un test (`pnpm test`).
- Aucun secret ni URL de base en dur dans `src/data/` ; les valeurs sont dans `.env.example`.
- Seul `src/config/` lit `process.env` ; cette commande ne doit rien afficher :
  `grep -rn "process.env" src --exclude-dir=config`
