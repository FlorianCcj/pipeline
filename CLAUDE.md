# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Lis INTENT.md avant tout travail.

@AGENTS.md

## État du projet

Architecture en 3 couches. Lot 1 livré : ajout et liste des prospects (`/prospects`, `/` y redirige), base SQLite via `@libsql/client`. Lot 2 livré : connexion par mot de passe unique (`/connexion`, `/mot-de-passe`), selon `AUTH_MODE`. Lot 3 livré : fiche prospect (`/prospects/[id]`) avec date de naissance, mails, téléphones et effacement. Lot 4 livré : échanges et prochain contact sur la fiche, vue « À contacter » (`/a-contacter`). Les pages de l'app sont dans le groupe de routes `src/app/(app)/` (navigation et déconnexion dans son layout). Lot 5 livré : étapes du cycle de vie sur la fiche, filtre de la liste par étape (`?etape=`). Lot 6 livré : flux iCal des prochains contacts (`/agenda/<jeton>/pipeline.ics`, D-29) auquel Google Agenda et Outlook s'abonnent, adresse affichée sur `/calendriers` ; variables `APP_URL` et `CALENDAR_FEED_TOKEN` facultatives. Le proxy laisse passer ce seul chemin sans session. Le produit à construire est décrit dans `INTENT.md` : c'est la source de vérité des exigences tant qu'il n'existe pas de specs (CDC/TAD/CDR/ADR). Lis-le avant toute proposition.

Le découpage en lots validé, avec ses critères d'acceptation et sa table de décisions (D-xx), est dans `lots.md`. Les lots se livrent dans l'ordre.

Les décisions techniques et de process (D-14 et suivantes) sont dans `DECISIONS.md`. Les décisions d'architecture prises depuis (ADR) sont dans `docs/decisions/` : lis-les avant de proposer un choix d'architecture (skill `decision-context`).

La liste des fichiers du harnais (instructions, règles, skills, agents, contrôles) est dans `HARNAIS.md` : mets-la à jour quand tu en ajoutes ou en retires un.

Résumé de `INTENT.md` :
- Suivi de prospects mono-utilisateur, données personnelles (nom, prénom, date de naissance, mails, téléphones), workflow de cycle de vie, conformité RGPD.
- Chaque date de contact crée un événement interne ; un contact ne peut pas être clôturé sans date de prochain contact.
- Événements publiés en sens unique dans un flux iCal auquel Google Calendar et Outlook s'abonnent, sans OAuth (création, modification, suppression reprises à la relecture du flux) ; l'événement externe ne contient qu'un lien vers la fiche prospect.
- Un seul compte protégé par mot de passe, changement imposé tous les 3 mois (accès bloqué tant qu'il n'est pas fait). Pas de gestion de droits.
- Architecture 3 tiers : le front n'accède jamais directement à la base. Base compatible SQLite en local et en test, managée (ex. Turso) en prod ; changer de base ne doit toucher que la couche d'accès aux données du back et sa config.
- Règles métier couvertes par des tests unitaires ; critères d'acceptation couverts par des tests automatisés.
- Déploiement sur Vercel.

## Suivi des tâches

- Les tâches vivent à deux endroits : les issues GitHub (label `lot`, skill `backlog`) et `lots.md`. À chaque modification, mets à jour les deux : coche les critères d'acceptation remplis, et reporte tout changement de parcours, de critère ou de décision (D-xx) dans l'issue comme dans `lots.md`.
- Ne supprime jamais `lots.md` du repo.

## Façon de travailler

- Messages de commit au format du skill `git-conventional`.
- Ne commite et ne pousse jamais sans que je le demande.
- Après chaque fichier modifié avec Edit ou Write, deux hooks lancent ESLint sur ce fichier et les tests qui en dépendent, et te renvoient les échecs (`.claude/hooks/`). Un fichier modifié par le shell n'y passe pas : lance `pnpm lint` et `pnpm test` toi-même.

## Commandes

Gestionnaire de paquets : `pnpm` (version épinglée dans `packageManager`), Node 26 (`.nvmrc`).

```bash
pnpm install
pnpm dev      # serveur de dev (Turbopack), http://localhost:3000
pnpm build
pnpm start
pnpm lint     # ESLint flat config (next core-web-vitals + typescript + règles de couches)
pnpm test     # Vitest, une passe (vitest run)
pnpm exec vitest src/service/prospect-service.test.ts  # un seul fichier, en mode watch
pnpm db:migrate  # applique le schéma à la base choisie par DATABASE_PROVIDER (Turso par défaut), D-41
```

`pnpm db:migrate` tourne sous Node seul, sans compilateur : Node retire les types, et `src/data/cli/resolve-hooks.mjs` résout l'alias `@/` et les imports sans extension. Le code qu'elle charge (`src/data/`, `src/config/`) ne doit donc utiliser que du TypeScript « effaçable » : pas d'`enum`, de `namespace` ni de propriété de paramètre (`constructor(readonly x)`). Le test `test/integration/migrate-command.test.ts` le vérifie.

CI : `.github/workflows/ci.yml` lance le lint, les tests et le build sur chaque PR et sur chaque push vers `dev` et `main`. Le check `lint, test, build` est exigé avant toute fusion dans `main` (D-32). Sa dernière étape (`if: always()`) supprime les sources du runner quelle que soit l'issue du job, et `checkout` n'y laisse pas le jeton (D-33).

## Architecture en couches

Sens des dépendances : présentation → service → données. Rien ne remonte.

- `src/app/` et `src/presentation/` : présentation (routes et composants). N'importent jamais `@/data`. Une valeur ou une fonction partagée entre une action serveur et un composant client va dans un module sans `"use client"` (`exchange-state.ts`, `sheet-values.ts`) : un module client n'est pas appelable côté serveur. Les champs de formulaire passent par `src/presentation/components/field.tsx`.
- `src/domain/` : le modèle (`Prospect`, `Stage`, `Exchange`…) et les interfaces des dépôts, en déclarations pures, sans dépendance (D-31). Le service et les données l'importent ; la présentation passe par le service.
- `src/service/` : règles métier en code pur. Reçoivent leurs dépôts par injection (`createProspectService(repository)`), donc testables sans base. Seul `src/service/index.ts` importe `@/data`.
- `src/data/` : accès aux données, implémentation des dépôts de `src/domain/`. `src/data/index.ts` est le seul endroit qui choisit l'implémentation et ouvre la base au premier accès : changer de base ne touche que cette couche. `DATABASE_PROVIDER` choisit la base (D-41) : `turso` par défaut (`DATABASE_URL`, `DATABASE_AUTH_TOKEN`), ou `sqlite` (`DATABASE_FILE`, défaut `pipeline.db`). `readDatabaseConfig` les lit et les vérifie, et `src/instrumentation-node.ts` arrête le serveur au démarrage si elles sont fausses ; voir `.env.example`. Les tests ouvrent toujours un fichier SQLite temporaire.
- Écritures : Server Actions (`"use server"`) dans `src/app/…/actions.ts`, qui appellent le service. Lectures à chaque requête dans un `<Suspense>` après `connection()`, sans `"use cache"` (D-16).
- `src/config/` : seul accès à `process.env` (`env.get`, `env.require`). Chaque couche y prend seulement ses variables (`readDatabaseConfig` pour la base) ; la présentation ne l'importe pas (D-20).
- Authentification (D-23) : `src/proxy.ts` demande `getAuthService().access(jeton)` avant chaque page et renvoie vers `/connexion` ou `/mot-de-passe` ; chaque Server Action qui touche aux données commence par `await requireAccess()` (`src/app/auth-actions.ts`). `src/instrumentation.ts` arrête le serveur au démarrage si la configuration d'authentification est fausse, ou si `AUTH_PASSWORD` est trop court (D-34). Les tentatives de connexion sont limitées (`AUTH_LOGIN_MAX_ATTEMPTS` par fenêtre de `AUTH_LOGIN_WINDOW_MINUTES`, D-39), et un changement de mot de passe ferme les autres sessions (D-35). Variables `AUTH_*` dans `.env.example` ; en local, mets `AUTH_PASSWORD` (ou `AUTH_MODE=off`) dans `.env.local`.
- Schéma : migrations versionnées dans `src/data/database.ts` (`MIGRATIONS`, D-24) ; ajoute une entrée, ne modifie jamais une entrée livrée. Une table qui contient des données d'un prospect a une colonne `prospect_id` et s'ajoute à l'effacement (`PROSPECT_CHILD_TABLES`).
- `service/`, `data/` et `config/` commencent par `import "server-only"` : le build échoue si un Client Component les importe.
- `eslint.config.mjs` (`layerRule`) interdit les imports qui violent ce sens, `@/data` dans le service hors `index.ts`, toute dépendance dans `src/domain/`, React et Next.js dans le service, un client de base hors de `src/data/`, et `process.env` hors de `src/config/`. Dans la présentation, hors `components/ui`, il refuse aussi les couleurs en dur et les contrôles bruts (`no-restricted-syntax`). Tous ces contrôles passent par `pnpm lint` ; il n'y a plus de `grep` (D-32).

Tests : Vitest, fichiers `*.test.ts(x)` à côté du code dans `src/`, nommés par thème, et tests d'intégration (service + vraie base SQLite temporaire) dans `test/integration/`. Un test qui prouve un critère est précédé de `// Lot N · critère M : …` (D-15). Environnement `node` par défaut ; un test de composant commence par `// @vitest-environment jsdom`. `vitest.config.mts` remplace `server-only` par un module vide (`test/server-only.ts`). Vitest ne sait pas tester les Server Components `async` : ceux-là relèveront de tests E2E.

## Stack et configuration notable

- Next.js 16.5 (App Router, dossier `src/app/`), React 19.3, TypeScript strict, alias `@/*` vers `src/`.
- `next.config.ts` active `cacheComponents` et `partialPrefetching` : vérifie leur effet dans `node_modules/next/dist/docs/` avant d'écrire du data fetching ou du rendu dynamique.
- Tailwind CSS v4 est branché via une règle Turbopack (`@tailwindcss/turbopack` sur `*.css`), pas via PostCSS. Le thème est déclaré en CSS dans `src/app/globals.css` (`@theme inline`), il n'y a pas de `tailwind.config`.
- Les types globaux de route (`LayoutProps<"/">`, etc.) sont générés par Next dans `.next/types`.
- `pnpm-workspace.yaml` désactive les scripts de build de `sharp` et `unrs-resolver`.
- `.gitignore` exclut `.env*` (sauf `.env.example`), les bases locales `*.db` / `*.db-journal` et les fichiers personnels `*.local.md` / `*.local.json`.

## UI et thème

- shadcn (style `base-nova`, primitives Base UI). `components.json` place tout dans la couche présentation : composants dans `src/presentation/components/ui`, utilitaires dans `src/presentation/lib`. Ajoute un composant avec `pnpm dlx shadcn@latest add <nom>`.
- Design system « Fiche » (fiche bristol), choisi parmi les pistes de `design-options.html` : encre bleue pour les actions, rouge de marge réservé à l'urgent (relances dues, suppressions), lignes de papier (`--rule`, utilitaire `bg-rule`), rayon de 2 px.
- Tokens dans `src/app/globals.css` : `:root` pour le clair, `.dark` pour le sombre. Le sombre s'active avec la classe `dark` sur `<html>`, posée avant le premier affichage selon le réglage du système (`prefers-color-scheme`) par le script de `src/presentation/theme/system-theme.ts`, inséré dans `<head>` par `src/app/layout.tsx`. Pas de sélecteur dans l'app : seule la page `/design` permet de basculer.
- Page `/design` (`src/presentation/design-system/`) : référence visuelle du thème (tokens, typographie, boutons, champs, cartes) avec un bouton Clair / Sombre. Ajoute-y chaque nouveau composant shadcn et chaque nouveau token (`COLOR_TOKENS`).
- Polices chargées par `next/font` dans `src/app/layout.tsx` : Atkinson Hyperlegible pour le texte (`font-sans`), Zilla Slab pour les titres (`font-heading`, appliqué par défaut à `h1`–`h4`). Le code utilise la police monospace du système (`font-mono` par défaut de Tailwind).
