"use client";

import { useActionState } from "react";
import { Field, FieldError, TextareaField } from "@/presentation/components/field";
import { Button } from "@/presentation/components/ui/button";
import type { ExchangeFormState } from "./exchange-state";

export type { ExchangeFormState } from "./exchange-state";

type ExchangeAction = (state: ExchangeFormState, formData: FormData) => Promise<ExchangeFormState>;

/** Records an exchange with a prospect and plans the next contact (lot 4). */
export function ExchangeForm({ initialState, action }: { initialState: ExchangeFormState; action: ExchangeAction }) {
  const [state, formAction, pending] = useActionState(action, initialState);
  const { values, errors } = state;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FieldError id="exchange-error" message={errors.form} />
      <div key={state.revision} className="flex flex-col gap-5">
        <Field id="exchange-date" name="date" label="Date de l'échange" type="date" defaultValue={values.date} error={errors.date} />
        <TextareaField id="exchange-note" name="note" label="Note" defaultValue={values.note} error={errors.note} />
        <Field
          id="exchange-next"
          name="nextContactDate"
          label="Date du prochain contact"
          type="date"
          aria-required="true"
          defaultValue={values.nextContactDate}
          error={errors.nextContactDate}
        />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          Clôturer l&apos;échange
        </Button>
        {state.saved && !pending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Échange enregistré.
          </p>
        ) : null}
      </div>
    </form>
  );
}
