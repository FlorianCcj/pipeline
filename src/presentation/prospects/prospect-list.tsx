import type { Prospect } from "@/service";

export function prospectName(prospect: Pick<Prospect, "lastName" | "firstName">): string {
  return [prospect.lastName, prospect.firstName].filter(Boolean).join(" ");
}

export function ProspectList({ prospects }: { prospects: Prospect[] }) {
  if (prospects.length === 0) {
    return <p className="text-muted-foreground">Aucun prospect pour l&apos;instant.</p>;
  }

  return (
    <ul className="flex flex-col border-t border-rule">
      {prospects.map((prospect) => (
        <li key={prospect.id} className="border-b border-rule py-3 text-foreground">
          {prospectName(prospect)}
        </li>
      ))}
    </ul>
  );
}
