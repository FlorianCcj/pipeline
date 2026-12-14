import Link from "next/link";
import { buttonVariants } from "@/presentation/components/ui/button";
import type { Stage } from "@/service";
import { STAGE_LABELS, STAGE_ORDER } from "./stage-labels";

/** Filters the list of prospects by stage, through the `etape` URL parameter (lot 5). */
export function StageFilter({ current }: { current: Stage | null }) {
  const options: Array<{ stage: Stage | null; label: string; href: string }> = [
    { stage: null, label: "Toutes", href: "/prospects" },
    ...STAGE_ORDER.map((stage) => ({ stage, label: STAGE_LABELS[stage], href: `/prospects?etape=${stage}` })),
  ];

  return (
    <nav aria-label="Filtrer par étape" className="flex flex-wrap gap-1">
      {options.map(({ stage, label, href }) => {
        const active = stage === current;
        return (
          <Link
            key={label}
            href={href}
            aria-current={active ? "page" : undefined}
            className={buttonVariants({ variant: active ? "secondary" : "ghost", size: "sm" })}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
