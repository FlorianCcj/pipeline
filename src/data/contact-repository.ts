import "server-only";
import type { Client } from "@libsql/client";

/** A contact with a prospect, closed with the date of the next one (lot 4). */
export interface Exchange {
  id: string;
  prospectId: string;
  /** YYYY-MM-DD */
  date: string;
  note: string;
  /** YYYY-MM-DD */
  nextContactDate: string;
}

export type NewExchange = Omit<Exchange, "id">;

/** The next contact of a prospect: an event of the app's calendar. At most one per prospect. */
export interface PlannedContact {
  id: string;
  prospectId: string;
  /** YYYY-MM-DD */
  date: string;
}

export interface ContactRepository {
  /** Records the exchange and plans the next contact: moves the prospect's event, or creates it. */
  closeExchange(exchange: NewExchange): Promise<{ exchange: Exchange; plannedContact: PlannedContact }>;
  /** Newest first. */
  listExchanges(prospectId: string): Promise<Exchange[]>;
  getPlannedContact(prospectId: string): Promise<PlannedContact | null>;
  /** Null when the prospect has no planned contact. */
  movePlannedContact(prospectId: string, date: string): Promise<PlannedContact | null>;
  /** Every planned contact, soonest first. */
  listPlannedContacts(): Promise<PlannedContact[]>;
  /** False when the prospect had no planned contact. */
  removePlannedContact(prospectId: string): Promise<boolean>;
}

/** Thrown when a repository is asked to write data that does not fit the database (D-22). */
export class InvalidContactError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidContactError";
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function checkId(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new InvalidContactError(`${field} must be a non-empty string`);
  return value;
}

function checkDate(value: unknown, field: string): string {
  if (typeof value !== "string" || !DATE.test(value)) throw new InvalidContactError(`${field} must be YYYY-MM-DD`);
  return value;
}

/** Integrity check before any write; returns only the known fields. */
function checkExchange(input: unknown): NewExchange {
  const value = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  if (typeof value.note !== "string") throw new InvalidContactError("note must be a string");
  // Integrity bound, wider than the business limit of the service (D-22, D-30).
  if (value.note.length > 20_000) throw new InvalidContactError("note must have at most 20000 characters");
  return {
    prospectId: checkId(value.prospectId, "prospectId"),
    date: checkDate(value.date, "date"),
    note: value.note,
    nextContactDate: checkDate(value.nextContactDate, "nextContactDate"),
  };
}

const byDate = (a: PlannedContact, b: PlannedContact) => a.date.localeCompare(b.date);

function toExchange(row: Record<string, unknown>): Exchange {
  return {
    id: String(row.id),
    prospectId: String(row.prospect_id),
    date: String(row.date),
    note: String(row.note),
    nextContactDate: String(row.next_contact_date),
  };
}

function toPlannedContact(row: Record<string, unknown>): PlannedContact {
  return { id: String(row.id), prospectId: String(row.prospect_id), date: String(row.date) };
}

export function createSqlContactRepository(getClient: () => Promise<Client>): ContactRepository {
  async function getPlannedContact(prospectId: string): Promise<PlannedContact | null> {
    const client = await getClient();
    const { rows } = await client.execute({
      sql: "SELECT id, prospect_id, date FROM contact_events WHERE prospect_id = ?",
      args: [String(prospectId)],
    });
    return rows[0] ? toPlannedContact(rows[0]) : null;
  }

  return {
    async closeExchange(input) {
      const exchange: Exchange = { id: crypto.randomUUID(), ...checkExchange(input) };
      const now = new Date().toISOString();
      const client = await getClient();
      // One transaction: the exchange is never recorded without its next contact.
      const results = await client.batch(
        [
          {
            sql: `INSERT INTO exchanges (id, prospect_id, date, note, next_contact_date, created_at)
                  VALUES (?, ?, ?, ?, ?, ?)`,
            args: [exchange.id, exchange.prospectId, exchange.date, exchange.note, exchange.nextContactDate, now],
          },
          {
            sql: `INSERT INTO contact_events (id, prospect_id, date, updated_at) VALUES (?, ?, ?, ?)
                  ON CONFLICT (prospect_id) DO UPDATE SET date = excluded.date, updated_at = excluded.updated_at`,
            args: [crypto.randomUUID(), exchange.prospectId, exchange.nextContactDate, now],
          },
          { sql: "SELECT id, prospect_id, date FROM contact_events WHERE prospect_id = ?", args: [exchange.prospectId] },
        ],
        "write",
      );
      return { exchange, plannedContact: toPlannedContact(results[2].rows[0]) };
    },

    async listExchanges(prospectId) {
      const client = await getClient();
      const { rows } = await client.execute({
        sql: `SELECT id, prospect_id, date, note, next_contact_date FROM exchanges
              WHERE prospect_id = ? ORDER BY date DESC, created_at DESC`,
        args: [String(prospectId)],
      });
      return rows.map(toExchange);
    },

    getPlannedContact,

    async movePlannedContact(prospectId, input) {
      const date = checkDate(input, "date");
      const client = await getClient();
      const { rowsAffected } = await client.execute({
        sql: "UPDATE contact_events SET date = ?, updated_at = ? WHERE prospect_id = ?",
        args: [date, new Date().toISOString(), String(prospectId)],
      });
      return rowsAffected > 0 ? getPlannedContact(prospectId) : null;
    },

    async listPlannedContacts() {
      const client = await getClient();
      const { rows } = await client.execute("SELECT id, prospect_id, date FROM contact_events ORDER BY date");
      return rows.map(toPlannedContact);
    },

    async removePlannedContact(prospectId) {
      const client = await getClient();
      const { rowsAffected } = await client.execute({
        sql: "DELETE FROM contact_events WHERE prospect_id = ?",
        args: [String(prospectId)],
      });
      return rowsAffected > 0;
    },
  };
}

/** In-memory implementation, for tests that must not touch a real database. */
export function createInMemoryContactRepository(): ContactRepository {
  const exchanges: Exchange[] = [];
  const events = new Map<string, PlannedContact>();

  return {
    async closeExchange(input) {
      const exchange: Exchange = { id: crypto.randomUUID(), ...checkExchange(input) };
      exchanges.unshift(exchange);
      const current = events.get(exchange.prospectId);
      const plannedContact = {
        id: current?.id ?? crypto.randomUUID(),
        prospectId: exchange.prospectId,
        date: exchange.nextContactDate,
      };
      events.set(exchange.prospectId, plannedContact);
      return { exchange: { ...exchange }, plannedContact: { ...plannedContact } };
    },

    async listExchanges(prospectId) {
      return exchanges
        .filter((exchange) => exchange.prospectId === prospectId)
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((exchange) => ({ ...exchange }));
    },

    async getPlannedContact(prospectId) {
      const event = events.get(prospectId);
      return event ? { ...event } : null;
    },

    async movePlannedContact(prospectId, input) {
      const date = checkDate(input, "date");
      const event = events.get(prospectId);
      if (!event) return null;
      event.date = date;
      return { ...event };
    },

    async listPlannedContacts() {
      return [...events.values()].sort(byDate).map((event) => ({ ...event }));
    },

    async removePlannedContact(prospectId) {
      return events.delete(prospectId);
    },
  };
}
