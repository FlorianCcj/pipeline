import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { migrate, openDatabase } from "./database";
import { createSqlProspectRepository } from "./prospect-repository";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

function temporaryClient() {
  const dir = mkdtempSync(join(tmpdir(), "pipeline-migrations-"));
  const client = openDatabase({ url: `file:${join(dir, "test.db")}` });
  cleanups.push(() => {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return client;
}

describe("migrations", () => {
  it("met à jour une base créée par le lot 1 sans perdre ses prospects", async () => {
    const client = temporaryClient();
    // The schema as the first release created it (D-19), with one prospect.
    await client.execute(
      "CREATE TABLE prospects (id TEXT PRIMARY KEY, last_name TEXT NOT NULL, first_name TEXT, created_at TEXT NOT NULL)",
    );
    await client.execute(
      "INSERT INTO prospects (id, last_name, first_name, created_at) VALUES ('p1', 'Martin', 'Claire', '2026-12-13T10:00:00Z')",
    );

    await migrate(client);

    expect(await createSqlProspectRepository(async () => client).get("p1")).toEqual({
      id: "p1",
      lastName: "Martin",
      firstName: "Claire",
      stage: "nouveau",
      birthDate: null,
      emails: [],
      phones: [],
    });
  });

  // Issue #22 : une base qui a appliqué la migration 5 retirée du lot 6 (OAuth, D-29) reçoit quand même les suivantes.
  it("crée la table des tentatives de connexion, même sur une base déjà en version 5", async () => {
    const client = temporaryClient();
    await migrate(client);
    await client.execute("DROP TABLE IF EXISTS auth_login_attempts");
    await client.execute("DELETE FROM schema_migrations WHERE version > 5");

    await migrate(client);

    const { rows } = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'auth_login_attempts'",
    );
    expect(rows).toHaveLength(1);
  });

  it("n'applique chaque migration qu'une fois", async () => {
    const client = temporaryClient();

    await migrate(client);
    await migrate(client);

    const { rows } = await client.execute("SELECT version FROM schema_migrations ORDER BY version");
    const versions = rows.map((row) => Number(row.version));
    expect(versions).toEqual([...new Set(versions)]);
    expect(versions.length).toBeGreaterThanOrEqual(2);
  });
});
