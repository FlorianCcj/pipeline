"use client";

import { useActionState } from "react";
import { FieldError } from "@/presentation/components/field";
import { Button } from "@/presentation/components/ui/button";
import type { Stage } from "@/service";
import { STAGE_LABELS } from "./stage-labels";

export interface StageFormState {
  errors: { stage?: string; form?: string };
}

type StageAction = (state: StageFormState, formData: FormData) => Promise<StageFormState>;

function buttonLabel(stage: Stage): string {
  if (stage === "perdu") return "Marquer comme perdu";
  if (stage === "gagne") return "Marquer comme gagné";
  return `Passer à « ${STAGE_LABELS[stage]} »`;
}

/** The prospect's stage, and the buttons to move it on (lot 5). */
export function StageControl({
  stage,
  allowed,
  initialState,
  action,
}: {
  stage: Stage;
  allowed: Stage[];
  initialState: StageFormState;
  action: StageAction;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-foreground">
        Étape : <strong>{STAGE_LABELS[stage]}</strong>
      </p>
      {allowed.length === 0 ? (
        <p className="text-muted-foreground">Ce prospect est sorti du suivi : il n&apos;a plus de prochain contact.</p>
      ) : (
        <form action={formAction} className="flex flex-wrap gap-2">
          {allowed.map((next) => (
            <Button
              key={next}
              type="submit"
              name="stage"
              value={next}
              disabled={pending}
              variant={next === "perdu" ? "destructive" : next === "gagne" ? "default" : "outline"}
            >
              {buttonLabel(next)}
            </Button>
          ))}
        </form>
      )}
      <FieldError id="stage-error" message={state.errors.stage ?? state.errors.form} />
    </div>
  );
}
