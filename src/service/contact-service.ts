import "server-only";
import type { ContactRepository, Exchange, PlannedContact, Prospect, ProspectRepository } from "@/domain";
import { isCalendarDate } from "./clock";
import { isFinal } from "./lifecycle-service";
import { PROSPECT_NOT_FOUND } from "./prospect-service";

export const EXCHANGE_DATE_REQUIRED = "La date de l'échange est obligatoire.";
export const EXCHANGE_DATE_INVALID = "Date de l'échange invalide.";
export const EXCHANGE_DATE_IN_FUTURE = "La date de l'échange ne peut pas être dans le futur.";
export const NOTE_INVALID = "La note est invalide.";
/** Limit of a note (issue #11, D-30). */
export const NOTE_MAX_LENGTH = 5000;
export const NOTE_TOO_LONG = `La note ne doit pas dépasser ${NOTE_MAX_LENGTH} caractères.`;
export const NEXT_CONTACT_REQUIRED = "La date du prochain contact est obligatoire pour clôturer l'échange.";
export const NEXT_CONTACT_INVALID = "Date du prochain contact invalide.";
export const NEXT_CONTACT_IN_PAST = "Le prochain contact ne peut pas être dans le passé.";
export const NO_NEXT_CONTACT = "Aucun prochain contact n'est planifié.";
export const PROSPECT_CLOSED = "Ce prospect est gagné ou perdu : il n'est plus suivi.";
export const ACTIVE_NEEDS_NEXT_CONTACT = "Un prospect actif garde toujours un prochain contact : changez sa date.";

/** By field: `date`, `note`, `nextContactDate`, `form`. */
export type ContactErrors = Partial<Record<string, string>>;

export type CloseExchangeResult =
  | { ok: true; exchange: Exchange; plannedContact: PlannedContact }
  | { ok: false; errors: ContactErrors };

export type MoveNextContactResult = { ok: true; plannedContact: PlannedContact } | { ok: false; errors: ContactErrors };

/** A line of « À contacter ». */
export interface ContactToMake {
  prospect: Prospect;
  /** YYYY-MM-DD */
  date: string;
  /** Today or before. */
  due: boolean;
}

interface Dependencies {
  contacts: ContactRepository;
  prospects: ProspectRepository;
  /** Today's calendar date, YYYY-MM-DD. */
  today: () => string;
}

function record(input: unknown): Record<string, unknown> {
  return (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
}

const collator = new Intl.Collator("fr", { sensitivity: "base" });

export function createContactService({ contacts, prospects, today }: Dependencies) {
  async function findProspect(id: unknown): Promise<Prospect | null> {
    if (typeof id !== "string" || id.trim() === "" || id.length > 100) return null;
    return prospects.get(id);
  }

  /** A next contact date: required, a real date, today or later. */
  function checkNextContact(value: unknown): { date?: string; error?: string } {
    if (value === undefined || value === null || value === "") return { error: NEXT_CONTACT_REQUIRED };
    if (typeof value !== "string" || !isCalendarDate(value.trim())) return { error: NEXT_CONTACT_INVALID };
    const date = value.trim();
    return date < today() ? { error: NEXT_CONTACT_IN_PAST } : { date };
  }

  return {
    /**
     * Closes an exchange (lot 4). The next contact date is required (INTENT.md):
     * it plans the prospect's next contact, an event of the app's calendar.
     */
    async closeExchange(prospectId: unknown, input: unknown): Promise<CloseExchangeResult> {
      const prospect = await findProspect(prospectId);
      if (!prospect) return { ok: false, errors: { form: PROSPECT_NOT_FOUND } };
      if (isFinal(prospect.stage)) return { ok: false, errors: { form: PROSPECT_CLOSED } };
      const id = prospect.id;

      const raw = record(input);
      const errors: ContactErrors = {};

      const date = typeof raw.date === "string" ? raw.date.trim() : "";
      if (raw.date !== undefined && raw.date !== null && typeof raw.date !== "string") errors.date = EXCHANGE_DATE_INVALID;
      else if (!date) errors.date = EXCHANGE_DATE_REQUIRED;
      else if (!isCalendarDate(date)) errors.date = EXCHANGE_DATE_INVALID;
      else if (date > today()) errors.date = EXCHANGE_DATE_IN_FUTURE;

      let note = "";
      if (typeof raw.note === "string") note = raw.note.trim();
      else if (raw.note !== undefined && raw.note !== null) errors.note = NOTE_INVALID;
      if (note.length > NOTE_MAX_LENGTH) errors.note = NOTE_TOO_LONG;

      const next = checkNextContact(raw.nextContactDate);
      if (next.error) errors.nextContactDate = next.error;

      if (Object.keys(errors).length > 0 || !next.date) return { ok: false, errors };

      const closed = await contacts.closeExchange({ prospectId: id, date, note, nextContactDate: next.date });
      return { ok: true, ...closed };
    },

    /** Moves the prospect's next contact to another date (lot 4). */
    async moveNextContact(prospectId: unknown, date: unknown): Promise<MoveNextContactResult> {
      const prospect = await findProspect(prospectId);
      if (!prospect) return { ok: false, errors: { form: PROSPECT_NOT_FOUND } };
      if (isFinal(prospect.stage)) return { ok: false, errors: { form: PROSPECT_CLOSED } };

      const next = checkNextContact(date);
      if (next.error || !next.date) return { ok: false, errors: { date: next.error } };

      const plannedContact = await contacts.movePlannedContact(prospect.id, next.date);
      return plannedContact ? { ok: true, plannedContact } : { ok: false, errors: { form: NO_NEXT_CONTACT } };
    },

    /**
     * An active prospect always keeps its next contact (lot 5): only a won or lost one can lose it,
     * and changing its stage already does.
     */
    async removeNextContact(prospectId: unknown): Promise<{ ok: true } | { ok: false; errors: ContactErrors }> {
      const prospect = await findProspect(prospectId);
      if (!prospect) return { ok: false, errors: { form: PROSPECT_NOT_FOUND } };
      if (!isFinal(prospect.stage)) return { ok: false, errors: { form: ACTIVE_NEEDS_NEXT_CONTACT } };
      await contacts.removePlannedContact(prospect.id);
      return { ok: true };
    },

    /** The prospect's exchanges, newest first, and its next contact. */
    async history(prospectId: unknown): Promise<{ exchanges: Exchange[]; nextContact: PlannedContact | null }> {
      const prospect = await findProspect(prospectId);
      if (!prospect) return { exchanges: [], nextContact: null };
      const [exchanges, nextContact] = await Promise.all([
        contacts.listExchanges(prospect.id),
        contacts.getPlannedContact(prospect.id),
      ]);
      return { exchanges, nextContact };
    },

    /** « À contacter »: every planned contact, soonest first, so the due ones come at the top. */
    async toContact(): Promise<ContactToMake[]> {
      const [planned, all] = await Promise.all([contacts.listPlannedContacts(), prospects.list()]);
      const byId = new Map(all.map((prospect) => [prospect.id, prospect]));
      const day = today();
      return planned
        .flatMap((contact) => {
          const prospect = byId.get(contact.prospectId);
          // A won or lost prospect is out of the follow-up, even if its event was left behind.
          return prospect && !isFinal(prospect.stage) ? [{ prospect, date: contact.date, due: contact.date <= day }] : [];
        })
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            collator.compare(a.prospect.lastName, b.prospect.lastName) ||
            collator.compare(a.prospect.firstName ?? "", b.prospect.firstName ?? ""),
        );
    },
  };
}

export type ContactService = ReturnType<typeof createContactService>;
