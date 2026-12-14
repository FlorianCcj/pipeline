"use server";

import { redirect } from "next/navigation";
import type { ProspectFormState } from "@/presentation/prospects/prospect-form";
import type { ProspectSheetFormState } from "@/presentation/prospects/prospect-sheet";
import { sheetValues } from "@/presentation/prospects/sheet-values";
import { prospectService } from "@/service";
import { requireAccess } from "../auth-actions";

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
