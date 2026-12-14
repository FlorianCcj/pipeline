# Décisions techniques · Pipeline

Les décisions produit liées aux lots sont dans `lots.md` (D-01 à D-13). Celles-ci portent sur la technique et le process ; elles continuent la même numérotation pour que chaque D-xx reste unique. Une décision ne s'efface pas : elle est remplacée par une nouvelle, qui le dit.

## Historique

| Version | Date       | Changement                                    |
| ------- | ---------- | --------------------------------------------- |
| 1.0     | 2026-12-13 | Décisions prises en préparant le lot 1 (D-14 à D-19). |
| 1.1     | 2026-12-14 | D-20 : lecture des variables d'environnement par `src/config/`. |
| 1.2     | 2026-12-14 | D-21 : CI GitHub Actions, check exigé sur `main`. |
| 1.3     | 2026-12-14 | D-22 : le service et la couche données vérifient toujours leurs entrées. |
| 1.4     | 2026-12-14 | D-23 : mise en œuvre de l'authentification (lot 2). |
| 1.5     | 2026-12-14 | D-24 remplace D-19 (migrations versionnées), D-25 : fuseau horaire et formats de la fiche (lot 3). |
| 1.6     | 2026-12-14 | D-26 : échanges et prochain contact (lot 4). |

## Décisions

| ID   | Décision | Statut |
| ---- | -------- | ------ |
| D-14 | Process de développement (skill `lot`) : on travaille sur `dev`, un commit par lot (`feat(lot-N): …`), puis une PR de `dev` vers `main`. Seul l'utilisateur fusionne. `main` est protégée (PR obligatoire), `dev` ne l'est pas. | Validée |
| D-15 | Les fichiers de test sont nommés par thème (fonctionnalité ou partie du code), jamais par lot. Un fichier par couche et par thème (`src/<couche>/…test.ts(x)`), plus les tests d'intégration dans `test/integration/`. Chaque test qui prouve un critère est précédé d'un commentaire `// Lot N · critère M : …`. | Validée |
| D-16 | Pas de `"use cache"` pour l'instant : les listes sont lues à chaque requête, dans un `<Suspense>`, après `connection()`. Sur Vercel (serverless), le cache en mémoire est rarement réutilisé et son invalidation n'est pas coordonnée entre instances. À reconsidérer si les lectures de la base deviennent un problème mesuré : `"use cache"` + `cacheTag` à la lecture, `updateTag` dans l'action, côté présentation. | Validée |
| D-17 | Les écritures passent par des Server Actions (`"use server"`) de la couche présentation, qui appellent le service. Pas de route d'API. Une action est un point d'entrée HTTP public : le service valide toutes les entrées. | Validée |
| D-18 | Accès à la base par `@libsql/client`, sans ORM : fichier SQLite en local et en test, Turso en production. Configuration : `DATABASE_URL` (défaut `file:pipeline.db`) et `DATABASE_AUTH_TOKEN` (facultatif), documentés dans `.env.example`. | Validée |
| D-19 | Le schéma est créé au premier accès à la base (`CREATE TABLE IF NOT EXISTS`). Un outil de migration viendra quand un lot devra modifier une table existante. | Remplacée par D-24 |
| D-20 | `src/config/` est le seul code qui lit `process.env` : `env.get` (valeur nettoyée, vide = absente) et `env.require` (erreur qui nomme la variable). Chaque couche garde sa fonction qui ne prend que ses variables et pose ses valeurs par défaut (`readDatabaseConfig` dans `src/data/`). La présentation n'importe pas `@/config` (règle ESLint). | Validée |
| D-21 | Une CI GitHub Actions (`.github/workflows/ci.yml`) lance lint, `grep` de présentation, tests et build sur chaque PR et chaque push vers `dev` et `main`. Le check `lint, test, build` est exigé par la protection de `main`. Les actions sont référencées par version majeure (`checkout@v7`, `setup-node@v7`, `pnpm/action-setup@v6`), pas par SHA. | Validée |
| D-22 | Aucune confiance dans les données venues de la présentation. Le service vérifie à l'exécution le type, la présence et le format de chaque entrée avant les règles métier, et renvoie une erreur explicite. La couche données vérifie la forme des données avant d'écrire (contrôle d'intégrité), n'écrit que les champs connus, et lève une erreur sinon. La validation côté formulaire n'est qu'un confort. | Validée |
| D-23 | Authentification (lot 2) sans dépendance ni secret de plus. Sessions en base (`auth_sessions`) : un jeton aléatoire de 32 octets dans un cookie `httpOnly`, `SameSite=Lax`, `Secure` en production ; la base n'en garde que le SHA-256. Mot de passe choisi haché avec scrypt (`node:crypto`, sel aléatoire), une seule ligne dans `auth_password`. `src/proxy.ts` vérifie l'accès avant chaque page et chaque Server Action ; chaque action qui lit ou écrit des données le revérifie (`requireAccess`). `src/instrumentation.ts` lit la configuration au démarrage et arrête le processus (code 1) avec un message qui nomme la variable fautive. Paramètres ajoutés : `AUTH_PASSWORD_MIN_LENGTH` (défaut 12) et `AUTH_SESSION_MAX_AGE_HOURS` (défaut 12). En mode `rotation`, l'« ancien » mot de passe refusé au changement est celui qui ouvre l'app à ce moment. | Validée |
| D-24 | Migrations versionnées, sans outil de plus (remplace D-19) : `MIGRATIONS` dans `src/data/database.ts`, chacune appliquée une fois, dans une transaction, et notée dans `schema_migrations`. Une migration livrée ne se modifie jamais : on en ajoute une. Les suppressions d'un prospect se font explicitement, enfants d'abord, dans une transaction : les clés étrangères ne sont pas appliquées par toutes les connexions libSQL. | Validée |
| D-25 | « Aujourd'hui » se calcule dans le fuseau `APP_TIME_ZONE` (défaut `Europe/Paris`), vérifié au démarrage. Fiche (lot 3) : date de naissance `AAAA-MM-JJ`, ni future ni impossible ; mail de la forme `x@y.z` ; téléphone de 6 à 15 chiffres, avec espaces, points, tirets, parenthèses et un `+` initial. Les lignes vides sont ignorées, une erreur est rapportée sur sa ligne. | Validée |
| D-26 | Lot 4 : un échange n'est enregistré qu'à sa clôture, avec sa date (pas dans le futur), une note facultative et la date du prochain contact (obligatoire, aujourd'hui ou plus tard). Chaque prospect a au plus un prochain contact, l'événement du calendrier de l'app (`contact_events`, un par prospect) : une nouvelle clôture ou un changement de date le déplace en gardant son identifiant, pour que la publication externe (lot 6) le déplace aussi au lieu d'en créer un autre. « À contacter » trie par date puis par nom ; un contact daté d'aujourd'hui ou d'avant est dû. Les pages de l'app sont dans le groupe de routes `src/app/(app)/`, dont le layout porte la navigation et la déconnexion. Après une écriture réussie, l'action appelle `refresh()` pour relire la page. | Validée |
