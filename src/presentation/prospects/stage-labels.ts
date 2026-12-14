import type { Stage } from "@/service";

/** How each stage of the life cycle is written on screen (D-02). */
export const STAGE_LABELS: Record<Stage, string> = {
  nouveau: "Nouveau",
  contacte: "Contacté",
  "en-discussion": "En discussion",
  gagne: "Gagné",
  perdu: "Perdu",
};

export const STAGE_ORDER: Stage[] = ["nouveau", "contacte", "en-discussion", "gagne", "perdu"];

/** The stage named in the URL (`?etape=`), or null. */
export function stageFromParam(value: unknown): Stage | null {
  return STAGE_ORDER.includes(value as Stage) ? (value as Stage) : null;
}
