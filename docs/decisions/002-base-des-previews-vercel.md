# ADR 002 — Base des previews Vercel

- Status: accepted
- Date: 2026-12-25
- Scope: framing

## Context

L'ADR 001 laissait à décider la base des déploiements de preview Vercel. L'app applique les migrations manquantes au premier accès à la base.

## Decision

Les previews Vercel utilisent la même base Turso que la production, tant qu'elle ne contient que des données fictives.

## Considered options

- Une base Turso séparée pour les previews — rejected because, pour l'instant, une seule base suffit avec des données fictives.

## Consequences

- Une seule base à gérer.
- Une preview peut modifier les données de production, et son schéma si elle contient une nouvelle migration, avant la fusion.
- À revoir avant les premières vraies données.
