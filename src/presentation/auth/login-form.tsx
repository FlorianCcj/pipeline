"use client";

import { useActionState } from "react";
import { Button } from "@/presentation/components/ui/button";
import { Input } from "@/presentation/components/ui/input";
import { Label } from "@/presentation/components/ui/label";

export interface LoginFormState {
  errors: { password?: string };
}

export const EMPTY_LOGIN_FORM: LoginFormState = { errors: {} };

type LoginFormAction = (state: LoginFormState, formData: FormData) => Promise<LoginFormState>;

export function LoginForm({ action }: { action: LoginFormAction }) {
  const [state, formAction, pending] = useActionState(action, EMPTY_LOGIN_FORM);
  const error = state.errors.password;

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Mot de passe</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          aria-required="true"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "password-error" : undefined}
          autoFocus
        />
        {error ? (
          <p id="password-error" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          Se connecter
        </Button>
      </div>
    </form>
  );
}
