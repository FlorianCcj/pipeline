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

describe("fiche d'un prospect", () => {
  const sheet = { lastName: "Martin", firstName: "Claire", birthDate: "", emails: [] as string[], phones: [] as string[] };

  async function withProspect() {
    const app = await startApp();
    const added = await app.service.add({ lastName: "Martin", firstName: "Claire" });
    if (!added.ok) throw new Error("add failed");
    return { ...app, id: added.prospect.id };
  }

  // Lot 3 · critère 1 : j'ajoute deux adresses mail, la fiche affiche les deux.
  it("garde deux adresses mail", async () => {
    const { service, id } = await withProspect();

    await service.update(id, { ...sheet, emails: ["claire@exemple.fr", "c.martin@travail.fr"] });

    expect((await service.get(id))?.emails).toEqual(["claire@exemple.fr", "c.martin@travail.fr"]);
  });

  // Lot 3 · critère 2 : un mail mal formé ou une date de naissance future sont refusés, rien n'est écrit.
  it("refuse un mail mal formé et une date de naissance future sans rien écrire", async () => {
    const { service, id } = await withProspect();

    const result = await service.update(id, { ...sheet, birthDate: "2999-01-01", emails: ["pas-un-mail"] });

    expect(result).toMatchObject({ ok: false, errors: { birthDate: expect.any(String), "emails.0": expect.any(String) } });
    expect(await service.get(id)).toMatchObject({ birthDate: null, emails: [] });
  });

  // Lot 3 · critère 3 : une fiche modifiée est toujours là après un redémarrage.
  it("garde les modifications après un redémarrage", async () => {
    const { client, service, id } = await withProspect();
    await service.update(id, {
      ...sheet,
      firstName: "Claire-Marie",
      birthDate: "1985-04-12",
      emails: ["claire@exemple.fr"],
      phones: ["06 12 34 56 78"],
    });
    client.close();

    const restarted = await startApp();

    expect(await restarted.service.get(id)).toEqual({
      id,
      lastName: "Martin",
      firstName: "Claire-Marie",
      stage: "nouveau",
      birthDate: "1985-04-12",
      emails: ["claire@exemple.fr"],
      phones: ["06 12 34 56 78"],
    });
  });

  // Lot 3 · critère 4 : j'efface le prospect, toutes ses données sont supprimées.
  it("efface le prospect et toutes ses données", async () => {
    const { client, service, id } = await withProspect();
    await service.update(id, { ...sheet, emails: ["claire@exemple.fr"], phones: ["06 12 34 56 78"] });

    expect(await service.remove(id)).toBe(true);

    for (const table of await prospectTables(client)) {
      const { rows } = await client.execute({ sql: `SELECT COUNT(*) AS n FROM ${table.name} WHERE ${table.column} = ?`, args: [id] });
      expect(Number(rows[0].n), table.name).toBe(0);
    }
  });
});

/** Every table that holds data about a prospect: its own row, or rows that point to it. */
async function prospectTables(client: Client) {
  const { rows } = await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
  const tables: Array<{ name: string; column: string }> = [];
  for (const row of rows) {
    const name = String(row.name);
    const columns = await client.execute(`PRAGMA table_info(${name})`);
    const names = columns.rows.map((column) => String(column.name));
    if (name === "prospects") tables.push({ name, column: "id" });
    else if (names.includes("prospect_id")) tables.push({ name, column: "prospect_id" });
  }
  expect(tables.length).toBeGreaterThan(1);
  return tables;
}
