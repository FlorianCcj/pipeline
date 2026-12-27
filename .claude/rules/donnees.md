---
paths:
  - "src/data/**"
---

# Couche données

- C'est la seule couche qui parle à la base. Le client de base (SQLite en local et en test, service managé type Turso en production) n'est importé que dans `src/data/`.
- Elle implémente les dépôts dont les interfaces, avec le modèle (`Prospect`, `Exchange`…), sont déclarées dans `src/domain/` (D-31). Elle ne contient aucune règle métier : celles-ci vivent dans le service.
- `src/data/index.ts` est le seul fichier qui choisit l'implémentation à partir de la configuration. Passer à une base managée ne modifie que cette couche et sa configuration (critère d'acceptation de `INTENT.md`).
- Chaque fichier commence par `import "server-only"`. Les accès (chemin de la base, URL, jeton) viennent de variables d'environnement documentées dans `.env.example`, jamais du code. Elles se lisent par `@/config` (`readDatabaseConfig`), jamais par `process.env`.
- Elle n'importe ni le service ni la présentation.
- Une migration livrée ne se modifie pas : on en ajoute une à `MIGRATIONS`, dans `src/data/database.ts` (D-24).
- Elle ne fait pas confiance non plus à ce qu'elle reçoit, même du service : avant d'écrire, un dépôt vérifie que les données ont la forme attendue par la base (types, champs obligatoires non vides), n'écrit que les champs connus, et lève une erreur sans rien écrire sinon. C'est un contrôle d'intégrité, pas une règle métier (D-22).

## Comment vérifier

- `pnpm lint` passe (et la CI le vérifie sur chaque PR) : ESLint refuse un client de base importé hors de `src/data/`, tout import du service ou de la présentation depuis les données, et toute lecture de `process.env` hors de `src/config/`.
- Chaque dépôt a un test (`pnpm test`), et chaque écriture un test qui montre qu'une donnée mal formée est refusée et que rien n'est écrit.
- Aucun secret ni URL de base en dur dans `src/data/` ; les valeurs sont dans `.env.example`.
