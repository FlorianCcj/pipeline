import "server-only";
import type { Client } from "@libsql/client";

export interface Prospect {
  id: string;
  lastName: string;
  firstName: string | null;
}

export type NewProspect = Omit<Prospect, "id">;

export interface ProspectRepository {
  add(prospect: NewProspect): Promise<Prospect>;
  /** All prospects, sorted by last name then first name. */
  list(): Promise<Prospect[]>;
}

export function createSqlProspectRepository(getClient: () => Promise<Client>): ProspectRepository {
  return {
    async add(input) {
      const client = await getClient();
      const prospect: Prospect = { id: crypto.randomUUID(), ...input };
      await client.execute({
        sql: "INSERT INTO prospects (id, last_name, first_name, created_at) VALUES (?, ?, ?, ?)",
        args: [prospect.id, prospect.lastName, prospect.firstName, new Date().toISOString()],
      });
      return prospect;
    },

    async list() {
      const client = await getClient();
      const result = await client.execute(
        "SELECT id, last_name, first_name FROM prospects ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE",
      );
      return result.rows.map((row) => ({
        id: String(row.id),
        lastName: String(row.last_name),
        firstName: row.first_name === null ? null : String(row.first_name),
      }));
    },
  };
}

/** In-memory implementation, for tests that must not touch a real database. */
export function createInMemoryProspectRepository(initial: Prospect[] = []): ProspectRepository {
  const prospects = [...initial];
  const compare = (a: string | null, b: string | null) =>
    (a ?? "").localeCompare(b ?? "", "fr", { sensitivity: "base" });

  return {
    async add(input) {
      const prospect: Prospect = { id: crypto.randomUUID(), ...input };
      prospects.push(prospect);
      return prospect;
    },

    async list() {
      return [...prospects].sort(
        (a, b) => compare(a.lastName, b.lastName) || compare(a.firstName, b.firstName),
      );
    },
  };
}
