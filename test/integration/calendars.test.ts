// Publication vers les calendriers externes de bout en bout : services, vraie base SQLite et faux calendriers.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInMemoryCalendarGateway } from "@/data/calendar-gateways";
import { createSqlCalendarRepository } from "@/data/calendar-repository";
import { createSqlContactRepository } from "@/data/contact-repository";
import { migrate, openDatabase } from "@/data/database";
import { createSqlProspectRepository } from "@/data/prospect-repository";
import { createTokenCipher } from "@/data/token-cipher";
import { createCalendarService, EVENT_TITLE, withCalendarSync } from "@/service/calendar-service";
import { createContactService } from "@/service/contact-service";
import { createLifecycleService } from "@/service/lifecycle-service";
import { createProspectService } from "@/service/prospect-service";

let dir: string;
const clients: Client[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pipeline-calendars-integration-"));
});

afterEach(() => {
  while (clients.length > 0) clients.pop()?.close();
  rmSync(dir, { recursive: true, force: true });
});

const google = createInMemoryCalendarGateway("google");
const microsoft = createInMemoryCalendarGateway("microsoft");

// Wires the services as src/service/index.ts does, with fake external calendars.
async function startApp() {
  google.events.clear();
  microsoft.events.clear();
  const client = openDatabase({ url: `file:${join(dir, "pipeline.db")}` });
  clients.push(client);
  await migrate(client);
  const prospects = createSqlProspectRepository(async () => client);
  const contacts = createSqlContactRepository(async () => client);
  const today = () => "2026-12-14";
  const calendars = createCalendarService({
    repository: createSqlCalendarRepository(async () => client, () => createTokenCipher("clé-de-test-assez-longue-pour-aes")),
    contacts,
    gateways: { google, microsoft },
    appUrl: "https://pipeline.example",
    timeZone: () => "Europe/Paris",
  });
  const sync = () => calendars.reconcile();
  return {
    client,
    calendars,
    prospectService: withCalendarSync(createProspectService(prospects, { today }), ["remove"], sync),
    contactService: withCalendarSync(
      createContactService({ contacts, prospects, today }),
      ["closeExchange", "moveNextContact", "removeNextContact"],
      sync,
    ),
    lifecycle: withCalendarSync(createLifecycleService({ prospects, contacts }), ["changeStage"], sync),
  };
}

async function connectedApp() {
  const app = await startApp();
  for (const provider of ["google", "microsoft"] as const) {
    const start = app.calendars.startConnection(provider);
    if (!start.ok) throw new Error("start failed");
    await app.calendars.completeConnection(provider, { code: "code", state: start.state, expectedState: start.state });
  }
  const added = await app.prospectService.add({ lastName: "Martin", firstName: "Claire" });
  if (!added.ok) throw new Error("add failed");
  return { ...app, id: added.prospect.id };
}

const exchange = { date: "2026-12-14", note: "Appel", nextContactDate: "2026-12-21" };
const externalDates = () => [[...google.events.values()].map((e) => e.date), [...microsoft.events.values()].map((e) => e.date)];

describe("publication vers Google Calendar et Outlook", () => {
  // Lot 6 · critère 1 : je planifie un prochain contact, un événement apparaît à cette date dans le calendrier externe.
  it("publie le prochain contact planifié", async () => {
    const app = await connectedApp();

    await app.contactService.closeExchange(app.id, exchange);

    expect(externalDates()).toEqual([["2026-12-21"], ["2026-12-21"]]);
  });

  // Lot 6 · critère 2 : je change la date dans l'app, l'événement externe est déplacé.
  it("déplace l'événement externe", async () => {
    const app = await connectedApp();
    await app.contactService.closeExchange(app.id, exchange);
    const [googleId] = google.events.keys();

    await app.contactService.moveNextContact(app.id, "2027-01-04");

    expect(externalDates()).toEqual([["2027-01-04"], ["2027-01-04"]]);
    expect([...google.events.keys()]).toEqual([googleId]);
  });

  // Lot 6 · critère 3 : l'événement supprimé dans l'app disparaît du calendrier externe (prospect perdu).
  it("supprime l'événement externe d'un prospect perdu", async () => {
    const app = await connectedApp();
    await app.contactService.closeExchange(app.id, exchange);

    await app.lifecycle.changeStage(app.id, "perdu");

    expect(externalDates()).toEqual([[], []]);
  });

  // Lot 3 · critère 4 : effacer le prospect supprime aussi ses événements externes.
  it("supprime l'événement externe d'un prospect effacé", async () => {
    const app = await connectedApp();
    await app.contactService.closeExchange(app.id, exchange);

    await app.prospectService.remove(app.id);

    expect(externalDates()).toEqual([[], []]);
  });

  // Lot 6 · critère 4 : l'événement externe ne contient qu'un titre générique et le lien vers la fiche.
  it("ne publie ni nom ni coordonnée", async () => {
    const app = await connectedApp();
    await app.prospectService.update(app.id, {
      lastName: "Martin",
      firstName: "Claire",
      birthDate: "1985-04-12",
      emails: ["claire@exemple.fr"],
      phones: ["06 12 34 56 78"],
    });

    await app.contactService.closeExchange(app.id, exchange);

    for (const event of [...google.events.values(), ...microsoft.events.values()]) {
      expect(event.title).toBe(EVENT_TITLE);
      expect(event.description).toBe(`https://pipeline.example/prospects/${app.id}`);
      expect(JSON.stringify(event)).not.toMatch(/Martin|Claire|exemple\.fr|06 12|1985/);
    }
  });

  // Lot 6 · critère 5 : un événement modifié dans le calendrier externe ne change rien dans l'app.
  it("ignore les modifications faites dans le calendrier externe", async () => {
    const app = await connectedApp();
    await app.contactService.closeExchange(app.id, exchange);
    const [googleId] = google.events.keys();
    google.events.set(googleId, { ...google.events.get(googleId)!, date: "2027-06-01" });

    await app.calendars.reconcile();

    expect(await app.contactService.toContact()).toMatchObject([{ date: "2026-12-21" }]);
  });
});
