"use client";

import { useActionState } from "react";
import { Button } from "@/presentation/components/ui/button";
import { Input } from "@/presentation/components/ui/input";
import { Label } from "@/presentation/components/ui/label";

export interface ChangePasswordFormState {
  errors: { newPassword?: string; confirmation?: string; form?: string };
}

export const EMPTY_CHANGE_PASSWORD_FORM: ChangePasswordFormState = { errors: {} };

type ChangePasswordAction = (
  state: ChangePasswordFormState,
  formData: FormData,
) => Promise<ChangePasswordFormState>;

function PasswordField({ id, label, error }: { id: string; label: string; error?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        type="password"
        autoComplete="new-password"
        aria-required="true"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ChangePasswordForm({ action }: { action: ChangePasswordAction }) {
  const [state, formAction, pending] = useActionState(action, EMPTY_CHANGE_PASSWORD_FORM);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {state.errors.form ? <p className="text-sm text-destructive">{state.errors.form}</p> : null}
      <PasswordField id="newPassword" label="Nouveau mot de passe" error={state.errors.newPassword} />
      <PasswordField id="confirmation" label="Confirmation" error={state.errors.confirmation} />
      <div>
        <Button type="submit" disabled={pending}>
          Changer le mot de passe
        </Button>
      </div>
    </form>
  );
}
