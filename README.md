# Pipeline

Suivi de prospects pour une seule personne :
- les fiches (nom, prénom, date de naissance, mails, téléphones) ;
- les échanges et le prochain contact de chaque prospect ;
- la vue « À contacter » ;
- le cycle de vie, de « Nouveau » à « Gagné » ou « Perdu ».

Les prochains contacts sont publiés dans un flux iCal, auquel Google Agenda et Outlook s'abonnent. L'accès est protégé par un mot de passe unique, à changer tous les 90 jours.

Ce que l'app doit faire est décrit dans [`INTENT.md`](INTENT.md). Le découpage en lots, avec leurs critères d'acceptation, est dans [`lots.md`](lots.md). Les décisions techniques sont dans [`DECISIONS.md`](DECISIONS.md), et les décisions d'architecture (ADR) dans [`docs/decisions/`](docs/decisions).

## Démarrer

Prérequis : Node.js 26 (voir `.nvmrc`) et pnpm (version épinglée dans `package.json`, champ `packageManager`).

```bash
pnpm install
cp .env.example .env.local
```

Dans `.env.local` :
- mets un mot de passe d'au moins 12 caractères dans `AUTH_PASSWORD`, ou `AUTH_MODE=off` si tu ne veux pas d'écran de connexion en local ;
- choisis la base : `DATABASE_PROVIDER=sqlite` pour un fichier local, ou laisse `turso` (la valeur par défaut) avec `DATABASE_URL` et `DATABASE_AUTH_TOKEN` (voir « Déploiement »).

Sans ces réglages, l'app refuse de démarrer et nomme la variable manquante.

```bash
pnpm dev
```

L'app répond sur http://localhost:3000. En SQLite, la base est le fichier `pipeline.db` (ou `DATABASE_FILE`), créé au premier accès et ignoré par git. Pour passer de l'une à l'autre, change seulement `DATABASE_PROVIDER`.

## Commandes

| Commande | Rôle |
|---|---|
| `pnpm dev` | serveur de développement |
| `pnpm build` | build de production (vérifie aussi les types) |
| `pnpm start` | sert le build |
| `pnpm lint` | ESLint, dont les règles de couches |
| `pnpm test` | tests unitaires et d'intégration (Vitest) |
| `pnpm db:migrate` | applique le schéma à la base choisie par `DATABASE_PROVIDER` (voir « Déploiement ») |

La CI (`.github/workflows/ci.yml`) lance le lint, les tests et le build sur chaque pull request.

## Configuration

Toutes les variables sont décrites dans [`.env.example`](.env.example), avec une valeur par défaut qui marche.

| Variable | Rôle |
|---|---|
| `DATABASE_PROVIDER` | base utilisée : `turso` (par défaut) ou `sqlite` |
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | base Turso |
| `DATABASE_FILE` | fichier SQLite local (par défaut `pipeline.db`) |
| `AUTH_MODE`, `AUTH_PASSWORD`, `AUTH_*` | connexion : `rotation` (par défaut), `fixed` ou `off` |
| `APP_TIME_ZONE` | fuseau du jour courant (par défaut `Europe/Paris`) |
| `APP_URL`, `CALENDAR_FEED_TOKEN` | flux iCal des prochains contacts (fermé sans jeton) |

Ne mets jamais de vraie valeur dans un fichier versionné : les secrets vont dans `.env.local` ou dans les variables du déploiement.

## Abonner ses calendriers

1. Génère un jeton et mets-le dans `CALENDAR_FEED_TOKEN` :

   ```bash
   openssl rand -hex 32
   ```

2. Mets l'adresse publique de l'app dans `APP_URL`.
3. La page « Calendriers » de l'app affiche alors l'adresse secrète du flux, à coller dans Google Agenda et dans Outlook.

Google et Outlook relisent le flux à leur rythme : un changement peut mettre plusieurs heures à apparaître.

## Architecture

Trois couches, dans un seul sens : présentation → service → données. ESLint l'impose.

- `src/app/`, `src/presentation/` : pages, Server Actions et composants (shadcn, design system « Fiche », visible sur `/design`).
- `src/service/` : règles métier en code pur, testées avec des dépôts en mémoire.
- `src/domain/` : le modèle et les interfaces des dépôts, partagés par le service et les données.
- `src/data/` : accès à la base (`@libsql/client`) et migrations versionnées. Changer de base ne touche que cette couche.
- `src/config/` : seul accès aux variables d'environnement.

Le détail des conventions est dans [`CLAUDE.md`](CLAUDE.md) et [`.claude/rules/`](.claude/rules).

## Déploiement

L'app vise Vercel, avec une base Turso, la base par défaut. En local, `DATABASE_PROVIDER=sqlite` passe sur un fichier ; les tests utilisent toujours SQLite.

1. Crée la base avec le CLI Turso, connecté à ton compte :

   ```bash
   turso db create pipeline
   ```

2. Applique le schéma (les migrations versionnées). URL et jeton viennent du CLI, sans passer par l'historique du shell :

   ```bash
   DATABASE_URL="$(turso db show pipeline --url)" DATABASE_AUTH_TOKEN="$(turso db tokens create pipeline)" pnpm db:migrate
   ```

   La commande affiche la version atteinte et l'hôte, jamais le jeton. Elle peut être relancée sans risque. Elle ne lit pas `.env.local`. Pour un fichier SQLite : `DATABASE_PROVIDER=sqlite pnpm db:migrate`.

3. Définis dans le projet Vercel les variables `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `AUTH_PASSWORD` et `APP_URL`, plus `CALENDAR_FEED_TOKEN` si tu veux le flux iCal. `DATABASE_PROVIDER` peut rester absente : elle vaut `turso` par défaut.

L'app applique aussi les migrations manquantes au premier accès à la base, par exemple après une mise à jour.
