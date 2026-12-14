import { describe, expect, it, vi } from "vitest";
import { createInMemoryContactRepository } from "@/data/contact-repository";
import { createInMemoryProspectRepository } from "@/data/prospect-repository";
import {
  createContactService,
  EXCHANGE_DATE_IN_FUTURE,
  EXCHANGE_DATE_INVALID,
  EXCHANGE_DATE_REQUIRED,
  NEXT_CONTACT_IN_PAST,
  NEXT_CONTACT_INVALID,
  NEXT_CONTACT_REQUIRED,
  NO_NEXT_CONTACT,
  NOTE_INVALID,
  NOTE_TOO_LONG,
  ACTIVE_NEEDS_NEXT_CONTACT,
  PROSPECT_CLOSED,
} from "./contact-service";
import { PROSPECT_NOT_FOUND } from "./prospect-service";

const TODAY = "2026-12-14";

function setup() {
  const contacts = createInMemoryContactRepository();
  const prospects = createInMemoryProspectRepository([
    { id: "claire", lastName: "Martin", firstName: "Claire", stage: "nouveau" },
    { id: "paul", lastName: "Bernard", firstName: "Paul", stage: "contacte" },
    { id: "zoe", lastName: "Arnaud", firstName: "Zoé", stage: "en-discussion" },
    { id: "julie", lastName: "Petit", firstName: "Julie", stage: "perdu" },
  ]);
  let today = TODAY;
  const service = createContactService({ contacts, prospects, today: () => today });
  const closeExchange = vi.spyOn(contacts, "closeExchange");
  const movePlannedContact = vi.spyOn(contacts, "movePlannedContact");
  return {
    service,
    contacts,
    prospects,
    closeExchange,
    movePlannedContact,
    setToday: (date: string) => {
      today = date;
    },
  };
}

const exchange = (changes: Record<string, unknown> = {}) => ({
  date: TODAY,
  note: "Premier appel, intéressée par l'offre",
  nextContactDate: "2026-12-21",
  ...changes,
});

describe("clôture d'un échange", () => {
  it("enregistre l'échange et planifie le prochain contact", async () => {
    const { service } = setup();

    const result = await service.closeExchange("claire", exchange());

    expect(result).toMatchObject({ ok: true, plannedContact: { prospectId: "claire", date: "2026-12-21" } });
    expect(await service.history("claire")).toMatchObject({
      exchanges: [{ date: TODAY, note: "Premier appel, intéressée par l'offre", nextContactDate: "2026-12-21" }],
      nextContact: { date: "2026-12-21" },
    });
  });

  // Lot 4 · critère 1 : clôturer un échange sans date de prochain contact est refusé.
  it.each(["", undefined, null])("refuse la clôture sans date de prochain contact (%j)", async (nextContactDate) => {
    const { service, closeExchange } = setup();

    const result = await service.closeExchange("claire", exchange({ nextContactDate }));

    expect(result).toEqual({ ok: false, errors: { nextContactDate: NEXT_CONTACT_REQUIRED } });
    expect(closeExchange).not.toHaveBeenCalled();
  });

  it.each([
    [{ date: "" }, { date: EXCHANGE_DATE_REQUIRED }],
    [{ date: "2026-13-01" }, { date: EXCHANGE_DATE_INVALID }],
    [{ date: "2026-12-15" }, { date: EXCHANGE_DATE_IN_FUTURE }],
    [{ nextContactDate: "2026-12-13" }, { nextContactDate: NEXT_CONTACT_IN_PAST }],
    [{ nextContactDate: "lundi" }, { nextContactDate: NEXT_CONTACT_INVALID }],
    [{ nextContactDate: 20261221 }, { nextContactDate: NEXT_CONTACT_INVALID }],
    [{ note: ["appel"] }, { note: NOTE_INVALID }],
  ])("refuse %j", async (changes, errors) => {
    const { service, closeExchange } = setup();

    expect(await service.closeExchange("claire", exchange(changes))).toEqual({ ok: false, errors });
    expect(closeExchange).not.toHaveBeenCalled();
  });

  it("accepte un prochain contact aujourd'hui et une note vide", async () => {
    const { service } = setup();

    const result = await service.closeExchange("claire", exchange({ nextContactDate: TODAY, note: "  " }));

    expect(result).toMatchObject({ ok: true, exchange: { note: "" } });
  });

  it.each([undefined, 42, "", "inconnu"])("refuse un prospect introuvable (%j)", async (id) => {
    const { service, closeExchange } = setup();

    expect(await service.closeExchange(id, exchange())).toEqual({ ok: false, errors: { form: PROSPECT_NOT_FOUND } });
    expect(closeExchange).not.toHaveBeenCalled();
  });

  it("refuse une entrée qui n'est pas un objet", async () => {
    const { service, closeExchange } = setup();

    expect((await service.closeExchange("claire", null)).ok).toBe(false);
    expect(closeExchange).not.toHaveBeenCalled();
  });
});

describe("à contacter", () => {
  // Lot 4 · critère 2 : un échange clôturé avec une date de prochain contact fait figurer le prospect à cette date.
  it("liste le prospect à la date de son prochain contact", async () => {
    const { service } = setup();
    await service.closeExchange("claire", exchange({ nextContactDate: "2026-12-21" }));

    expect(await service.toContact()).toEqual([
      {
        prospect: { id: "claire", lastName: "Martin", firstName: "Claire", stage: "nouveau" },
        date: "2026-12-21",
        due: false,
      },
    ]);
  });

  // Lot 4 · critère 3 : un prochain contact daté d'aujourd'hui ou d'avant apparaît en tête, marqué comme dû.
  it("met en tête les contacts dus, aujourd'hui ou avant", async () => {
    const { service, setToday } = setup();
    await service.closeExchange("claire", exchange({ nextContactDate: "2026-12-30" }));
    await service.closeExchange("paul", exchange({ nextContactDate: "2026-12-14" }));
    await service.closeExchange("zoe", exchange({ nextContactDate: "2026-12-16" }));
    setToday("2026-12-16");

    const list = await service.toContact();

    expect(list.map((item) => [item.prospect.id, item.date, item.due])).toEqual([
      ["paul", "2026-12-14", true],
      ["zoe", "2026-12-16", true],
      ["claire", "2026-12-30", false],
    ]);
  });

  it("trie par nom les contacts du même jour", async () => {
    const { service } = setup();
    await service.closeExchange("claire", exchange());
    await service.closeExchange("zoe", exchange());

    expect((await service.toContact()).map((item) => item.prospect.id)).toEqual(["zoe", "claire"]);
  });
});

describe("changement de date du prochain contact", () => {
  // Lot 4 · critère 4 : je change la date, « À contacter » affiche la nouvelle date et l'ancienne disparaît.
  it("remplace l'ancienne date par la nouvelle", async () => {
    const { service } = setup();
    await service.closeExchange("claire", exchange({ nextContactDate: "2026-12-21" }));

    const result = await service.moveNextContact("claire", "2027-01-04");

    expect(result).toMatchObject({ ok: true, plannedContact: { date: "2027-01-04" } });
    expect((await service.toContact()).map((item) => item.date)).toEqual(["2027-01-04"]);
  });

  it.each([
    ["", NEXT_CONTACT_REQUIRED],
    ["2026-12-13", NEXT_CONTACT_IN_PAST],
    ["2027-02-30", NEXT_CONTACT_INVALID],
    [42, NEXT_CONTACT_INVALID],
  ])("refuse la date %j", async (date, message) => {
    const { service, movePlannedContact } = setup();
    await service.closeExchange("claire", exchange());

    expect(await service.moveNextContact("claire", date)).toEqual({ ok: false, errors: { date: message } });
    expect(movePlannedContact).not.toHaveBeenCalled();
  });

  it("refuse quand aucun contact n'est planifié", async () => {
    const { service } = setup();

    expect(await service.moveNextContact("claire", "2027-01-04")).toEqual({
      ok: false,
      errors: { form: NO_NEXT_CONTACT },
    });
  });

  it("refuse un prospect introuvable", async () => {
    const { service, movePlannedContact } = setup();

    expect(await service.moveNextContact(["claire"], "2027-01-04")).toEqual({
      ok: false,
      errors: { form: PROSPECT_NOT_FOUND },
    });
    expect(movePlannedContact).not.toHaveBeenCalled();
  });
});

describe("prospect gagné ou perdu", () => {
  it("refuse un échange ou un changement de date pour un prospect sorti du suivi", async () => {
    const { service, closeExchange, movePlannedContact } = setup();

    expect(await service.closeExchange("julie", exchange())).toEqual({ ok: false, errors: { form: PROSPECT_CLOSED } });
    expect(await service.moveNextContact("julie", "2027-01-04")).toEqual({ ok: false, errors: { form: PROSPECT_CLOSED } });
    expect(closeExchange).not.toHaveBeenCalled();
    expect(movePlannedContact).not.toHaveBeenCalled();
  });

  it("ne liste jamais un prospect sorti du suivi dans « À contacter »", async () => {
    const { service, contacts, prospects } = setup();
    await service.closeExchange("claire", exchange());
    await prospects.setStage("claire", "gagne");

    expect(await service.toContact()).toEqual([]);
    expect(await contacts.listPlannedContacts()).toHaveLength(1);
  });
});

describe("suppression du prochain contact", () => {
  // Lot 5 · critère 4 : supprimer le prochain contact d'un prospect actif est refusé.
  it.each(["claire", "paul", "zoe"])("refuse de supprimer le prochain contact d'un prospect actif (%s)", async (id) => {
    const { service, contacts } = setup();
    await service.closeExchange(id, exchange());
    const remove = vi.spyOn(contacts, "removePlannedContact");

    expect(await service.removeNextContact(id)).toEqual({ ok: false, errors: { form: ACTIVE_NEEDS_NEXT_CONTACT } });
    expect(remove).not.toHaveBeenCalled();
    expect(await contacts.getPlannedContact(id)).not.toBeNull();
  });

  it("refuse un prospect introuvable", async () => {
    const { service } = setup();

    expect(await service.removeNextContact(42)).toEqual({ ok: false, errors: { form: PROSPECT_NOT_FOUND } });
  });
});

// Issue #11 : la note d'un échange n'est pas illimitée.
describe("longueur de la note", () => {
  it("accepte une note de 5000 caractères et refuse au-delà, sans appeler le dépôt", async () => {
    const { service, closeExchange } = setup();
    const exchange = { date: TODAY, nextContactDate: "2026-12-21" };

    expect(await service.closeExchange("claire", { ...exchange, note: "x".repeat(5000) })).toMatchObject({ ok: true });
    closeExchange.mockClear();

    expect(await service.closeExchange("claire", { ...exchange, note: "x".repeat(5001) })).toEqual({
      ok: false,
      errors: { note: NOTE_TOO_LONG },
    });
    expect(closeExchange).not.toHaveBeenCalled();
    expect(NOTE_TOO_LONG).toBe("La note ne doit pas dépasser 5000 caractères.");
  });
});

