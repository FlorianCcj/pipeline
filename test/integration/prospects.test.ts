// Ajout et lecture des prospects de bout en bout : service et vraie base SQLite.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrate, openDatabase } from "@/data/database";
import { createSqlProspectRepository } from "@/data/prospect-repository";
import { createProspectService } from "@/service/prospect-service";

let dir: string;
const clients: Client[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pipeline-integration-"));
});

afterEach(() => {
  while (clients.length > 0) clients.pop()?.close();
  rmSync(dir, { recursive: true, force: true });
});

// Starts the app's back end on the database file, as a fresh server process would.
async function startApp() {
  const client = openDatabase({ url: `file:${join(dir, "pipeline.db")}` });
  clients.push(client);
  await migrate(client);
  return { client, service: createProspectService(createSqlProspectRepository(async () => client)) };
}

describe("prospects", () => {
  // Lot 1 · critère 1 : étant donné une liste vide, quand j'ajoute « Martin Claire », alors la liste l'affiche.
  it("ajoute un prospect à une liste vide", async () => {
    const { service } = await startApp();
    expect(await service.list()).toEqual([]);

    await service.add({ lastName: "Martin", firstName: "Claire" });

    expect(await service.list()).toMatchObject([{ lastName: "Martin", firstName: "Claire" }]);
  });

  // Lot 1 · critère 2 : un prospect enregistré est toujours là après un redémarrage de l'app.
  it("garde les prospects après un redémarrage", async () => {
    const first = await startApp();
    await first.service.add({ lastName: "Martin", firstName: "Claire" });
    first.client.close();

    const second = await startApp();

    expect(await second.service.list()).toMatchObject([{ lastName: "Martin", firstName: "Claire" }]);
  });

  // Lot 1 · critère 3 : un envoi sans nom est refusé et rien n'est enregistré.
  it("n'enregistre rien quand le nom manque", async () => {
    const { service } = await startApp();

    const result = await service.add({ lastName: "", firstName: "Claire" });

    expect(result.ok).toBe(false);
    expect(await service.list()).toEqual([]);
  });
});
