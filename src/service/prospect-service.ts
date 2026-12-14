import "server-only";
import type { Prospect, ProspectChanges, ProspectDetails, ProspectRepository } from "@/domain";
import { isCalendarDate, todayIn } from "./clock";

export const LAST_NAME_REQUIRED = "Le nom est obligatoire.";
export const FIRST_NAME_INVALID = "Le prénom est invalide.";
export const BIRTH_DATE_INVALID = "Date de naissance invalide.";
export const BIRTH_DATE_IN_FUTURE = "La date de naissance ne peut pas être dans le futur.";
export const EMAIL_INVALID = "Adresse mail invalide.";
export const EMAILS_INVALID = "Liste d'adresses mail invalide.";
export const PHONE_INVALID = "Numéro de téléphone invalide.";
export const PHONES_INVALID = "Liste de numéros de téléphone invalide.";
export const PROSPECT_NOT_FOUND = "Ce prospect n'existe pas.";

/**
 * Limits of what a prospect holds (issue #11, D-30): the Server Actions are HTTP entry points, so no text
 * is unbounded. Fixed in code: they are business rules, not deployment settings.
 */
export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
export const PHONE_MAX_LENGTH = 30;
export const LINES_MAX = 10;
export const LAST_NAME_TOO_LONG = `Le nom ne doit pas dépasser ${NAME_MAX_LENGTH} caractères.`;
export const FIRST_NAME_TOO_LONG = `Le prénom ne doit pas dépasser ${NAME_MAX_LENGTH} caractères.`;
export const EMAILS_TOO_MANY = `${LINES_MAX} adresses mail au plus.`;
export const PHONES_TOO_MANY = `${LINES_MAX} numéros de téléphone au plus.`;

export interface ProspectInput {
  lastName: string;
  firstName?: string;
}

export type ProspectErrors = { lastName?: string; firstName?: string };

export type AddProspectResult =
  | { ok: true; prospect: Prospect }
  | { ok: false; errors: ProspectErrors };

/** What the sheet form sends. Every value is checked at run time (D-22). */
export interface ProspectSheetInput {
  lastName: string;
  firstName?: string;
  /** YYYY-MM-DD, or empty. */
  birthDate?: string;
  emails?: string[];
  phones?: string[];
}

/** Error messages by field: `lastName`, `birthDate`, `emails.1` (second line), `form`… */
export type ProspectSheetErrors = Partial<Record<string, string>>;

export type UpdateProspectResult =
  | { ok: true; prospect: ProspectDetails }
  | { ok: false; errors: ProspectSheetErrors };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 .()-]+$/;

function record(input: unknown): Record<string, unknown> {
  return (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
}

function validId(id: unknown): id is string {
  return typeof id === "string" && id.trim() !== "" && id.length <= 100;
}

function isEmail(value: string): boolean {
  return value.length <= EMAIL_MAX_LENGTH && EMAIL.test(value);
}

function isPhone(value: string): boolean {
  if (value.length > PHONE_MAX_LENGTH) return false;
  const digits = value.replace(/\D/g, "").length;
  return PHONE.test(value) && digits >= 6 && digits <= 15;
}

/** Checks the names; shared by add and update. */
function checkNames(raw: Record<string, unknown>, errors: ProspectSheetErrors) {
  const lastName = typeof raw.lastName === "string" ? raw.lastName.trim() : "";
  if (!lastName) errors.lastName = LAST_NAME_REQUIRED;
  else if (lastName.length > NAME_MAX_LENGTH) errors.lastName = LAST_NAME_TOO_LONG;

  let firstName: string | null = null;
  if (typeof raw.firstName === "string") firstName = raw.firstName.trim() || null;
  else if (raw.firstName !== undefined && raw.firstName !== null) errors.firstName = FIRST_NAME_INVALID;
  if (firstName && firstName.length > NAME_MAX_LENGTH) errors.firstName = FIRST_NAME_TOO_LONG;

  return { lastName, firstName };
}

/** Trims each line, drops the empty ones, and reports a wrong line by its position in the input. */
function checkList(
  value: unknown,
  field: "emails" | "phones",
  isValid: (line: string) => boolean,
  errors: ProspectSheetErrors,
): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    errors[field] = field === "emails" ? EMAILS_INVALID : PHONES_INVALID;
    return [];
  }
  if (value.length > LINES_MAX) {
    errors[field] = field === "emails" ? EMAILS_TOO_MANY : PHONES_TOO_MANY;
    return [];
  }
  const lines: string[] = [];
  value.forEach((line, index) => {
    const text = typeof line === "string" ? line.trim() : null;
    if (text === "") return;
    if (text === null || !isValid(text)) {
      errors[`${field}.${index}`] = field === "emails" ? EMAIL_INVALID : PHONE_INVALID;
      return;
    }
    lines.push(text);
  });
  return lines;
}

interface Options {
  /** Today's calendar date, YYYY-MM-DD (see clock.ts). */
  today?: () => string;
}

export function createProspectService(
  repository: ProspectRepository,
  { today = () => todayIn("Europe/Paris", new Date()) }: Options = {},
) {
  return {
    /** Adds a prospect. The last name is required; the first name is optional (D-13). */
    async add(input: ProspectInput): Promise<AddProspectResult> {
      // The input comes from an HTTP request: check it at run time, whatever its type says (D-22).
      const errors: ProspectErrors = {};
      const names = checkNames(record(input), errors);
      if (errors.lastName || errors.firstName) {
        return { ok: false, errors };
      }
      return { ok: true, prospect: await repository.add(names) };
    },

    list(): Promise<Prospect[]> {
      return repository.list();
    },

    /** The whole sheet, or null when the id matches no prospect. */
    async get(id: unknown): Promise<ProspectDetails | null> {
      return validId(id) ? repository.get(id) : null;
    },

    /** Replaces the sheet: names, birth date (not in the future), emails and phones (lot 3). */
    async update(id: unknown, input: unknown): Promise<UpdateProspectResult> {
      if (!validId(id)) return { ok: false, errors: { form: PROSPECT_NOT_FOUND } };

      const raw = record(input);
      const errors: ProspectSheetErrors = {};
      const names = checkNames(raw, errors);

      let birthDate: string | null = null;
      if (typeof raw.birthDate === "string" && raw.birthDate.trim() !== "") {
        birthDate = raw.birthDate.trim();
        if (!isCalendarDate(birthDate)) errors.birthDate = BIRTH_DATE_INVALID;
        else if (birthDate > today()) errors.birthDate = BIRTH_DATE_IN_FUTURE;
      } else if (raw.birthDate !== undefined && raw.birthDate !== null && raw.birthDate !== "") {
        errors.birthDate = BIRTH_DATE_INVALID;
      }

      const emails = checkList(raw.emails, "emails", isEmail, errors);
      const phones = checkList(raw.phones, "phones", isPhone, errors);

      if (Object.keys(errors).length > 0) return { ok: false, errors };

      const changes: ProspectChanges = { ...names, birthDate, emails, phones };
      const prospect = await repository.update(id, changes);
      return prospect ? { ok: true, prospect } : { ok: false, errors: { form: PROSPECT_NOT_FOUND } };
    },

    /** Erases the prospect and everything about it (lot 3, GDPR). False when it did not exist. */
    async remove(id: unknown): Promise<boolean> {
      return validId(id) ? repository.remove(id) : false;
    },
  };
}
