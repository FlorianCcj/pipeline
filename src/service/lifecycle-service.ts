import "server-only";
import { PROSPECT_STAGES, type ContactRepository, type Prospect, type ProspectRepository, type Stage } from "@/domain";
import { PROSPECT_NOT_FOUND } from "./prospect-service";

export const STAGE_INVALID = "Étape inconnue.";
export const STAGE_CHANGE_REFUSED = "Ce passage d'étape n'est pas possible.";

/**
 * The life cycle (D-02, D-27): Nouveau → Contacté → En discussion → Gagné, and Perdu from any active
 * stage. Gagné and Perdu are final.
 */
const NEXT_STAGES: Record<Stage, Stage[]> = {
  nouveau: ["contacte", "perdu"],
  contacte: ["en-discussion", "perdu"],
  "en-discussion": ["gagne", "perdu"],
  gagne: [],
  perdu: [],
};

export function allowedStages(stage: Stage): Stage[] {
  return [...NEXT_STAGES[stage]];
}

/** A won or lost prospect is out of the follow-up. */
export function isFinal(stage: Stage): boolean {
  return stage === "gagne" || stage === "perdu";
}

export function isStage(value: unknown): value is Stage {
  return PROSPECT_STAGES.includes(value as Stage);
}

export type ChangeStageResult =
  | { ok: true; prospect: Prospect }
  | { ok: false; errors: { stage?: string; form?: string } };

interface Dependencies {
  prospects: ProspectRepository;
  contacts: ContactRepository;
}

export function createLifecycleService({ prospects, contacts }: Dependencies) {
  return {
    /** Moves the prospect along its life cycle. A final stage removes its next contact (lot 5). */
    async changeStage(prospectId: unknown, stage: unknown): Promise<ChangeStageResult> {
      if (!isStage(stage)) return { ok: false, errors: { stage: STAGE_INVALID } };
      if (typeof prospectId !== "string" || prospectId.trim() === "" || prospectId.length > 100) {
        return { ok: false, errors: { form: PROSPECT_NOT_FOUND } };
      }
      const current = await prospects.get(prospectId);
      if (!current) return { ok: false, errors: { form: PROSPECT_NOT_FOUND } };
      if (!NEXT_STAGES[current.stage].includes(stage)) return { ok: false, errors: { stage: STAGE_CHANGE_REFUSED } };

      // Stage first: if removing the event fails, « À contacter » still leaves out final prospects.
      const prospect = await prospects.setStage(prospectId, stage);
      if (!prospect) return { ok: false, errors: { form: PROSPECT_NOT_FOUND } };
      if (isFinal(stage)) await contacts.removePlannedContact(prospectId);
      return { ok: true, prospect };
    },

    /** The prospects at one stage, or all of them when the filter is not a stage. */
    async list(stage?: unknown): Promise<Prospect[]> {
      const all = await prospects.list();
      return isStage(stage) ? all.filter((prospect) => prospect.stage === stage) : all;
    },
  };
}

export type LifecycleService = ReturnType<typeof createLifecycleService>;
