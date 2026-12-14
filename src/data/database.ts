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

/**
 * Versioned migrations (D-24, replaces D-19): each entry runs once, in order, in one transaction,
 * and is recorded in schema_migrations. Never edit an entry that has shipped: add a new one.
 */
const MIGRATIONS: string[][] = [
  // 1. Lots 1 and 2. IF NOT EXISTS: databases created before the migrations already have these tables.
  [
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
  ],
  // 2. Lot 3: the prospect's sheet.
  [
    "ALTER TABLE prospects ADD COLUMN birth_date TEXT",
    `CREATE TABLE prospect_emails (
      prospect_id TEXT NOT NULL REFERENCES prospects (id),
      position INTEGER NOT NULL,
      address TEXT NOT NULL,
      PRIMARY KEY (prospect_id, position)
    )`,
    `CREATE TABLE prospect_phones (
      prospect_id TEXT NOT NULL REFERENCES prospects (id),
      position INTEGER NOT NULL,
      number TEXT NOT NULL,
      PRIMARY KEY (prospect_id, position)
    )`,
  ],
  // 3. Lot 4: exchanges and the next contact, an event of the app's calendar (one per prospect).
  [
    `CREATE TABLE exchanges (
      id TEXT PRIMARY KEY,
      prospect_id TEXT NOT NULL REFERENCES prospects (id),
      date TEXT NOT NULL,
      note TEXT NOT NULL,
      next_contact_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE contact_events (
      id TEXT PRIMARY KEY,
      prospect_id TEXT NOT NULL UNIQUE REFERENCES prospects (id),
      date TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    "CREATE INDEX contact_events_by_date ON contact_events (date)",
  ],
  // 4. Lot 5: the stage of the prospect's life cycle (D-02).
  ["ALTER TABLE prospects ADD COLUMN stage TEXT NOT NULL DEFAULT 'nouveau'"],
  // 5. Lot 6: external calendars (D-28). Tokens are encrypted; events hold only ids and a date.
  [
    `CREATE TABLE calendar_connections (
      provider TEXT PRIMARY KEY,
      refresh_token TEXT NOT NULL,
      access_token TEXT NOT NULL,
      access_token_expires_at TEXT NOT NULL,
      connected_at TEXT NOT NULL,
      last_sync_at TEXT,
      last_error TEXT
    )`,
    `CREATE TABLE calendar_events (
      provider TEXT NOT NULL,
      event_id TEXT NOT NULL,
      external_id TEXT NOT NULL,
      date TEXT NOT NULL,
      PRIMARY KEY (provider, event_id)
    )`,
  ],
];

/** Applies the migrations the database has not seen yet. */
export async function migrate(client: Client): Promise<void> {
  await client.execute(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  const { rows } = await client.execute("SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations");
  const current = Number(rows[0].version);

  for (let version = current + 1; version <= MIGRATIONS.length; version++) {
    await client.batch(
      [
        ...MIGRATIONS[version - 1],
        { sql: "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)", args: [version, new Date().toISOString()] },
      ],
      "write",
    );
  }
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
