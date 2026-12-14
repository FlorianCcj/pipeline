"use client";

import { useActionState } from "react";
import { Field, FieldError } from "@/presentation/components/field";
import { Button } from "@/presentation/components/ui/button";
import { formatDate } from "./format-date";

export interface NextContactFormState {
  errors: { date?: string; form?: string };
  saved: boolean;
  revision: number;
}

type NextContactAction = (state: NextContactFormState, formData: FormData) => Promise<NextContactFormState>;

/** Shows the planned next contact and moves it to another date (lot 4). */
export function NextContactForm({
  date,
  initialState,
  action,
}: {
  date: string;
  initialState: NextContactFormState;
  action: NextContactAction;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-foreground">
        Prochain contact : <strong>{formatDate(date)}</strong>
      </p>
      <form action={formAction} noValidate className="flex flex-col gap-4">
        <FieldError id="next-contact-error" message={state.errors.form} />
        <div key={`${state.revision}-${date}`}>
          <Field id="next-contact-date" name="date" label="Nouvelle date" type="date" defaultValue={date} error={state.errors.date} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" name="intent" value="move" variant="outline" disabled={pending}>
            Changer la date
          </Button>
          <Button type="submit" name="intent" value="remove" variant="ghost" disabled={pending}>
            Supprimer le prochain contact
          </Button>
        </div>
      </form>
    </div>
  );
}
