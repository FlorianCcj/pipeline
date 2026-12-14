---
paths:
  - "src/app/**"
  - "src/presentation/**"
---

# Couche présentation

La présentation regroupe `src/app/` (routes) et `src/presentation/` (composants).

- Elle n'appelle que la couche service. Jamais `@/data`, ni un client de base, ni une requête directe.
- Une validation dans la présentation (formulaire) n'est qu'un confort pour l'utilisateur : elle ne remplace jamais celle du service et de la couche données (D-22).
- Les contrôles d'interface (bouton, champ, libellé, carte…) viennent du design system : `src/presentation/components/ui`. Pas de `<button>` ni d'`<input>` bruts en dehors de ce dossier. Si un composant manque, ajoute-le avec `pnpm dlx shadcn@latest add <nom>`, puis montre-le sur la page `/design`.
- Aucune couleur en dur : ni hex, `rgb()`, `hsl()` ou `oklch()`, ni classe Tailwind de palette (`bg-zinc-50`, `text-black`, `text-red-600`…). Utilise les tokens du thème (`bg-background`, `text-primary`, `border-input`, `text-destructive`, `bg-rule`…) ou `var(--token)`.
- Un besoin de couleur sans token correspondant se règle dans `src/app/globals.css` (`:root` et `.dark`) et sur la page `/design`, jamais dans le composant.

## Comment vérifier

- `pnpm lint` passe (et la CI le vérifie sur chaque PR) : ESLint refuse dans `src/app/` et `src/presentation/` tout import de `@/data`, de `@/config` ou d'un client de base, et toute lecture de `process.env`.
- Aucune couleur en dur hors du design system ; cette commande ne doit rien afficher :
  `grep -rnE "#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(|\b(bg|text|border|ring|fill|stroke)-(white|black|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3})\b" src/app src/presentation "--include=*.tsx" --exclude-dir=ui`
- Aucun contrôle brut hors du design system ; cette commande ne doit rien afficher :
  `grep -rnE "<(button|input|select|textarea)\b" src/app src/presentation "--include=*.tsx" --exclude-dir=ui`
- La page `/design` affiche tout nouveau composant ou token.
