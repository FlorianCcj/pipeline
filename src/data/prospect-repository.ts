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

// French collation: SQLite's NOCASE ignores accents and puts "Émile" after "Zoé" (#9).
// Both implementations sort with it, so they always agree; the lists stay small.
const collator = new Intl.Collator("fr", { sensitivity: "base" });

function byName(a: Prospect, b: Prospect): number {
  return (
    collator.compare(a.lastName, b.lastName) || collator.compare(a.firstName ?? "", b.firstName ?? "")
  );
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
      const result = await client.execute("SELECT id, last_name, first_name FROM prospects");
      return result.rows
        .map((row) => ({
          id: String(row.id),
          lastName: String(row.last_name),
          firstName: row.first_name === null ? null : String(row.first_name),
        }))
        .sort(byName);
    },
  };
}

/** In-memory implementation, for tests that must not touch a real database. */
export function createInMemoryProspectRepository(initial: Prospect[] = []): ProspectRepository {
  const prospects = [...initial];

  return {
    async add(input) {
      const prospect: Prospect = { id: crypto.randomUUID(), ...input };
      prospects.push(prospect);
      return prospect;
    },

    async list() {
      return [...prospects].sort(byName);
    },
  };
}
