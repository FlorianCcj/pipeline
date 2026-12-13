import "server-only";
import type { Client } from "@libsql/client";
import { migrate, openDatabase, readDatabaseConfig } from "./database";
import { createSqlProspectRepository } from "./prospect-repository";

// Composition root: the only place that picks the implementations, from the configuration.
// The database is opened on first use, so importing this module never touches it (e.g. at build time).
let database: Promise<Client> | undefined;

function getDatabase(): Promise<Client> {
  database ??= (async () => {
    const client = openDatabase(readDatabaseConfig());
    await migrate(client);
    return client;
  })();
  return database;
}

export const prospectRepository = createSqlProspectRepository(getDatabase);

export type { NewProspect, Prospect, ProspectRepository } from "./prospect-repository";
