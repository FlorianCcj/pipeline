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

export const prospectRepository = createSqlProspectRepository(getDatabase);
export const authRepository = createSqlAuthRepository(getDatabase);
export const contactRepository = createSqlContactRepository(getDatabase);

export type { ContactRepository, Exchange, NewExchange, PlannedContact } from "./contact-repository";
export type { AuthRepository, StoredPassword, StoredSession } from "./auth-repository";
export { PROSPECT_STAGES } from "./prospect-repository";
export type {
  Stage,
  NewProspect,
  Prospect,
  ProspectChanges,
  ProspectDetails,
  ProspectRepository,
} from "./prospect-repository";
