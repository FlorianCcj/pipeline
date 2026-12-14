// Cycle de vie des prospects de bout en bout : services et vraie base SQLite.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSqlContactRepository } from "@/data/contact-repository";
import { migrate, openDatabase } from "@/data/database";
import { createSqlProspectRepository } from "@/data/prospect-repository";
import { createContactService } from "@/service/contact-service";
import { createLifecycleService } from "@/service/lifecycle-service";
import { createProspectService } from "@/service/prospect-service";

let dir: string;
const clients: Client[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pipeline-lifecycle-integration-"));
});

afterEach(() => {
  while (clients.length > 0) clients.pop()?.close();
  rmSync(dir, { recursive: true, force: true });
});

async function startApp() {
  const client = openDatabase({ url: `file:${join(dir, "pipeline.db")}` });
  clients.push(client);
  await migrate(client);
  const prospects = createSqlProspectRepository(async () => client);
  const contacts = createSqlContactRepository(async () => client);
  const today = () => "2026-12-14";
  return {
    client,
    prospectService: createProspectService(prospects, { today }),
    contactService: createContactService({ contacts, prospects, today }),
    lifecycle: createLifecycleService({ prospects, contacts }),
  };
}

async function addProspect(app: Awaited<ReturnType<typeof startApp>>, lastName: string) {
  const result = await app.prospectService.add({ lastName });
  if (!result.ok) throw new Error("add failed");
  return result.prospect.id;
}

const exchange = { date: "2026-12-14", note: "", nextContactDate: "2026-12-21" };

describe("cycle de vie", () => {
  // Lot 5 · critère 1 : « Nouveau » passe à « Contacté » ; la fiche et la liste l'affichent, même après redémarrage.
  it("fait passer un prospect de Nouveau à Contacté", async () => {
    const first = await startApp();
    const id = await addProspect(first, "Martin");

    await first.lifecycle.changeStage(id, "contacte");
    first.client.close();
    const app = await startApp();

    expect(await app.prospectService.get(id)).toMatchObject({ stage: "contacte" });
    expect(await app.lifecycle.list()).toMatchObject([{ id, stage: "contacte" }]);
  });

  // Lot 5 · critère 2 : filtrer sur une étape n'affiche que ses prospects.
  it("filtre la liste par étape", async () => {
    const app = await startApp();
    const martin = await addProspect(app, "Martin");
    const bernard = await addProspect(app, "Bernard");
    await addProspect(app, "Arnaud");
    await app.lifecycle.changeStage(martin, "contacte");
    await app.lifecycle.changeStage(bernard, "contacte");

    expect((await app.lifecycle.list("contacte")).map((p) => p.lastName)).toEqual(["Bernard", "Martin"]);
    expect((await app.lifecycle.list("nouveau")).map((p) => p.lastName)).toEqual(["Arnaud"]);
  });

  // Lot 5 · critère 3 : passé à « Perdu », le prospect perd son événement et sort de « À contacter ».
  it("supprime l'événement d'un prospect perdu", async () => {
    const app = await startApp();
    const id = await addProspect(app, "Martin");
    await app.contactService.closeExchange(id, exchange);

    await app.lifecycle.changeStage(id, "perdu");

    expect(await app.contactService.toContact()).toEqual([]);
    const { rows } = await app.client.execute({ sql: "SELECT COUNT(*) AS n FROM contact_events WHERE prospect_id = ?", args: [id] });
    expect(Number(rows[0].n)).toBe(0);
  });

  // Lot 5 · critère 4 : supprimer le prochain contact d'un prospect actif est refusé.
  it("refuse de supprimer le prochain contact d'un prospect actif", async () => {
    const app = await startApp();
    const id = await addProspect(app, "Martin");
    await app.contactService.closeExchange(id, exchange);

    const result = await app.contactService.removeNextContact(id);

    expect(result.ok).toBe(false);
    expect(await app.contactService.toContact()).toHaveLength(1);
  });
});
