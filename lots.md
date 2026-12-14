# Découpage en lots · Pipeline

Source : `INTENT.md`. Un lot est une chose que l'utilisateur fait de bout en bout, de l'écran à la base. Les lots se livrent dans l'ordre ; le lot 1 est le plus petit.

## Historique

| Version | Date       | Changement                                                    |
| ------- | ---------- | ------------------------------------------------------------- |
| 1.0     | 2026-12-13 | Découpage initial en 6 lots, modes d'authentification (D-05). |
| 1.1     | 2026-12-13 | D-07 remplacée par D-10 ; absence de mot de passe sans blocage du démarrage (D-11). |
| 1.2     | 2026-12-13 | D-11 remplacée par D-12 : sans `AUTH_PASSWORD`, l'app ne démarre pas en mode `rotation` ou `fixed`. |
| 1.3     | 2026-12-13 | Fichier déplacé à la racine (`lots.md`) ; titres « Lot N · … », critères en cases à cocher. |
| 1.4     | 2026-12-13 | D-13 : prénom facultatif. Décisions techniques dans `DECISIONS.md` (à partir de D-14). |
| 1.5     | 2026-12-14 | Lot 2 livré : critères cochés. |
| 1.6     | 2026-12-14 | Lot 3 livré : critères cochés. L'effacement couvre toute table qui pointe vers le prospect ; les lots 4 et 6 y ajoutent échanges et événements. |
| 1.7     | 2026-12-14 | Lot 4 livré : critères cochés. L'effacement d'un prospect couvre ses échanges et son événement. |
| 1.8     | 2026-12-14 | Lot 5 livré : critères cochés. Passages d'étape précisés dans `DECISIONS.md` (D-27). |
| 1.9     | 2026-12-14 | Lot 6 livré : critères cochés, prouvés avec de faux calendriers ; essai réel à faire avec les clients OAuth Google et Microsoft. Publication précisée dans `DECISIONS.md` (D-28). |
| 1.10    | 2026-12-14 | Lot 6 revu : publication par un flux iCal auquel Google Agenda et Outlook s'abonnent, au lieu d'OAuth (D-29 remplace D-28). Parcours et critères réécrits, critère 6 ajouté (adresse du flux secrète) ; critères cochés. |

## Décisions

| ID   | Décision                                                                                                                                                                                                  | Statut  |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| D-01 | Pipeline se découpe en 6 lots, livrés dans l'ordre ci-dessous.                                                                                                                                            | Validée |
| D-02 | Étapes du cycle de vie : Nouveau → Contacté → En discussion → Gagné / Perdu. Gagné et Perdu sont des étapes finales.                                                                                      | Validée |
| D-03 | RGPD : l'effacement d'un prospect fait partie du lot 3. L'export des données est hors découpage ; il fera l'objet d'un lot à part s'il est demandé.                                                        | Validée |
| D-04 | Le mot de passe initial vient de la variable d'environnement `AUTH_PASSWORD`. Il n'existe pas d'écran de création de compte.                                                                              | Validée |
| D-05 | La variable `AUTH_MODE` choisit le comportement de l'authentification : `rotation` (défaut), `fixed` ou `off` (voir lot 2).                                                                               | Validée |
| D-06 | La durée de validité du mot de passe en mode `rotation` vient de `AUTH_PASSWORD_MAX_AGE_DAYS`, défaut `90` (les « 3 mois » d'`INTENT.md`).                                                                 | Validée |
| D-07 | L'application refuse de démarrer avec `AUTH_MODE=off` en production (`VERCEL_ENV=production`).                                                                                                           | Remplacée par D-10 |
| D-08 | Aucun déploiement avec de vraies données avant la fin du lot 2.                                                                                                                                           | Validée |
| D-09 | L'événement publié dans un calendrier externe porte un titre générique et le lien vers la fiche, sans nom ni coordonnée.                                                                                  | Validée |
| D-10 | `AUTH_MODE=off` est accepté dans tous les environnements, production comprise. Remplace D-07.                                                                                                             | Validée |
| D-11 | L'absence de `AUTH_PASSWORD` en mode `rotation` ou `fixed` n'empêche pas l'application de démarrer.                                                                                                      | Remplacée par D-12 |
| D-12 | En mode `rotation` ou `fixed`, `AUTH_PASSWORD` est obligatoire : sans lui, l'application refuse de démarrer. Remplace D-11.                                                                             | Validée |
| D-13 | Seul le nom d'un prospect est obligatoire ; le prénom est facultatif. | Validée |

## Lot 1 · Ajouter un prospect et le retrouver dans la liste

J'ouvre la liste des prospects, je clique sur « Ajouter » et je saisis un nom et un prénom. J'enregistre : le prospect apparaît dans la liste et y est encore après un redémarrage de l'app. Ce lot pose la vraie base SQLite et son premier dépôt.

Critères d'acceptation :

- [x] Étant donné une liste vide, quand j'ajoute « Martin Claire », alors la liste affiche « Martin Claire ».
- [x] Étant donné un prospect enregistré, quand je redémarre l'app, alors il est toujours dans la liste.
- [x] Étant donné le formulaire d'ajout, quand je l'envoie sans nom, alors un message indique que le nom est obligatoire et rien n'est enregistré.
- [x] Étant donné l'app sur une base SQLite locale, quand je configure une base managée (variable d'environnement), alors seuls `src/data/` et la configuration changent.

## Lot 2 · Se connecter avec le mot de passe unique

À l'ouverture, l'app demande le mot de passe du compte unique. Le comportement dépend de `AUTH_MODE` :

| `AUTH_MODE`          | Comportement                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `rotation` (défaut)  | Connexion avec `AUTH_PASSWORD`, changement imposé à la première connexion puis tous les `AUTH_PASSWORD_MAX_AGE_DAYS` jours. Le nouveau mot de passe est stocké haché en base et remplace celui de la variable. |
| `fixed`              | Connexion avec `AUTH_PASSWORD`, jamais de changement imposé.                                                                                                                         |
| `off`                | Aucune authentification : toutes les pages sont accessibles, en production comprise (D-10).                                                                                            |

Critères d'acceptation :

- [x] Étant donné `AUTH_MODE=rotation` et que je ne suis pas connecté, quand j'ouvre n'importe quelle page, alors je suis renvoyé vers la connexion, et un mauvais mot de passe y est refusé sans qu'aucune donnée ne s'affiche.
- [x] Étant donné `AUTH_MODE=rotation` et une première connexion ou un mot de passe plus vieux que `AUTH_PASSWORD_MAX_AGE_DAYS`, quand je me connecte, alors seul l'écran de changement est accessible, et un nouveau mot de passe identique à l'ancien y est refusé.
- [x] Étant donné `AUTH_MODE=fixed`, quand je me connecte avec `AUTH_PASSWORD`, alors j'accède à l'app et aucun changement n'est jamais demandé.
- [x] Étant donné `AUTH_MODE=off`, quand j'ouvre n'importe quelle page, alors elle s'affiche sans écran de connexion.
- [x] Étant donné `AUTH_MODE` à `rotation` ou `fixed` sans `AUTH_PASSWORD`, quand l'app démarre, alors elle refuse de démarrer avec un message qui nomme `AUTH_PASSWORD`.

## Lot 3 · Compléter, modifier et effacer la fiche d'un prospect

Depuis la liste, j'ouvre la fiche d'un prospect. J'y ajoute sa date de naissance, un ou plusieurs mails et un ou plusieurs téléphones, puis je modifie ou retire une valeur. Je peux aussi effacer le prospect et tout ce qui le concerne.

Critères d'acceptation :

- [x] Étant donné une fiche, quand j'ajoute deux adresses mail, alors la fiche affiche les deux.
- [x] Étant donné une fiche, quand je saisis un mail mal formé ou une date de naissance dans le futur, alors la valeur est refusée avec un message.
- [x] Étant donné une fiche modifiée, quand je la rouvre après un redémarrage, alors les modifications sont là.
- [x] Étant donné une fiche, quand j'efface le prospect, alors ses données, ses échanges et ses événements (y compris externes, une fois le lot 6 livré) sont supprimés.

## Lot 4 · Enregistrer un contact et planifier le suivant

Sur la fiche, j'enregistre un échange : date, note et date du prochain contact. Cette date crée un événement dans le calendrier de l'app. Une vue « À contacter » liste les prospects par date de prochain contact.

Critères d'acceptation :

- [x] Étant donné un échange en cours de saisie, quand je le clôture sans date de prochain contact, alors la clôture est refusée.
- [x] Étant donné un échange clôturé avec une date de prochain contact, quand j'ouvre « À contacter », alors le prospect y figure à cette date.
- [x] Étant donné un prochain contact daté d'aujourd'hui ou d'avant, quand j'ouvre « À contacter », alors il apparaît en tête, marqué comme dû (rouge de marge).
- [x] Étant donné un événement planifié, quand je change sa date, alors « À contacter » affiche la nouvelle date et l'ancienne disparaît.

## Lot 5 · Faire avancer un prospect dans son cycle de vie

Sur la fiche, je fais passer le prospect d'une étape à la suivante (D-02). Je filtre la liste par étape. Un prospect gagné ou perdu sort du suivi.

Critères d'acceptation :

- [x] Étant donné un prospect à l'étape « Nouveau », quand je le passe à « Contacté », alors la fiche et la liste affichent la nouvelle étape.
- [x] Étant donné une liste avec plusieurs étapes, quand je filtre sur une étape, alors seuls ses prospects s'affichent.
- [x] Étant donné un prospect avec un prochain contact, quand je le passe à « Perdu », alors son événement est supprimé et il sort de « À contacter ».
- [x] Étant donné un prospect actif (ni gagné ni perdu), quand je tente de supprimer son prochain contact, alors c'est refusé.

## Lot 6 · Publier les rendez-vous vers Google Calendar et Outlook

Je m'abonne une fois, depuis Google Agenda et depuis Outlook, au flux iCal de l'app, dont l'adresse secrète est affichée sur la page Calendriers. Ensuite, chaque création, modification ou suppression d'événement apparaît dans ces calendriers quand ils relisent le flux : le délai est fixé par Google et Microsoft, pas par l'app (D-29). L'événement externe ne contient qu'un lien vers la fiche (D-09).

Critères d'acceptation :

- [x] Étant donné un abonnement au flux, quand je planifie un prochain contact, alors le flux contient un événement à cette date.
- [x] Étant donné un événement publié, quand je change sa date dans l'app, alors le flux garde l'événement, sous le même identifiant, à la nouvelle date.
- [x] Étant donné un événement publié, quand il est supprimé dans l'app (prospect gagné, perdu ou effacé), alors il disparaît du flux.
- [x] Étant donné un événement publié, quand je l'ouvre dans le calendrier externe, alors il ne contient ni nom ni coordonnée, seulement un titre générique et le lien vers la fiche.
- [x] Étant donné un événement modifié dans le calendrier externe, quand je rouvre l'app, alors l'app n'a pas changé (sens unique).
- [x] Étant donné une adresse de flux au jeton faux, ou aucun jeton configuré, quand on l'ouvre, alors la réponse est une 404 sans aucune donnée.

## Hors périmètre

- Gestion de droits : pas de rôles, pas de second compte.
- Lecture des calendriers externes : la publication est à sens unique.
- Notifications envoyées par l'app : ce sont celles du calendrier externe.
