import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, describe, expect, it } from "vitest";
import { applySchema, describeDatabase } from "./apply-schema";
import { openDatabase } from "./database";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

function temporaryUrl() {
  const dir = mkdtempSync(join(tmpdir(), "pipeline-schema-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return `file:${join(dir, "pipeline.db")}`;
}

// D-37 : `pnpm db:migrate` applique le schéma à la base de DATABASE_URL (Turso en production).
describe("application du schéma", () => {
  it("crée toutes les tables sur une base vide et donne la version atteinte", async () => {
    const url = temporaryUrl();

    const result = await applySchema({ url });

    expect(result.target).toBe(url);
    expect(result.version).toBeGreaterThanOrEqual(6);
    const client = openDatabase({ url });
    cleanups.push(() => client.close());
    const { rows } = await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
    expect(rows.map((row) => String(row.name))).toEqual(
      expect.arrayContaining(["prospects", "exchanges", "contact_events", "auth_sessions", "auth_login_attempts"]),
    );
  });

  it("peut être relancée sans rien changer", async () => {
    const url = temporaryUrl();

    const first = await applySchema({ url });
    const second = await applySchema({ url });

    expect(second).toEqual(first);
  });

  it("ferme la connexion, même en cas d'échec", async () => {
    const opened: Client[] = [];
    const open = (config: { url: string }) => {
      const client = openDatabase(config);
      opened.push(client);
      return client;
    };

    await applySchema({ url: temporaryUrl() }, open);
    await expect(applySchema({ url: "http://127.0.0.1:9" }, open)).rejects.toThrow();

    expect(opened.map((client) => client.closed)).toEqual([true, true]);
  });
});

describe("désignation de la base", () => {
  it("ne garde que le protocole et l'hôte d'une base distante, sans jeton ni identifiants", () => {
    expect(describeDatabase("libsql://pipeline-org.turso.io?authToken=secret")).toBe("libsql://pipeline-org.turso.io");
    expect(describeDatabase("https://user:secret@pipeline-org.turso.io/v2")).toBe("https://pipeline-org.turso.io");
  });

  it("garde le chemin d'un fichier local", () => {
    expect(describeDatabase("file:pipeline.db")).toBe("file:pipeline.db");
    expect(describeDatabase(":memory:")).toBe(":memory:");
  });
});
