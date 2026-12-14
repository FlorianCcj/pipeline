import { describe, expect, it, vi } from "vitest";
import { createInMemoryCalendarGateway } from "@/data/calendar-gateways";
import { createInMemoryCalendarRepository } from "@/data/calendar-repository";
import { createInMemoryContactRepository } from "@/data/contact-repository";
import {
  CALENDAR_NOT_CONFIGURED,
  CALENDAR_STATE_MISMATCH,
  createCalendarService,
  EVENT_TITLE,
  withCalendarSync,
} from "./calendar-service";

const NOW = new Date("2026-12-14T09:00:00Z");

async function setup({ connect = ["google", "microsoft"] as Array<"google" | "microsoft"> } = {}) {
  const repository = createInMemoryCalendarRepository();
  const contacts = createInMemoryContactRepository();
  const google = createInMemoryCalendarGateway("google");
  const microsoft = createInMemoryCalendarGateway("microsoft");
  let now = NOW;
  const service = createCalendarService({
    repository,
    contacts,
    gateways: { google, microsoft },
    appUrl: "https://pipeline.example",
    timeZone: () => "Europe/Paris",
    now: () => now,
    newState: () => "etat-fixe",
  });
  for (const provider of connect) {
    await repository.saveConnection({
      provider,
      refreshToken: "refresh",
      accessToken: "access",
      accessTokenExpiresAt: new Date(NOW.getTime() + 3600_000),
      connectedAt: NOW,
      lastSyncAt: null,
      lastError: null,
    });
  }
  const plan = async (prospectId: string, nextContactDate: string) =>
    (await contacts.closeExchange({ prospectId, date: "2026-12-14", note: "", nextContactDate })).plannedContact;
  return {
    service,
    repository,
    contacts,
    google,
    microsoft,
    plan,
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
  };
}

describe("publication des contacts planifiés", () => {
  // Lot 6 · critère 1 : un prochain contact planifié apparaît à cette date dans chaque calendrier connecté.
  it("crée un événement à la date du prochain contact, dans chaque calendrier connecté", async () => {
    const { service, google, microsoft, plan } = await setup();
    await plan("claire", "2026-12-21");

    await service.reconcile();

    expect([...google.events.values()].map((event) => event.date)).toEqual(["2026-12-21"]);
    expect([...microsoft.events.values()].map((event) => event.date)).toEqual(["2026-12-21"]);
  });

  // Lot 6 · critère 4 : l'événement externe ne contient qu'un titre générique et le lien vers la fiche.
  it("publie un titre générique et le lien vers la fiche, sans nom ni coordonnée", async () => {
    const { service, google, plan } = await setup();
    await plan("claire", "2026-12-21");

    await service.reconcile();

    expect([...google.events.values()]).toEqual([
      {
        date: "2026-12-21",
        title: EVENT_TITLE,
        description: "https://pipeline.example/prospects/claire",
        timeZone: "Europe/Paris",
      },
    ]);
    expect(EVENT_TITLE).toBe("Contact prospect (Pipeline)");
  });

  // Lot 6 · critère 2 : un changement de date dans l'app déplace l'événement externe.
  it("déplace l'événement externe quand la date change", async () => {
    const { service, contacts, google, plan } = await setup();
    await plan("claire", "2026-12-21");
    await service.reconcile();
    const [externalId] = google.events.keys();

    await contacts.movePlannedContact("claire", "2027-01-04");
    await service.reconcile();

    expect([...google.events.entries()]).toEqual([[externalId, expect.objectContaining({ date: "2027-01-04" })]]);
  });

  // Lot 6 · critère 3 : un événement supprimé dans l'app disparaît du calendrier externe.
  it("supprime l'événement externe quand le contact planifié disparaît", async () => {
    const { service, contacts, google, microsoft, repository, plan } = await setup();
    await plan("claire", "2026-12-21");
    await service.reconcile();

    await contacts.removePlannedContact("claire");
    await service.reconcile();

    expect(google.events.size).toBe(0);
    expect(microsoft.events.size).toBe(0);
    expect(await repository.listPublished("google")).toEqual([]);
  });

  // Lot 6 · critère 5 : une modification dans le calendrier externe ne change rien dans l'app.
  it("ne lit jamais le calendrier externe : une modification externe ne change pas l'app", async () => {
    const { service, contacts, google, plan } = await setup();
    await plan("claire", "2026-12-21");
    await service.reconcile();
    const [externalId] = google.events.keys();
    google.events.set(externalId, { ...google.events.get(externalId)!, date: "2027-03-01", title: "Modifié à la main" });

    await service.reconcile();

    expect(await contacts.getPlannedContact("claire")).toMatchObject({ date: "2026-12-21" });
    expect(google.calls.every((call) => ["create", "update", "delete", "refresh", "exchange"].includes(call))).toBe(true);
  });

  it("ne refait rien quand rien n'a changé", async () => {
    const { service, google, plan } = await setup();
    await plan("claire", "2026-12-21");
    await service.reconcile();
    const calls = google.calls.length;

    await service.reconcile();

    expect(google.calls.length).toBe(calls);
  });

  it("rafraîchit un jeton expiré et garde le nouveau", async () => {
    const { service, google, repository, plan, advance } = await setup({ connect: ["google"] });
    await plan("claire", "2026-12-21");
    advance(2 * 3600_000);

    await service.reconcile();

    expect(google.calls[0]).toBe("refresh");
    expect((await repository.listConnections())[0]).toMatchObject({ accessToken: "access-refreshed" });
  });

  it("note l'erreur d'un calendrier sans bloquer l'autre ni l'app", async () => {
    const { service, google, microsoft, repository, plan } = await setup();
    await plan("claire", "2026-12-21");
    google.failNext("jeton révoqué");

    await expect(service.reconcile()).resolves.toBeUndefined();

    expect(microsoft.events.size).toBe(1);
    const connections = await repository.listConnections();
    expect(connections.find((c) => c.provider === "google")?.lastError).toContain("jeton révoqué");
    expect(connections.find((c) => c.provider === "microsoft")).toMatchObject({ lastError: null, lastSyncAt: NOW });
  });
});

describe("connexion d'un calendrier", () => {
  it("renvoie vers la page d'autorisation du fournisseur, avec un état aléatoire", async () => {
    const { service } = await setup({ connect: [] });

    expect(service.startConnection("google")).toEqual({
      ok: true,
      state: "etat-fixe",
      url: "https://fake.example/google/authorize?state=etat-fixe",
    });
  });

  it.each(["yahoo", "", 42])("refuse un fournisseur inconnu (%j)", async (provider) => {
    const { service } = await setup({ connect: [] });

    expect(service.startConnection(provider)).toEqual({ ok: false, error: CALENDAR_NOT_CONFIGURED });
  });

  it("refuse un fournisseur sans configuration", async () => {
    const service = createCalendarService({
      repository: createInMemoryCalendarRepository(),
      contacts: createInMemoryContactRepository(),
      gateways: {},
      appUrl: "https://pipeline.example",
      timeZone: () => "Europe/Paris",
    });

    expect(service.startConnection("google")).toEqual({ ok: false, error: CALENDAR_NOT_CONFIGURED });
    expect(await service.status()).toMatchObject([
      { provider: "google", configured: false, connected: false },
      { provider: "microsoft", configured: false, connected: false },
    ]);
  });

  it("refuse un retour dont l'état ne correspond pas, sans rien enregistrer", async () => {
    const { service, repository } = await setup({ connect: [] });

    const result = await service.completeConnection("google", { code: "c", state: "autre", expectedState: "etat-fixe" });

    expect(result).toEqual({ ok: false, error: CALENDAR_STATE_MISMATCH });
    expect(await repository.listConnections()).toEqual([]);
  });

  // Lot 6 · critère 1 : je connecte une fois mon compte ; les contacts déjà planifiés sont publiés.
  it("enregistre la connexion et publie les contacts déjà planifiés", async () => {
    const { service, repository, google, plan } = await setup({ connect: [] });
    await plan("claire", "2026-12-21");

    const result = await service.completeConnection("google", { code: "c", state: "etat-fixe", expectedState: "etat-fixe" });

    expect(result).toEqual({ ok: true });
    expect(await repository.listConnections()).toMatchObject([{ provider: "google", refreshToken: "refresh-from-code" }]);
    expect(google.events.size).toBe(1);
    expect(await service.status()).toMatchObject([
      { provider: "google", configured: true, connected: true, redirectUri: "https://pipeline.example/calendriers/google/retour" },
      { provider: "microsoft", configured: true, connected: false },
    ]);
  });

  it("déconnecte un calendrier", async () => {
    const { service, repository } = await setup();

    await service.disconnect("google");

    expect((await repository.listConnections()).map((c) => c.provider)).toEqual(["microsoft"]);
  });
});

describe("synchronisation après chaque écriture", () => {
  it("synchronise après une écriture réussie seulement, sans propager ses erreurs", async () => {
    const sync = vi.fn(async () => {
      throw new Error("calendrier injoignable");
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const service = withCalendarSync(
      {
        save: async (ok: boolean) => ({ ok }),
        read: async () => "lecture",
      },
      ["save"],
      sync,
    );

    expect(await service.save(false)).toEqual({ ok: false });
    expect(sync).not.toHaveBeenCalled();
    expect(await service.save(true)).toEqual({ ok: true });
    expect(sync).toHaveBeenCalledOnce();
    expect(await service.read()).toBe("lecture");
    expect(sync).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("traite un booléen vrai comme une écriture réussie (effacement)", async () => {
    const sync = vi.fn(async () => {});
    const service = withCalendarSync({ remove: async (done: boolean) => done }, ["remove"], sync);

    await service.remove(false);
    expect(sync).not.toHaveBeenCalled();
    await service.remove(true);
    expect(sync).toHaveBeenCalledOnce();
  });
});
