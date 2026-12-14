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

- `pnpm lint` passe (et la CI le vérifie sur chaque PR). Dans `src/app/` et `src/presentation/` (hors `src/presentation/components/ui/`), ESLint refuse :
  - tout import de `@/data`, de `@/domain`, de `@/config` ou d'un client de base, et toute lecture de `process.env` ;
  - une couleur en dur dans une chaîne ou un gabarit (hex, `rgb()`, `hsl()`, `oklch()`, classe de palette Tailwind) ;
  - une balise brute `<button>`, `<input>`, `<select>` ou `<textarea>` (D-32).
- La page `/design` affiche tout nouveau composant ou token.
