import "server-only";
import type { Client } from "@libsql/client";
import { type DatabaseConfig, migrate, openDatabase } from "./database";

// `pnpm db:migrate` (D-37): applies the versioned migrations to the database of DATABASE_URL, Turso included.
// The app also applies them on first access; this command lets the schema exist before the first deployment.

/** The database, named without its token or credentials: protocol and host for a remote one. */
export function describeDatabase(url: string): string {
  if (url === ":memory:" || url.startsWith("file:")) return url;
  try {
    const { protocol, host } = new URL(url);
    return `${protocol}//${host}`;
  } catch {
    return "(URL illisible)";
  }
}

export interface AppliedSchema {
  target: string;
  version: number;
}

/** Applies the migrations the database has not seen yet, then closes it. */
export async function applySchema(
  config: DatabaseConfig,
  open: (config: DatabaseConfig) => Client = openDatabase,
): Promise<AppliedSchema> {
  const client = open(config);
  try {
    await migrate(client);
    const { rows } = await client.execute("SELECT MAX(version) AS version FROM schema_migrations");
    return { target: describeDatabase(config.url), version: Number(rows[0].version) };
  } finally {
    client.close();
  }
}
