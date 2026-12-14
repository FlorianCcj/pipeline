"use server";

import { redirect } from "next/navigation";
import type { ProspectFormState } from "@/presentation/prospects/prospect-form";
import { prospectService } from "@/service";
import { requireAccess } from "../auth-actions";

// Server Action (D-17): runs on the server, called by the add form.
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

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
