import "server-only";
import type { Prospect, ProspectRepository } from "@/data";

export const LAST_NAME_REQUIRED = "Le nom est obligatoire.";

export interface ProspectInput {
  lastName: string;
  firstName?: string;
}

export type ProspectErrors = { lastName?: string };

export type AddProspectResult =
  | { ok: true; prospect: Prospect }
  | { ok: false; errors: ProspectErrors };

export function createProspectService(repository: ProspectRepository) {
  return {
    /** Adds a prospect. The last name is required; the first name is optional (D-13). */
    async add(input: ProspectInput): Promise<AddProspectResult> {
      const lastName = input.lastName.trim();
      const firstName = input.firstName?.trim() || null;

      if (!lastName) {
        return { ok: false, errors: { lastName: LAST_NAME_REQUIRED } };
      }

      return { ok: true, prospect: await repository.add({ lastName, firstName }) };
    },

    list(): Promise<Prospect[]> {
      return repository.list();
    },
  };
}

export type ProspectService = ReturnType<typeof createProspectService>;
