# Intention · Pipeline

## Produit

Un outil de suivi des prospects.

Il est utilisé par une seule personne et ne partage aucune donnée avec d'autres utilisateurs.

Il doit gérer les informations personnelles de mes prospects (nom, prénom, date de naissance, mail(s), numéro(s) de téléphone). Il doit pouvoir gérer un workflow suivant tout le cycle de vie de mes prospects.

Il doit également m'indiquer les personnes à contacter et à quelle date : chaque date de contact crée un événement dans le calendrier de l'application (saisie obligatoire : un contact ne peut pas être clôturé sans date de prochain contact).

## Architecture

Une architecture en 3 tiers :

1. un front
2. un back
3. la base de données

Le front n'interagit jamais directement avec la base de données.

Une base légère sera utilisée, de manière à avoir un comportement compatible sur les postes développeur (base compatible SQLite), sur les tests automatiques et sur un service managé (exemple Turso).

Les règles métier ont des tests unitaires. Les critères d'acceptation ont des tests automatisés, unitaires ou d'intégration.

L'application crée un événement pour chaque date de contact. Ces événements sont publiés, en sens unique, dans un flux iCal auquel Google Calendar et Outlook s'abonnent : aucune connexion OAuth ni aucun compte Google ou Microsoft n'est géré par l'application. Une modification ou une suppression dans l'application est reprise dans le flux, et les calendriers la montrent quand ils le relisent, à leur rythme (jusqu'à plusieurs heures). L'adresse du flux est secrète. L'événement externe ne contient qu'un lien vers la fiche prospect. Les notifications sont celles du calendrier externe.

## Contraintes

Déploiement sur Vercel.
Workflow simple permettant de respecter les lois (exemple RGPD).
Un seul compte, protégé par mot de passe. Tous les 3 mois, l'application impose un changement de mot de passe et bloque l'accès tant qu'il n'est pas fait.

## Hors périmètre

Pas de gestion de droits.
Pas d'OAuth : l'application n'écrit jamais directement dans un calendrier externe.

## Critères d'acceptation

- J'ajoute un prospect, il apparaît dans la liste des prospects.
- Après redémarrage de l'app, mes prospects sont toujours là.
- Passer à une base managée ne modifie que la couche d'accès aux données du back et sa configuration.
