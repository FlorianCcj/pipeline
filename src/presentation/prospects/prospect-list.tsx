import Link from "next/link";
import type { Prospect } from "@/service";
import { STAGE_LABELS } from "./stage-labels";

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
        <li key={prospect.id} className="flex items-baseline justify-between gap-4 border-b border-rule">
          <Link
            href={`/prospects/${prospect.id}`}
            className="flex-1 py-3 text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {prospectName(prospect)}
          </Link>
          <span className="text-sm text-muted-foreground">{STAGE_LABELS[prospect.stage]}</span>
        </li>
      ))}
    </ul>
  );
}
