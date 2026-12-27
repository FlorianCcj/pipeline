# Harnais

Les fichiers qui guident et contrôlent le travail des agents IA dans ce dépôt. À mettre à jour quand un fichier est ajouté ou retiré.

## Fichiers versionnés

### Instructions

| Fichier | Rôle |
|---|---|
| `CLAUDE.md` | Instructions du projet : état, commandes, architecture, configuration, UI. Importe `AGENTS.md`. |
| `AGENTS.md` | Consignes propres à Next.js, écrites et remises par `next dev`. |

### Règles par couche

Chaque règle s'applique aux chemins indiqués dans son en-tête (`paths`).

| Fichier | Chemins |
|---|---|
| `.claude/rules/presentation.md` | `src/app/**`, `src/presentation/**` |
| `.claude/rules/service.md` | `src/service/**` |
| `.claude/rules/donnees.md` | `src/data/**` |

### Skills

| Fichier | Rôle |
|---|---|
| `.claude/skills/lot/SKILL.md` | Traiter un lot de `lots.md` : plan validé, TDD, preuves, PR. |
| `.claude/skills/backlog/SKILL.md` | Gérer le backlog dans les issues GitHub avec `gh`. |
| `.claude/skills/git-conventional/SKILL.md` | Écrire les messages de commit au format Conventional Commits, en anglais. |
| `.claude/skills/decision-context/SKILL.md` | Lire et écrire les décisions d'architecture (ADR) dans `docs/decisions/`. |

### Agents

| Fichier | Rôle |
|---|---|
| `.claude/agents/backlog.md` | Découpe une demande en vrac en issues GitHub, avec le skill `backlog`. |
| `.claude/agents/revue.md` | Relit le diff de la PR d'un lot, en lecture seule. |
| `.claude/agents/securite.md` | Contrôle la sécurité du dépôt, en lecture seule. |
| `.claude/agents/meteorologue.md` | Donne la météo actuelle d'une ville avec Open-Meteo. |

### Serveurs MCP

| Fichier | Rôle |
|---|---|
| `.mcp.json` | Serveur `playwright` (`@playwright/mcp`) : piloter un navigateur. |

### Réglages et hooks

| Fichier | Rôle |
|---|---|
| `.claude/settings.json` | Réglages partagés de Claude Code : `git push` demande confirmation, `rm -rf` et la lecture des `.env` sont refusés, branchement des hooks, son en fin de tour (macOS), worktrees créés depuis le commit courant (`worktree.baseRef: head`). |
| `.claude/hooks/lint-apres-modif.sh` | Lance ESLint sur chaque fichier modifié par l'agent, et lui renvoie les erreurs. |
| `.claude/hooks/tests-apres-modif.sh` | Lance les tests Vitest liés au fichier modifié, et renvoie les échecs. |

### Worktrees

| Fichier | Rôle |
|---|---|
| `.worktreeinclude` | Fichiers ignorés par git copiés dans chaque nouveau worktree (`.env`, `.env.local`). |

### Specs lues par les agents

| Fichier | Rôle |
|---|---|
| `INTENT.md` | Exigences du produit, à lire avant tout travail. |
| `lots.md` | Lots, critères d'acceptation et leurs décisions. |
| `DECISIONS.md` | Décisions techniques et de process (D-14 et suivantes). |
| `docs/decisions/` | Décisions d'architecture (ADR), avec le skill `decision-context`. |

### Contrôles automatiques

| Fichier | Rôle |
|---|---|
| `eslint.config.mjs` | Règles de couches et de présentation, lancées par `pnpm lint`. |
| `.github/workflows/ci.yml` | Lint, tests et build sur chaque PR et sur chaque push vers `dev` et `main`. |

## Fichiers ignorés par git

Ces fichiers restent sur le poste de chacun. Aucun n'est nécessaire pour travailler sur le projet.

| Motif | Exemples |
|---|---|
| `*.local.md` | `CLAUDE.local.md`, `AGENTS.local.md` : instructions personnelles |
| `.claude/worktrees/` | Worktrees créés par Claude Code, un par agent |
| `*.local.json` | `.claude/settings.local.json` : réglages et permissions personnels de Claude Code |

Pour savoir quels fichiers sont ignorés sur ton poste :

```bash
git status --ignored --short
```
