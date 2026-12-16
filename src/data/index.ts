import "server-only";
import { lazyDatabase, migrate, openDatabase, readDatabaseConfig } from "./database";
import { createSqlAuthRepository } from "./auth-repository";
import { createSqlContactRepository } from "./contact-repository";
import { createSqlProspectRepository } from "./prospect-repository";

// Composition root: the only place that picks the implementations, from the configuration.
// The database is opened on first use, so importing this module never touches it (e.g. at build time).
const getDatabase = lazyDatabase(async () => {
  const client = openDatabase(readDatabaseConfig());
  try {
    await migrate(client);
    return client;
  } catch (error) {
    client.close();
    throw error;
  }
});

/** Checks the database settings without opening it, so that the server stops at startup when they are wrong (D-41). */
export function checkDatabaseConfig(): void {
  readDatabaseConfig();
}

export const prospectRepository = createSqlProspectRepository(getDatabase);
export const authRepository = createSqlAuthRepository(getDatabase);
export const contactRepository = createSqlContactRepository(getDatabase);
