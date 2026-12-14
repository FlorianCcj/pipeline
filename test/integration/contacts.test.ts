// Échanges et prochains contacts de bout en bout : services et vraie base SQLite.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSqlContactRepository } from "@/data/contact-repository";
import { migrate, openDatabase } from "@/data/database";
import { createSqlProspectRepository } from "@/data/prospect-repository";
import { createContactService } from "@/service/contact-service";
import { createProspectService } from "@/service/prospect-service";

let dir: string;
const clients: Client[] = [];
let today = "2026-12-14";

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pipeline-contacts-integration-"));
  today = "2026-12-14";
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
  return {
    client,
    prospectService: createProspectService(prospects, { today: () => today }),
    contactService: createContactService({
      contacts: createSqlContactRepository(async () => client),
      prospects,
      today: () => today,
    }),
  };
}

async function addProspect(app: Awaited<ReturnType<typeof startApp>>, lastName: string, firstName: string) {
  const result = await app.prospectService.add({ lastName, firstName });
  if (!result.ok) throw new Error("add failed");
  return result.prospect.id;
}

const exchange = { date: "2026-12-14", note: "Appel", nextContactDate: "2026-12-21" };

describe("échanges et prochains contacts", () => {
  // Lot 4 · critère 1 : clôturer un échange sans date de prochain contact est refusé, rien n'est écrit.
  it("refuse la clôture sans date de prochain contact", async () => {
    const app = await startApp();
    const id = await addProspect(app, "Martin", "Claire");

    const result = await app.contactService.closeExchange(id, { ...exchange, nextContactDate: "" });

    expect(result.ok).toBe(false);
    expect(await app.contactService.history(id)).toEqual({ exchanges: [], nextContact: null });
  });

  // Lot 4 · critère 2 : après la clôture, « À contacter » liste le prospect à cette date, même après un redémarrage.
  it("liste le prospect à la date de son prochain contact", async () => {
    const first = await startApp();
    const id = await addProspect(first, "Martin", "Claire");
    await first.contactService.closeExchange(id, exchange);
    first.client.close();

    const app = await startApp();

    expect(await app.contactService.toContact()).toEqual([
      { prospect: { id, lastName: "Martin", firstName: "Claire", stage: "nouveau" }, date: "2026-12-21", due: false },
    ]);
  });

  // Lot 4 · critère 3 : un contact dû apparaît en tête, marqué comme dû.
  it("met en tête et marque les contacts dus", async () => {
    const app = await startApp();
    const claire = await addProspect(app, "Martin", "Claire");
    const paul = await addProspect(app, "Bernard", "Paul");
    await app.contactService.closeExchange(claire, { ...exchange, nextContactDate: "2026-12-30" });
    await app.contactService.closeExchange(paul, { ...exchange, nextContactDate: "2026-12-15" });
    today = "2026-12-15";

    expect((await app.contactService.toContact()).map((item) => [item.prospect.id, item.due])).toEqual([
      [paul, true],
      [claire, false],
    ]);
  });

  // Lot 4 · critère 4 : je change la date, la nouvelle remplace l'ancienne.
  it("remplace l'ancienne date par la nouvelle", async () => {
    const app = await startApp();
    const id = await addProspect(app, "Martin", "Claire");
    await app.contactService.closeExchange(id, exchange);

    await app.contactService.moveNextContact(id, "2027-01-04");

    expect((await app.contactService.toContact()).map((item) => item.date)).toEqual(["2027-01-04"]);
  });

  // Lot 3 · critère 4 : effacer le prospect supprime aussi ses échanges et son événement.
  it("efface les échanges et l'événement d'un prospect effacé", async () => {
    const app = await startApp();
    const id = await addProspect(app, "Martin", "Claire");
    await app.contactService.closeExchange(id, exchange);

    await app.prospectService.remove(id);

    expect(await app.contactService.toContact()).toEqual([]);
    for (const table of ["exchanges", "contact_events"]) {
      const { rows } = await app.client.execute({ sql: `SELECT COUNT(*) AS n FROM ${table} WHERE prospect_id = ?`, args: [id] });
      expect(Number(rows[0].n), table).toBe(0);
    }
  });
});
