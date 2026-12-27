---
name: git-conventional
description: Écrit et vérifie les messages de commit au format Conventional Commits. À utiliser avant chaque commit, ou quand on demande un message de commit.
---

# git-conventional · des commits lisibles

## Le format

```
<type>(<portée>): <description>

[corps, facultatif]

[pied, facultatif : BREAKING CHANGE: …]
```

## Les types

| Type | Pour |
|---|---|
| `feat` | une fonctionnalité |
| `fix` | une correction de bug |
| `docs` | la documentation seule |
| `style` | la mise en forme, sans changer le comportement |
| `refactor` | une réécriture, sans changer le comportement |
| `perf` | une amélioration de performance |
| `test` | des tests ajoutés ou modifiés |
| `build` | le build ou les dépendances |
| `ci` | la configuration de la CI |
| `chore` | la maintenance, l'outillage |
| `revert` | l'annulation d'un commit |

## Les règles

- Le type est l'un de ceux du tableau.
- Le message est en anglais.
- La portée est en minuscules : lettres, chiffres, tirets. Prends le nom d'une couche ou d'un sujet du projet (`auth`, `data`, `service`, `ui`, `claude`, `adr`…), ou `lot-N` pour un lot (skill `lot`).
- La description commence par une minuscule, à l'impératif (« add », « fix »), sans point final, 100 caractères au plus.
- Un changement qui casse la compatibilité : `!` après le type (`feat!:`) et un pied `BREAKING CHANGE:` qui dit quoi faire.
- Un commit = un changement. Deux changements sans rapport : deux commits.

## Exemples

```
feat(lot-4): record exchanges and plan the next contact
fix(auth): limit login attempts
chore(deps): update next
```

Refusés : `Add the page` (pas de type), `feat add the page` (pas de deux-points), `feat(UI): add the page` (portée en majuscules), `feat(ui): Add the page.` (majuscule et point final).
