import "server-only";
import type { Client, InStatement } from "@libsql/client";

/** The stages of the life cycle, as stored (D-02). The rules between them live in the service. */
export const PROSPECT_STAGES = ["nouveau", "contacte", "en-discussion", "gagne", "perdu"] as const;
export type Stage = (typeof PROSPECT_STAGES)[number];

export interface Prospect {
  id: string;
  lastName: string;
  firstName: string | null;
  stage: Stage;
}

/** A new prospect always starts at the « nouveau » stage. */
export type NewProspect = Pick<Prospect, "lastName" | "firstName">;

/** The whole sheet of a prospect (lot 3). */
export interface ProspectDetails extends Prospect {
  /** Calendar date, YYYY-MM-DD. */
  birthDate: string | null;
  emails: string[];
  phones: string[];
}

/** What the sheet changes: everything but the id and the stage. */
export type ProspectChanges = Omit<ProspectDetails, "id" | "stage">;

/** Thrown when a repository is asked to write data that does not fit the database. */
export class InvalidProspectError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidProspectError";
  }
}

function record(input: unknown): Record<string, unknown> {
  return (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
}

/** Integrity bounds, wider than the business limits of the service (D-22, D-30). */
const TEXT_MAX_LENGTH = 1000;
const LIST_MAX_ITEMS = 50;

function checkLength(value: string, field: string): string {
  if (value.length > TEXT_MAX_LENGTH) {
    throw new InvalidProspectError(`${field} must have at most ${TEXT_MAX_LENGTH} characters`);
  }
  return value;
}

function checkLastName(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new InvalidProspectError("lastName must be a non-empty string");
  }
  return checkLength(value, "lastName");
}

function checkOptionalText(value: unknown, field: string): string | null {
  if (value !== null && typeof value !== "string") {
    throw new InvalidProspectError(`${field} must be a string or null`);
  }
  return value === null ? null : checkLength(value, field);
}

function checkTextList(value: unknown, field: string): string[] {
  if (
    !Array.isArray(value) ||
    value.length > LIST_MAX_ITEMS ||
    value.some((item) => typeof item !== "string" || item.trim() === "" || item.length > TEXT_MAX_LENGTH)
  ) {
    throw new InvalidProspectError(
      `${field} must be a list of at most ${LIST_MAX_ITEMS} non-empty strings of at most ${TEXT_MAX_LENGTH} characters`,
    );
  }
  return [...value];
}

/**
 * Integrity checks before any write (D-22): the repository trusts no caller, not even the service.
 * They return only the known fields, so unexpected ones are never written.
 */
function checkNewProspect(input: unknown): NewProspect {
  const { lastName, firstName } = record(input);
  return { lastName: checkLastName(lastName), firstName: checkOptionalText(firstName, "firstName") };
}

function checkStage(value: unknown): Stage {
  if (!PROSPECT_STAGES.includes(value as Stage)) {
    throw new InvalidProspectError(`stage must be one of ${PROSPECT_STAGES.join(", ")}`);
  }
  return value as Stage;
}

function toStage(value: unknown): Stage {
  return PROSPECT_STAGES.includes(value as Stage) ? (value as Stage) : "nouveau";
}

function checkChanges(input: unknown): ProspectChanges {
  const value = record(input);
  const birthDate = checkOptionalText(value.birthDate, "birthDate");
  if (birthDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    throw new InvalidProspectError("birthDate must be YYYY-MM-DD or null");
  }
  return {
    ...checkNewProspect(value),
    birthDate,
    emails: checkTextList(value.emails, "emails"),
    phones: checkTextList(value.phones, "phones"),
  };
}

export interface ProspectRepository {
  add(prospect: NewProspect): Promise<Prospect>;
  /** All prospects, sorted by last name then first name. */
  list(): Promise<Prospect[]>;
  get(id: string): Promise<ProspectDetails | null>;
  /** Replaces the whole sheet. Null when the prospect does not exist. */
  update(id: string, changes: ProspectChanges): Promise<ProspectDetails | null>;
  /** Null when the prospect does not exist. */
  setStage(id: string, stage: Stage): Promise<Prospect | null>;
  /** Erases the prospect and everything about it. False when it did not exist. */
  remove(id: string): Promise<boolean>;
}

// French collation: SQLite's NOCASE ignores accents and puts "Émile" after "Zoé" (#9).
// Both implementations sort with it, so they always agree; the lists stay small.
const collator = new Intl.Collator("fr", { sensitivity: "base" });

function byName(a: Prospect, b: Prospect): number {
  return (
    collator.compare(a.lastName, b.lastName) || collator.compare(a.firstName ?? "", b.firstName ?? "")
  );
}

/** Tables that hold a prospect's data, by the column that points to it. Erasing clears them all. */
const PROSPECT_CHILD_TABLES = ["prospect_emails", "prospect_phones", "exchanges", "contact_events"];

export function createSqlProspectRepository(getClient: () => Promise<Client>): ProspectRepository {
  async function get(id: string): Promise<ProspectDetails | null> {
    const client = await getClient();
    const [prospect, emails, phones] = await client.batch(
      [
        { sql: "SELECT id, last_name, first_name, stage, birth_date FROM prospects WHERE id = ?", args: [id] },
        { sql: "SELECT address FROM prospect_emails WHERE prospect_id = ? ORDER BY position", args: [id] },
        { sql: "SELECT number FROM prospect_phones WHERE prospect_id = ? ORDER BY position", args: [id] },
      ],
      "read",
    );
    const row = prospect.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      lastName: String(row.last_name),
      firstName: row.first_name === null ? null : String(row.first_name),
      stage: toStage(row.stage),
      birthDate: row.birth_date === null ? null : String(row.birth_date),
      emails: emails.rows.map((email) => String(email.address)),
      phones: phones.rows.map((phone) => String(phone.number)),
    };
  }

  return {
    async add(input) {
      const prospect: Prospect = { id: crypto.randomUUID(), ...checkNewProspect(input), stage: "nouveau" };
      const client = await getClient();
      await client.execute({
        sql: "INSERT INTO prospects (id, last_name, first_name, stage, created_at) VALUES (?, ?, ?, ?, ?)",
        args: [prospect.id, prospect.lastName, prospect.firstName, prospect.stage, new Date().toISOString()],
      });
      return prospect;
    },

    async list() {
      const client = await getClient();
      const result = await client.execute("SELECT id, last_name, first_name, stage FROM prospects");
      return result.rows
        .map((row) => ({
          id: String(row.id),
          lastName: String(row.last_name),
          firstName: row.first_name === null ? null : String(row.first_name),
          stage: toStage(row.stage),
        }))
        .sort(byName);
    },

    get: (id) => get(String(id)),

    async update(id, input) {
      const changes = checkChanges(input);
      if (!(await get(String(id)))) return null;
      const client = await getClient();
      const statements: InStatement[] = [
        {
          sql: "UPDATE prospects SET last_name = ?, first_name = ?, birth_date = ? WHERE id = ?",
          args: [changes.lastName, changes.firstName, changes.birthDate, id],
        },
        { sql: "DELETE FROM prospect_emails WHERE prospect_id = ?", args: [id] },
        { sql: "DELETE FROM prospect_phones WHERE prospect_id = ?", args: [id] },
        ...changes.emails.map((address, position) => ({
          sql: "INSERT INTO prospect_emails (prospect_id, position, address) VALUES (?, ?, ?)",
          args: [id, position, address],
        })),
        ...changes.phones.map((number, position) => ({
          sql: "INSERT INTO prospect_phones (prospect_id, position, number) VALUES (?, ?, ?)",
          args: [id, position, number],
        })),
      ];
      await client.batch(statements, "write");
      return get(String(id));
    },

    async setStage(id, input) {
      const stage = checkStage(input);
      const client = await getClient();
      const { rowsAffected } = await client.execute({
        sql: "UPDATE prospects SET stage = ? WHERE id = ?",
        args: [stage, String(id)],
      });
      if (rowsAffected === 0) return null;
      const prospect = await get(String(id));
      return prospect && { id: prospect.id, lastName: prospect.lastName, firstName: prospect.firstName, stage: prospect.stage };
    },

    async remove(id) {
      const client = await getClient();
      // One transaction, children first: foreign keys are not enforced by every libSQL connection.
      const results = await client.batch(
        [
          ...PROSPECT_CHILD_TABLES.map((table) => ({
            sql: `DELETE FROM ${table} WHERE prospect_id = ?`,
            args: [String(id)],
          })),
          { sql: "DELETE FROM prospects WHERE id = ?", args: [String(id)] },
        ],
        "write",
      );
      return results[results.length - 1].rowsAffected > 0;
    },
  };
}

/** In-memory implementation, for tests that must not touch a real database. */
export function createInMemoryProspectRepository(initial: Prospect[] = []): ProspectRepository {
  const prospects = new Map<string, ProspectDetails>(
    initial.map((prospect) => [prospect.id, { birthDate: null, emails: [], phones: [], ...prospect }]),
  );
  const summary = ({ id, lastName, firstName, stage }: ProspectDetails): Prospect => ({ id, lastName, firstName, stage });
  const copy = (prospect: ProspectDetails): ProspectDetails => ({
    ...prospect,
    emails: [...prospect.emails],
    phones: [...prospect.phones],
  });

  return {
    async add(input) {
      const prospect: Prospect = { id: crypto.randomUUID(), ...checkNewProspect(input), stage: "nouveau" };
      prospects.set(prospect.id, { ...prospect, birthDate: null, emails: [], phones: [] });
      return prospect;
    },

    async list() {
      return [...prospects.values()].map(summary).sort(byName);
    },

    async get(id) {
      const prospect = prospects.get(id);
      return prospect ? copy(prospect) : null;
    },

    async update(id, input) {
      const changes = checkChanges(input);
      const current = prospects.get(id);
      if (!current) return null;
      const updated = { id, stage: current.stage, ...changes };
      prospects.set(id, copy(updated));
      return copy(updated);
    },

    async setStage(id, input) {
      const stage = checkStage(input);
      const current = prospects.get(id);
      if (!current) return null;
      current.stage = stage;
      return summary(current);
    },

    async remove(id) {
      return prospects.delete(id);
    },
  };
}
