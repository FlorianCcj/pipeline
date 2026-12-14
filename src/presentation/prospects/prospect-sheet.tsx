"use client";

import { useActionState, useId, useState } from "react";
import { Button } from "@/presentation/components/ui/button";
import { Input } from "@/presentation/components/ui/input";
import { Label } from "@/presentation/components/ui/label";

export interface ProspectSheetValues {
  lastName: string;
  firstName: string;
  /** YYYY-MM-DD, or empty. */
  birthDate: string;
  emails: string[];
  phones: string[];
}

export interface ProspectSheetFormState {
  values: ProspectSheetValues;
  /** By field: `lastName`, `birthDate`, `emails.1` (second line), `form`… */
  errors: Partial<Record<string, string>>;
  saved: boolean;
  /** Changes on every answer of the server, so the fields start again from its values. */
  revision: number;
}

type ProspectSheetAction = (state: ProspectSheetFormState, formData: FormData) => Promise<ProspectSheetFormState>;

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

interface FieldProps extends React.ComponentProps<typeof Input> {
  id: string;
  label: string;
  error?: string;
}

function Field({ id, label, error, ...input }: FieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...input}
      />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

interface Row {
  key: number;
  value: string;
}

/** A list of lines (emails or phones) that can grow and shrink. */
function LineList({
  name,
  label,
  noun,
  addLabel,
  type,
  autoComplete,
  initial,
  errors,
}: {
  name: "emails" | "phones";
  label: string;
  noun: string;
  addLabel: string;
  type: string;
  autoComplete: string;
  initial: string[];
  errors: ProspectSheetFormState["errors"];
}) {
  const prefix = useId();
  const [rows, setRows] = useState<Row[]>(() => initial.map((value, key) => ({ key, value })));
  const [nextKey, setNextKey] = useState(initial.length);

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 font-heading text-lg text-foreground">{label}s</legend>
      {errors[name] ? <FieldError id={`${prefix}-${name}-error`} message={errors[name]} /> : null}
      {rows.map((row, index) => {
        const id = `${prefix}-${name}-${row.key}`;
        const error = errors[`${name}.${index}`];
        return (
          <div key={row.key} className="flex items-end gap-2">
            <div className="flex-1">
              <Field
                id={id}
                label={`${label} ${index + 1}`}
                name={name}
                type={type}
                autoComplete={autoComplete}
                defaultValue={row.value}
                error={error}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              aria-label={`Retirer le ${noun} ${index + 1}`}
              className={error ? "mb-7" : undefined}
              onClick={() => setRows(rows.filter((other) => other.key !== row.key))}
            >
              Retirer
            </Button>
          </div>
        );
      })}
      <div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setRows([...rows, { key: nextKey, value: "" }]);
            setNextKey(nextKey + 1);
          }}
        >
          {addLabel}
        </Button>
      </div>
    </fieldset>
  );
}

function SheetFields({ state }: { state: ProspectSheetFormState }) {
  const { values, errors } = state;
  return (
    <>
      <Field
        id="lastName"
        name="lastName"
        label="Nom"
        autoComplete="family-name"
        aria-required="true"
        defaultValue={values.lastName}
        error={errors.lastName}
      />
      <Field
        id="firstName"
        name="firstName"
        label="Prénom (facultatif)"
        autoComplete="given-name"
        defaultValue={values.firstName}
        error={errors.firstName}
      />
      <Field
        id="birthDate"
        name="birthDate"
        label="Date de naissance"
        type="date"
        autoComplete="bday"
        defaultValue={values.birthDate}
        error={errors.birthDate}
      />
      <LineList
        name="emails"
        label="Mail"
        noun="mail"
        addLabel="Ajouter un mail"
        type="email"
        autoComplete="email"
        initial={values.emails}
        errors={errors}
      />
      <LineList
        name="phones"
        label="Téléphone"
        noun="téléphone"
        addLabel="Ajouter un téléphone"
        type="tel"
        autoComplete="tel"
        initial={values.phones}
        errors={errors}
      />
    </>
  );
}

/** The sheet of a prospect (lot 3): names, birth date, emails and phones. */
export function ProspectSheetForm({
  initialState,
  action,
}: {
  initialState: ProspectSheetFormState;
  action: ProspectSheetAction;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    // noValidate: the server checks and explains every value (D-22).
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FieldError id="sheet-error" message={state.errors.form} />
      <SheetFields key={state.revision} state={state} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          Enregistrer
        </Button>
        {state.saved && !pending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Fiche enregistrée.
          </p>
        ) : null}
      </div>
    </form>
  );
}

/** Erases the prospect and everything about it, after a confirmation (lot 3, GDPR). */
export function DeleteProspectButton({ action }: { action: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <div>
        <Button type="button" variant="destructive" onClick={() => setConfirming(true)}>
          Effacer le prospect
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="text-sm text-destructive">
        Le prospect et tout ce qui le concerne seront effacés définitivement.
      </p>
      <div className="flex gap-2">
        <Button type="submit" variant="destructive">
          Confirmer l&apos;effacement
        </Button>
        <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
          Annuler
        </Button>
      </div>
    </form>
  );
}
