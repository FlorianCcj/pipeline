import "server-only";
import { createClient, type Client } from "@libsql/client";
import { env, type EnvReader } from "@/config";

export interface DatabaseConfig {
  url: string;
  authToken?: string;
}

/** DATABASE_PROVIDER (D-41): turso by default, or sqlite for a local file. */
export type DatabaseProvider = "turso" | "sqlite";
const PROVIDERS: readonly string[] = ["turso", "sqlite"];

/** Local SQLite file used when DATABASE_PROVIDER is sqlite and DATABASE_FILE is not set (see .env.example). */
export const DEFAULT_SQLITE_FILE = "pipeline.db";

/** Wrong database settings: the database is not opened. The message never shows a token or a password. */
export class DatabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseConfigError";
  }
}

/** A managed database (Turso) on the network: it needs a token (D-41). */
const REMOTE_PROTOCOLS = ["libsql:", "https:", "wss:"];
/** A libSQL server on this machine, such as `turso dev`: no TLS, so only on a loopback host (#26, D-40). */
const SERVER_PROTOCOLS = ["http:", "ws:"];
const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

function checkUrl(url: string, authToken: string | undefined): void {
  if (url === ":memory:" || url.startsWith("file:")) {
    throw new DatabaseConfigError(
      "DATABASE_URL désigne une base SQLite locale : mets DATABASE_PROVIDER=sqlite (et DATABASE_FILE pour choisir le fichier).",
    );
  }
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    // Reported below, without the value, which may hold credentials.
  }
  const known = parsed !== null && [...REMOTE_PROTOCOLS, ...SERVER_PROTOCOLS].includes(parsed.protocol);
  if (parsed === null || !known || parsed.host === "") {
    throw new DatabaseConfigError(
      `DATABASE_URL doit être l'URL d'une base libSQL (libsql://, https://, wss://, ou http://, ws:// pour un serveur local)${parsed ? ` : protocole « ${parsed.protocol} » refusé` : ""}.`,
    );
  }
  if (SERVER_PROTOCOLS.includes(parsed.protocol) && !LOOPBACK_HOSTS.includes(parsed.hostname)) {
    throw new DatabaseConfigError(
      `DATABASE_URL en ${parsed.protocol}// n'est accepté que pour un serveur local (localhost, 127.0.0.1, [::1]) : sans TLS, le jeton circulerait en clair. Pour Turso, utilise libsql://.`,
    );
  }
  if (REMOTE_PROTOCOLS.includes(parsed.protocol) && authToken === undefined && !parsed.searchParams.has("authToken")) {
    throw new DatabaseConfigError(
      "DATABASE_AUTH_TOKEN est obligatoire pour une base distante (libsql://, https://, wss://) : crée un jeton avec `turso db tokens create <base>`.",
    );
  }
}

/**
 * Picks from the environment only what the database needs, and checks it (D-41). DATABASE_PROVIDER alone switches
 * between Turso (default: DATABASE_URL, DATABASE_AUTH_TOKEN) and a SQLite file (DATABASE_FILE), so both settings can
 * stay in the environment.
 */
export function readDatabaseConfig(reader: EnvReader = env): DatabaseConfig {
  const provider = reader.get("DATABASE_PROVIDER") ?? "turso";
  if (!PROVIDERS.includes(provider)) {
    throw new DatabaseConfigError(`DATABASE_PROVIDER doit valoir turso (par défaut) ou sqlite (reçu : « ${provider} »).`);
  }

  if (provider === "sqlite") {
    const file = reader.get("DATABASE_FILE") ?? DEFAULT_SQLITE_FILE;
    const url = file === ":memory:" || file.startsWith("file:") ? file : `file:${file}`;
    return { url, authToken: undefined };
  }

  const url = reader.get("DATABASE_URL");
  if (url === undefined) {
    throw new DatabaseConfigError(
      "DATABASE_URL est obligatoire avec Turso, la base par défaut (libsql://<base>-<org>.turso.io) ; pour un fichier SQLite local, mets DATABASE_PROVIDER=sqlite.",
    );
  }
  const authToken = reader.get("DATABASE_AUTH_TOKEN");
  checkUrl(url, authToken);
  return { url, authToken };
}

/** Opens a SQLite file (`file:`) or a libSQL database: Turso (`libsql:`, `https:`, `wss:`) or a local server. */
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
  // 5. Reserved: lot 6's OAuth migration, withdrawn for the iCal feed (D-29) after it reached dev. A database may
  // have recorded it: this number is never reused.
  [],
  // 6. Issue #22: recent login attempts, to limit them (D-36, then D-39).
  [
    "CREATE TABLE IF NOT EXISTS auth_login_attempts (attempted_at TEXT NOT NULL)",
    "CREATE INDEX IF NOT EXISTS auth_login_attempts_by_date ON auth_login_attempts (attempted_at)",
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
