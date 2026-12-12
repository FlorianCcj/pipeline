# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Lis INTENT.md avant tout travail.

@AGENTS.md

## État du projet

Squelette `create-next-app` uniquement (`app/page.tsx` est la page par défaut). Le produit à construire est décrit dans `INTENT.md` : c'est la source de vérité des exigences tant qu'il n'existe pas de specs (CDC/TAD/CDR/ADR). Lis-le avant toute proposition.

Résumé de `INTENT.md` :
- Suivi de prospects mono-utilisateur, données personnelles (nom, prénom, date de naissance, mails, téléphones), workflow de cycle de vie, conformité RGPD.
- Chaque date de contact crée un événement interne ; un contact ne peut pas être clôturé sans date de prochain contact.
- Événements publiés en sens unique vers Google Calendar et Outlook (création, modification, suppression propagées) ; l'événement externe ne contient qu'un lien vers la fiche prospect.
- Un seul compte protégé par mot de passe, changement imposé tous les 3 mois (accès bloqué tant qu'il n'est pas fait). Pas de gestion de droits.
- Architecture 3 tiers : le front n'accède jamais directement à la base. Base compatible SQLite en local et en test, managée (ex. Turso) en prod ; changer de base ne doit toucher que la couche d'accès aux données du back et sa config.
- Règles métier couvertes par des tests unitaires ; critères d'acceptation couverts par des tests automatisés.
- Déploiement sur Vercel.

## Commandes

Gestionnaire de paquets : `pnpm` (version épinglée dans `packageManager`), Node 26 (`.nvmrc`).

```bash
pnpm install
pnpm dev      # serveur de dev (Turbopack), http://localhost:3000
pnpm build
pnpm start
pnpm lint     # ESLint flat config (next core-web-vitals + typescript)
```

Aucun framework de test n'est encore installé : il n'y a pas de commande de test.

## Stack et configuration notable

- Next.js 16.5 (App Router, dossier `app/`), React 19.3, TypeScript strict, alias `@/*` vers la racine.
- `next.config.ts` active `cacheComponents` et `partialPrefetching` : vérifie leur effet dans `node_modules/next/dist/docs/` avant d'écrire du data fetching ou du rendu dynamique.
- Tailwind CSS v4 est branché via une règle Turbopack (`@tailwindcss/turbopack` sur `*.css`), pas via PostCSS. Le thème est déclaré en CSS dans `app/globals.css` (`@theme inline`), il n'y a pas de `tailwind.config`.
- Les types globaux de route (`LayoutProps<"/">`, etc.) sont générés par Next dans `.next/types`.
- `pnpm-workspace.yaml` désactive les scripts de build de `sharp` et `unrs-resolver`.
- `.gitignore` exclut `.env*` (sauf `.env.example`) et les bases locales `*.db` / `*.db-journal`.
