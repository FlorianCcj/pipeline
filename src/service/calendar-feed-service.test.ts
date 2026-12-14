import { describe, expect, it, vi } from "vitest";
import { createEnvReader } from "@/config/env";
import { createInMemoryContactRepository } from "@/data/contact-repository";
import { createInMemoryProspectRepository } from "@/data/prospect-repository";
import {
  CalendarFeedConfigError,
  createCalendarFeedService,
  FEED_EVENT_TITLE,
  readCalendarFeedConfig,
  type CalendarFeedConfig,
} from "./calendar-feed-service";

const TOKEN = "jeton-de-test-assez-long-pour-le-flux-0123";

describe("configuration du flux iCal", () => {
  const read = (vars: Record<string, string>) => readCalendarFeedConfig(createEnvReader(vars));

  it("ferme le flux par défaut", () => {
    expect(read({})).toEqual({ appUrl: "http://localhost:3000", feedToken: null });
  });

  it("lit l'URL publique et le jeton", () => {
    expect(read({ APP_URL: "https://pipeline.example/", CALENDAR_FEED_TOKEN: TOKEN })).toEqual({
      appUrl: "https://pipeline.example",
      feedToken: TOKEN,
    });
  });

  it.each([
    [{ APP_URL: "pipeline.example" }, /APP_URL/],
    [{ APP_URL: "ftp://pipeline.example" }, /APP_URL/],
    [{ CALENDAR_FEED_TOKEN: "court" }, /CALENDAR_FEED_TOKEN/],
    [{ CALENDAR_FEED_TOKEN: `${"a".repeat(32)}/../x` }, /CALENDAR_FEED_TOKEN/],
  ])("refuse une configuration fausse (%j), en nommant la variable", (vars, message) => {
    expect(() => read(vars)).toThrow(CalendarFeedConfigError);
    expect(() => read(vars)).toThrow(message);
  });
});

async function setup(config: CalendarFeedConfig = { appUrl: "https://pipeline.example", feedToken: TOKEN }) {
  const prospects = createInMemoryProspectRepository([
    { id: "claire", lastName: "Martin", firstName: "Claire", stage: "contacte" },
    { id: "paul", lastName: "Durand", firstName: "Paul", stage: "nouveau" },
    { id: "lea", lastName: "Petit", firstName: "Léa", stage: "perdu" },
  ]);
  const contacts = createInMemoryContactRepository();
  const service = createCalendarFeedService({ contacts, prospects, config: () => config });
  const plan = async (prospectId: string, nextContactDate: string) =>
    (await contacts.closeExchange({ prospectId, date: "2026-12-14", note: "", nextContactDate })).plannedContact;
  return { service, contacts, prospects, plan };
}

describe("adresse d'abonnement", () => {
  it("donne l'adresse secrète du flux", async () => {
    const { service } = await setup();

    expect(service.subscription()).toEqual({
      enabled: true,
      url: `https://pipeline.example/agenda/${TOKEN}/pipeline.ics`,
    });
  });

  it("signale un flux fermé quand aucun jeton n'est configuré", async () => {
    const { service } = await setup({ appUrl: "https://pipeline.example", feedToken: null });

    expect(service.subscription()).toEqual({ enabled: false });
  });
});

describe("événements du flux", () => {
  // Lot 6 · critère 1 : un prochain contact planifié figure dans le flux, à sa date.
  it("publie chaque prochain contact planifié, à sa date, du plus proche au plus lointain", async () => {
    const { service, plan } = await setup();
    const later = await plan("claire", "2027-01-04");
    const sooner = await plan("paul", "2026-12-21");

    expect(await service.events(TOKEN)).toEqual([
      { uid: `${sooner.id}@pipeline`, date: "2026-12-21", title: FEED_EVENT_TITLE, url: "https://pipeline.example/prospects/paul" },
      { uid: `${later.id}@pipeline`, date: "2027-01-04", title: FEED_EVENT_TITLE, url: "https://pipeline.example/prospects/claire" },
    ]);
  });

  // Lot 6 · critère 2 : un changement de date garde l'événement, sous le même identifiant.
  it("garde l'identifiant de l'événement quand sa date change", async () => {
    const { service, contacts, plan } = await setup();
    const planned = await plan("claire", "2026-12-21");

    await contacts.movePlannedContact("claire", "2027-01-04");

    expect(await service.events(TOKEN)).toEqual([
      expect.objectContaining({ uid: `${planned.id}@pipeline`, date: "2027-01-04" }),
    ]);
  });

  // Lot 6 · critère 3 : un événement supprimé dans l'app disparaît du flux.
  it("retire un événement supprimé, et ignore toujours un prospect sorti du suivi", async () => {
    const { service, contacts, plan } = await setup();
    await plan("claire", "2026-12-21");
    await plan("lea", "2026-12-22");
    await plan("ghost", "2026-12-23");

    await contacts.removePlannedContact("claire");

    expect(await service.events(TOKEN)).toEqual([]);
  });

  // Lot 6 · critère 4 : un titre générique et le lien vers la fiche, ni nom ni coordonnée.
  it("ne publie ni nom ni coordonnée", async () => {
    const { service, plan } = await setup();
    await plan("claire", "2026-12-21");

    const events = await service.events(TOKEN);

    expect(FEED_EVENT_TITLE).toBe("Contact prospect (Pipeline)");
    expect(JSON.stringify(events)).not.toMatch(/Martin|Claire/);
  });

  // Lot 6 · critère 5 : lire le flux ne change rien dans l'app.
  it("ne fait que lire", async () => {
    const { service, contacts, prospects, plan } = await setup();
    await plan("claire", "2026-12-21");
    const writes = [
      vi.spyOn(contacts, "closeExchange"),
      vi.spyOn(contacts, "movePlannedContact"),
      vi.spyOn(contacts, "removePlannedContact"),
      vi.spyOn(prospects, "setStage"),
      vi.spyOn(prospects, "update"),
      vi.spyOn(prospects, "remove"),
    ];

    await service.events(TOKEN);

    for (const write of writes) expect(write).not.toHaveBeenCalled();
  });

  // Lot 6 · critère 6 : un jeton faux, ou aucun jeton configuré, ne donne rien.
  it.each([["faux", "jeton-de-test-assez-long-pour-le-flux-0124"], ["vide", ""], ["absent", undefined], ["non texte", 42]])(
    "refuse un jeton %s, sans lire les données",
    async (_label, token) => {
      const { service, contacts } = await setup();
      const read = vi.spyOn(contacts, "listPlannedContacts");

      expect(await service.events(token)).toBeNull();
      expect(read).not.toHaveBeenCalled();
    },
  );

  it("reste fermé sans jeton configuré, quel que soit le jeton reçu", async () => {
    const { service } = await setup({ appUrl: "https://pipeline.example", feedToken: null });

    expect(await service.events(TOKEN)).toBeNull();
    expect(await service.events("")).toBeNull();
  });
});
