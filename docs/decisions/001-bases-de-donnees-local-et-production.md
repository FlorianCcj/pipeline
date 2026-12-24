# ADR 001 — Bases de données en local et en production

- Status: accepted
- Date: 2026-12-24
- Scope: framing

## Context

`INTENT.md` demande une base légère, compatible SQLite, qui se comporte de la même façon sur le poste de développement, dans les tests et sur un service managé. Changer de base ne doit toucher que la couche d'accès aux données et sa configuration. L'app est déployée sur Vercel, dont les fonctions n'ont pas de disque persistant : un fichier SQLite n'y garderait pas les données.

Cet ADR rassemble les choix de D-24, D-40 et D-41 (`DECISIONS.md`), qui restent valides et en donnent le détail.

## Decision

Un seul client, `@libsql/client`, sans ORM, et un seul schéma. `DATABASE_PROVIDER` choisit la base :

| Environnement | Base | Réglages |
|---|---|---|
| Local | fichier SQLite | `DATABASE_PROVIDER=sqlite`, `DATABASE_FILE` (défaut `pipeline.db`, ignoré par git) |
| Tests et CI | fichier SQLite temporaire, ouvert par les tests | aucun |
| Production (Vercel) | Turso | `DATABASE_URL` et `DATABASE_AUTH_TOKEN`, définis dans le projet Vercel ; `DATABASE_PROVIDER` absente ou `turso` |

- La valeur par défaut est `turso` : le poste local demande donc explicitement `sqlite`, dans `.env.local`.
- Le serveur s'arrête au démarrage si les réglages sont faux, avec un message qui nomme la variable.
- Une base distante passe toujours par TLS et exige un jeton. `http://` et `ws://` sont réservés à un serveur local.
- Le schéma évolue par les migrations versionnées de `src/data/database.ts`. En production, elles s'appliquent avec `pnpm db:migrate` avant le déploiement ; l'app applique aussi celles qui manquent au premier accès.

## Considered options

- Fichier SQLite en production — rejected because le disque des fonctions Vercel n'est pas persistant.
- SQLite par défaut, Turso choisi par l'URL (D-18, D-37) — rejected because D-41 l'a remplacé par une variable unique, qui bascule d'une base à l'autre sans effacer les réglages de l'autre.
- Création du schéma au premier accès, sans migrations (D-19) — rejected because elle ne sait pas modifier une table existante (D-24).

## Consequences

- Même client et même SQL partout ; passer d'une base à l'autre ne change que la configuration.
- Le développement et les tests tournent sans réseau ni compte Turso.
- Les tests n'exercent pas Turso : une différence propre au service distant (réseau, latence, clés étrangères non appliquées par toutes les connexions) ne s'y verra pas.
- Sans réglage, l'app ne démarre pas : l'oubli de `DATABASE_PROVIDER=sqlite` en local, ou de `DATABASE_URL` en production, est signalé au démarrage.
- Reste à décider : la base des déploiements de preview Vercel. Elle ne doit pas être celle de production dès qu'il y a de vraies données.
