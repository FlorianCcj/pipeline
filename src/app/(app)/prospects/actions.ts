"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { emptyExchangeForm, type ExchangeFormState } from "@/presentation/contacts/exchange-state";
import type { NextContactFormState } from "@/presentation/contacts/next-contact-form";
import type { StageFormState } from "@/presentation/prospects/stage-control";
import type { ProspectFormState } from "@/presentation/prospects/prospect-form";
import type { ProspectSheetFormState } from "@/presentation/prospects/prospect-sheet";
import { sheetValues } from "@/presentation/prospects/sheet-values";
import { contactService, lifecycleService, prospectService, today } from "@/service";
import { requireAccess } from "@/app/auth-actions";

// Server Actions (D-17): run on the server. The service checks every input (D-22).

export async function addProspect(
  _previous: ProspectFormState,
  formData: FormData,
): Promise<ProspectFormState> {
  await requireAccess();
  const values = { lastName: text(formData, "lastName"), firstName: text(formData, "firstName") };
  const result = await prospectService.add(values);

  if (!result.ok) {
    return { errors: result.errors, values };
  }

  redirect("/prospects");
}

/** Saves the sheet of a prospect (lot 3). The id is bound on the server by the page. */
export async function updateProspect(
  id: string,
  previous: ProspectSheetFormState,
  formData: FormData,
): Promise<ProspectSheetFormState> {
  await requireAccess();
  const values = {
    lastName: text(formData, "lastName"),
    firstName: text(formData, "firstName"),
    birthDate: text(formData, "birthDate"),
    emails: texts(formData, "emails"),
    phones: texts(formData, "phones"),
  };
  const result = await prospectService.update(id, values);
  const revision = (Number(previous?.revision) || 0) + 1;

  if (!result.ok) {
    return { values, errors: result.errors, saved: false, revision };
  }
  return { values: sheetValues(result.prospect), errors: {}, saved: true, revision };
}

/** Erases the prospect and everything about it (lot 3). */
export async function deleteProspect(id: string): Promise<void> {
  await requireAccess();
  await prospectService.remove(id);
  redirect("/prospects");
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function texts(formData: FormData, name: string): string[] {
  return formData.getAll(name).map((value) => (typeof value === "string" ? value : ""));
}

/** Closes an exchange and plans the next contact (lot 4). */
export async function closeExchange(
  prospectId: string,
  previous: ExchangeFormState,
  formData: FormData,
): Promise<ExchangeFormState> {
  await requireAccess();
  const values = {
    date: text(formData, "date"),
    note: text(formData, "note"),
    nextContactDate: text(formData, "nextContactDate"),
  };
  const result = await contactService.closeExchange(prospectId, values);
  const revision = (Number(previous?.revision) || 0) + 1;

  if (!result.ok) {
    return { values, errors: result.errors, saved: false, revision };
  }
  refresh();
  return { ...emptyExchangeForm(today()), saved: true, revision };
}

/** Moves the next contact to another date (lot 4). */
export async function moveNextContact(
  prospectId: string,
  previous: NextContactFormState,
  formData: FormData,
): Promise<NextContactFormState> {
  await requireAccess();
  const result =
    formData.get("intent") === "remove"
      ? await contactService.removeNextContact(prospectId)
      : await contactService.moveNextContact(prospectId, text(formData, "date"));
  const revision = (Number(previous?.revision) || 0) + 1;

  if (!result.ok) {
    return { errors: result.errors, saved: false, revision };
  }
  refresh();
  return { errors: {}, saved: true, revision };
}

/** Moves the prospect along its life cycle (lot 5). */
export async function changeStage(
  prospectId: string,
  _previous: StageFormState,
  formData: FormData,
): Promise<StageFormState> {
  await requireAccess();
  const result = await lifecycleService.changeStage(prospectId, formData.get("stage"));
  if (!result.ok) return { errors: result.errors };
  refresh();
  return { errors: {} };
}
