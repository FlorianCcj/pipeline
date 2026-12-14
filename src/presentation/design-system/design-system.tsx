import { Button } from "@/presentation/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/presentation/components/ui/card";
import { Input } from "@/presentation/components/ui/input";
import { Label } from "@/presentation/components/ui/label";
import { Textarea } from "@/presentation/components/ui/textarea";

import { ThemeToggle } from "./theme-toggle";

// Tokens declared in src/app/globals.css (:root and .dark).
export const COLOR_TOKENS = [
  { token: "background", role: "Fond (bureau)" },
  { token: "foreground", role: "Texte" },
  { token: "card", role: "Fiche" },
  { token: "primary", role: "Encre : actions" },
  { token: "primary-foreground", role: "Texte sur encre" },
  { token: "secondary", role: "Secondaire" },
  { token: "muted", role: "Fond discret" },
  { token: "muted-foreground", role: "Texte discret" },
  { token: "accent", role: "Survol" },
  { token: "destructive", role: "Marge : urgent" },
  { token: "border", role: "Bordure" },
  { token: "input", role: "Bordure de champ" },
  { token: "ring", role: "Focus" },
  { token: "rule", role: "Lignes de la fiche" },
] as const;

const RULED_PAPER = {
  backgroundImage:
    "linear-gradient(to right, transparent 38px, var(--destructive) 38px, var(--destructive) 39px, transparent 39px)," +
    "repeating-linear-gradient(to bottom, transparent 0 25px, var(--rule) 25px 26px)",
  // Lines start 30px down so each 26px text line sits on a rule.
  backgroundPosition: "0 0, 0 30px",
  backgroundRepeat: "no-repeat, repeat",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-border pt-8">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function DesignSystem() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-6 py-12">
      <header className="flex flex-col gap-4">
        <h1 className="text-4xl font-semibold">Design system Fiche</h1>
        <p className="max-w-[65ch] text-muted-foreground">
          Référence visuelle du thème installé : chaque élément lit les tokens de{" "}
          <code className="font-mono text-sm">src/app/globals.css</code>. Bascule entre clair et
          sombre pour vérifier les deux thèmes. Les contenus sont fictifs.
        </p>
        <ThemeToggle />
      </header>

      <Section title="Couleurs">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {COLOR_TOKENS.map(({ token, role }) => (
            <li key={token} className="flex flex-col gap-1.5 text-sm">
              <span
                className="h-12 rounded-sm border border-border"
                style={{ background: `var(--${token})` }}
              />
              <span className="font-bold">{role}</span>
              <code className="font-mono text-xs text-muted-foreground">--{token}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Typographie">
        <p className="font-heading text-4xl font-semibold">Camille Rousseau</p>
        <p className="font-heading text-2xl font-semibold">Prospects à relancer</p>
        <p className="max-w-[65ch]">
          Trois personnes attendent un appel cette semaine. Commence par celles dont la date est
          passée.
        </p>
        <p className="text-sm text-muted-foreground">Dernier entretien le 2 décembre</p>
        <p className="text-sm text-muted-foreground">
          Titres : Zilla Slab (<code className="font-mono">font-heading</code>). Texte : Atkinson
          Hyperlegible (<code className="font-mono">font-sans</code>).
        </p>
      </Section>

      <Section title="Boutons">
        <div className="flex flex-wrap gap-3">
          <Button>Ajouter un prospect</Button>
          <Button variant="outline">Planifier une relance</Button>
          <Button variant="secondary">Secondaire</Button>
          <Button variant="ghost">Discret</Button>
          <Button variant="link">Lien</Button>
          <Button variant="destructive">Supprimer</Button>
          <Button disabled>Enregistrer</Button>
        </div>
      </Section>

      <Section title="Champs">
        <div className="grid max-w-md gap-5">
          <div className="grid gap-2">
            <Label htmlFor="ds-nom">Nom</Label>
            <Input id="ds-nom" defaultValue="Rousseau" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ds-date">Date du prochain contact</Label>
            <Input id="ds-date" placeholder="jj/mm/aaaa" aria-invalid aria-describedby="ds-date-hint" />
            <p id="ds-date-hint" className="text-sm text-destructive">
              Indique une date pour clôturer l&apos;entretien.
            </p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ds-note">Note (zone de texte)</Label>
            <Textarea id="ds-note" defaultValue="Rappeler après la réunion de budget." />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ds-off">Champ désactivé</Label>
            <Input id="ds-off" disabled defaultValue="Atelier Vernet" />
          </div>
        </div>
      </Section>

      <Section title="Cartes">
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Carte shadcn</CardTitle>
              <CardDescription>Composant Card tel qu&apos;installé.</CardDescription>
            </CardHeader>
            <CardContent>Contenu de la carte.</CardContent>
            <CardFooter>
              <Button size="sm">Action</Button>
            </CardFooter>
          </Card>

          <article
            className="relative rounded-sm border border-border bg-card py-[34px] pr-5 pl-[52px] leading-[26px] text-card-foreground"
            style={RULED_PAPER}
          >
            <span className="absolute top-0 right-5 rounded-b-sm bg-primary px-3 pt-1 pb-1.5 text-xs leading-none font-bold text-primary-foreground">
              Proposition envoyée
            </span>
            <h3 className="text-xl leading-[26px] font-semibold">Camille Rousseau</h3>
            <p className="text-muted-foreground">
              Responsable des achats
              <br />
              Atelier Vernet
            </p>
            <dl className="my-[26px] grid grid-cols-[auto_1fr] gap-x-3.5 text-sm leading-[26px]">
              <dt className="text-muted-foreground">Relance</dt>
              <dd className="font-bold text-destructive">Mardi 15 décembre</dd>
              <dt className="text-muted-foreground">Mail</dt>
              <dd>camille.rousseau@exemple.fr</dd>
              <dt className="text-muted-foreground">Téléphone</dt>
              <dd>06 12 34 56 78</dd>
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button size="sm">Clôturer l&apos;entretien</Button>
              <Button size="sm" variant="outline">
                Ouvrir la fiche
              </Button>
            </div>
          </article>
        </div>
      </Section>
    </main>
  );
}
