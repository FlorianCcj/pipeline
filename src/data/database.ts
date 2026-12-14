import "server-only";
import { createClient, type Client } from "@libsql/client";
import { env, type EnvReader } from "@/config";

export interface DatabaseConfig {
  url: string;
  authToken?: string;
}

/** Local SQLite file used when DATABASE_URL is not set (see .env.example). */
export const DEFAULT_DATABASE_URL = "file:pipeline.db";

/** Picks from the environment only what the database needs. */
export function readDatabaseConfig(reader: EnvReader = env): DatabaseConfig {
  return {
    url: reader.get("DATABASE_URL") ?? DEFAULT_DATABASE_URL,
    authToken: reader.get("DATABASE_AUTH_TOKEN"),
  };
}

/** Opens a SQLite file (`file:`) or a managed libSQL database such as Turso (`libsql:`, `https:`). */
export function openDatabase(config: DatabaseConfig): Client {
  return createClient({ url: config.url, authToken: config.authToken });
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS prospects (
    id TEXT PRIMARY KEY,
    last_name TEXT NOT NULL,
    first_name TEXT,
    created_at TEXT NOT NULL
  )`,
  // Single row (id = 1): the password chosen by the user in rotation mode, hashed.
  `CREATE TABLE IF NOT EXISTS auth_password (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    hash TEXT NOT NULL,
    changed_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    expires_at TEXT NOT NULL
  )`,
];

/** Creates the tables that do not exist yet (D-19). */
export async function migrate(client: Client): Promise<void> {
  await client.batch(SCHEMA, "write");
}

/**
 * Opens the database on first call, then reuses the same connection.
 * A failed opening is forgotten, so the next call tries again (#8).
 */
export function lazyDatabase(open: () => Promise<Client>): () => Promise<Client> {
  let database: Promise<Client> | undefined;
  return () => {
    database ??= open().catch((error: unknown) => {
      database = undefined;
      throw error;
    });
    return database;
  };
}
