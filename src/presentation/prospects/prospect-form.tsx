"use client";

import { useActionState } from "react";
import { Button } from "@/presentation/components/ui/button";
import { Input } from "@/presentation/components/ui/input";
import { Label } from "@/presentation/components/ui/label";

export interface ProspectFormState {
  errors: { lastName?: string; firstName?: string };
  /** Values sent back on error, so the form keeps what was typed. */
  values: { lastName: string; firstName: string };
}

export const EMPTY_PROSPECT_FORM: ProspectFormState = {
  errors: {},
  values: { lastName: "", firstName: "" },
};

type ProspectFormAction = (
  state: ProspectFormState,
  formData: FormData,
) => Promise<ProspectFormState>;

export function ProspectForm({ action }: { action: ProspectFormAction }) {
  const [state, formAction, pending] = useActionState(action, EMPTY_PROSPECT_FORM);
  const lastNameError = state.errors.lastName;
  const firstNameError = state.errors.firstName;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="lastName">Nom</Label>
        <Input
          id="lastName"
          name="lastName"
          autoComplete="family-name"
          aria-required="true"
          aria-invalid={lastNameError ? true : undefined}
          aria-describedby={lastNameError ? "lastName-error" : undefined}
          defaultValue={state.values.lastName}
        />
        {lastNameError ? (
          <p id="lastName-error" className="text-sm text-destructive">
            {lastNameError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="firstName">Prénom (facultatif)</Label>
        <Input
          id="firstName"
          name="firstName"
          autoComplete="given-name"
          aria-invalid={firstNameError ? true : undefined}
          aria-describedby={firstNameError ? "firstName-error" : undefined}
          defaultValue={state.values.firstName}
        />
        {firstNameError ? (
          <p id="firstName-error" className="text-sm text-destructive">
            {firstNameError}
          </p>
        ) : null}
      </div>

      <div>
        <Button type="submit" disabled={pending}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
