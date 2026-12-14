// Flux iCal de bout en bout : services et vraie base SQLite.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSqlContactRepository } from "@/data/contact-repository";
import { migrate, openDatabase } from "@/data/database";
import { createSqlProspectRepository } from "@/data/prospect-repository";
import { createCalendarFeedService, FEED_EVENT_TITLE } from "@/service/calendar-feed-service";
import { createContactService } from "@/service/contact-service";
import { createLifecycleService } from "@/service/lifecycle-service";
import { createProspectService } from "@/service/prospect-service";

const TOKEN = "jeton-de-test-assez-long-pour-le-flux-0123";
let dir: string;
const clients: Client[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pipeline-feed-integration-"));
});

afterEach(() => {
  while (clients.length > 0) clients.pop()?.close();
  rmSync(dir, { recursive: true, force: true });
});

// Wires the services as src/service/index.ts does.
async function startApp() {
  const client = openDatabase({ url: `file:${join(dir, "pipeline.db")}` });
  clients.push(client);
  await migrate(client);
  const prospects = createSqlProspectRepository(async () => client);
  const contacts = createSqlContactRepository(async () => client);
  const today = () => "2026-12-14";
  const app = {
    prospectService: createProspectService(prospects, { today }),
    contactService: createContactService({ contacts, prospects, today }),
    lifecycle: createLifecycleService({ prospects, contacts }),
    feed: createCalendarFeedService({
      contacts,
      prospects,
      config: () => ({ appUrl: "https://pipeline.example", feedToken: TOKEN }),
    }),
  };
  const added = await app.prospectService.add({ lastName: "Martin", firstName: "Claire" });
  if (!added.ok) throw new Error("add failed");
  return { ...app, id: added.prospect.id };
}

const exchange = { date: "2026-12-14", note: "Appel", nextContactDate: "2026-12-21" };

describe("flux iCal des prochains contacts", () => {
  // Lot 6 · critère 1 : je planifie un prochain contact, le flux contient un événement à cette date.
  it("publie le prochain contact planifié", async () => {
    const app = await startApp();

    await app.contactService.closeExchange(app.id, exchange);

    expect(await app.feed.events(TOKEN)).toMatchObject([{ date: "2026-12-21" }]);
  });

  // Lot 6 · critère 2 : je change la date dans l'app, l'événement garde son identifiant à la nouvelle date.
  it("déplace l'événement", async () => {
    const app = await startApp();
    await app.contactService.closeExchange(app.id, exchange);
    const [before] = (await app.feed.events(TOKEN)) ?? [];

    await app.contactService.moveNextContact(app.id, "2027-01-04");

    expect(await app.feed.events(TOKEN)).toEqual([{ ...before, date: "2027-01-04" }]);
  });

  // Lot 6 · critère 3 : un prospect perdu ou gagné sort du flux.
  it.each(["perdu", "gagne"] as const)("retire l'événement d'un prospect passé à %s", async (stage) => {
    const app = await startApp();
    await app.contactService.closeExchange(app.id, exchange);
    if (stage === "gagne") {
      await app.lifecycle.changeStage(app.id, "contacte");
      await app.lifecycle.changeStage(app.id, "en-discussion");
    }

    await app.lifecycle.changeStage(app.id, stage);

    expect(await app.feed.events(TOKEN)).toEqual([]);
  });

  // Lot 6 · critère 3 et lot 3 · critère 4 : un prospect effacé sort du flux.
  it("retire l'événement d'un prospect effacé", async () => {
    const app = await startApp();
    await app.contactService.closeExchange(app.id, exchange);

    await app.prospectService.remove(app.id);

    expect(await app.feed.events(TOKEN)).toEqual([]);
  });

  // Lot 6 · critère 4 : l'événement ne contient qu'un titre générique et le lien vers la fiche.
  it("ne publie ni nom ni coordonnée", async () => {
    const app = await startApp();
    await app.prospectService.update(app.id, {
      lastName: "Martin",
      firstName: "Claire",
      birthDate: "1985-04-12",
      emails: ["claire@exemple.fr"],
      phones: ["06 12 34 56 78"],
    });
    await app.contactService.closeExchange(app.id, exchange);

    const events = (await app.feed.events(TOKEN)) ?? [];

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ title: FEED_EVENT_TITLE, url: `https://pipeline.example/prospects/${app.id}` });
    expect(JSON.stringify(events)).not.toMatch(/Martin|Claire|exemple\.fr|06 12|1985|Appel/);
  });

  // Lot 6 · critère 6 : un jeton faux ne donne rien.
  it("refuse un jeton faux", async () => {
    const app = await startApp();
    await app.contactService.closeExchange(app.id, exchange);

    expect(await app.feed.events(`${TOKEN}x`)).toBeNull();
  });
});
