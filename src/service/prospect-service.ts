import "server-only";
import type { Prospect, ProspectRepository } from "@/data";

export const LAST_NAME_REQUIRED = "Le nom est obligatoire.";
export const FIRST_NAME_INVALID = "Le prénom est invalide.";

export interface ProspectInput {
  lastName: string;
  firstName?: string;
}

export type ProspectErrors = { lastName?: string; firstName?: string };

export type AddProspectResult =
  | { ok: true; prospect: Prospect }
  | { ok: false; errors: ProspectErrors };

export function createProspectService(repository: ProspectRepository) {
  return {
    /** Adds a prospect. The last name is required; the first name is optional (D-13). */
    async add(input: ProspectInput): Promise<AddProspectResult> {
      // The input comes from an HTTP request: check it at run time, whatever its type says (D-22).
      const raw = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
      const errors: ProspectErrors = {};

      const lastName = typeof raw.lastName === "string" ? raw.lastName.trim() : "";
      if (!lastName) errors.lastName = LAST_NAME_REQUIRED;

      let firstName: string | null = null;
      if (typeof raw.firstName === "string") firstName = raw.firstName.trim() || null;
      else if (raw.firstName !== undefined && raw.firstName !== null) errors.firstName = FIRST_NAME_INVALID;

      if (errors.lastName || errors.firstName) {
        return { ok: false, errors };
      }

      return { ok: true, prospect: await repository.add({ lastName, firstName }) };
    },

    list(): Promise<Prospect[]> {
      return repository.list();
    },
  };
}

export type ProspectService = ReturnType<typeof createProspectService>;
