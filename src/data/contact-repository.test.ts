import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createInMemoryContactRepository,
  createSqlContactRepository,
  InvalidContactError,
} from "./contact-repository";
import { type ContactRepository, type NewExchange } from "@/domain";
import { migrate, openDatabase } from "./database";
import { createSqlProspectRepository } from "./prospect-repository";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

const implementations: Array<[string, () => Promise<{ contacts: ContactRepository; prospectIds: string[] }>]> = [
  [
    "SQLite",
    async () => {
      const dir = mkdtempSync(join(tmpdir(), "pipeline-contacts-"));
      const client = openDatabase({ url: `file:${join(dir, "test.db")}` });
      await migrate(client);
      cleanups.push(() => {
        client.close();
        rmSync(dir, { recursive: true, force: true });
      });
      const prospects = createSqlProspectRepository(async () => client);
      const a = await prospects.add({ lastName: "Martin", firstName: "Claire" });
      const b = await prospects.add({ lastName: "Bernard", firstName: null });
      return { contacts: createSqlContactRepository(async () => client), prospectIds: [a.id, b.id] };
    },
  ],
  ["en mémoire", async () => ({ contacts: createInMemoryContactRepository(), prospectIds: ["p1", "p2"] })],
];

describe.each(implementations)("dépôt des échanges et des contacts planifiés (%s)", (_name, create) => {
  const exchange = (prospectId: string, changes: Partial<NewExchange> = {}): NewExchange => ({
    prospectId,
    date: "2026-12-14",
    note: "Premier appel",
    nextContactDate: "2026-12-21",
    ...changes,
  });

  it("enregistre un échange et planifie le prochain contact", async () => {
    const { contacts, prospectIds } = await create();
    const [id] = prospectIds;

    const { exchange: saved, plannedContact } = await contacts.closeExchange(exchange(id));

    expect(saved).toEqual({ id: expect.any(String), ...exchange(id) });
    expect(plannedContact).toEqual({ id: expect.any(String), prospectId: id, date: "2026-12-21" });
    expect(await contacts.listExchanges(id)).toEqual([saved]);
    expect(await contacts.getPlannedContact(id)).toEqual(plannedContact);
  });

  it("garde un seul contact planifié par prospect, au même identifiant", async () => {
    const { contacts, prospectIds } = await create();
    const [id] = prospectIds;
    const first = await contacts.closeExchange(exchange(id));

    const second = await contacts.closeExchange(exchange(id, { date: "2026-12-21", nextContactDate: "2027-01-05" }));

    expect(second.plannedContact).toEqual({ ...first.plannedContact, date: "2027-01-05" });
    expect(await contacts.listPlannedContacts()).toEqual([second.plannedContact]);
    expect((await contacts.listExchanges(id)).map((e) => e.date)).toEqual(["2026-12-21", "2026-12-14"]);
  });

  it("déplace un contact planifié", async () => {
    const { contacts, prospectIds } = await create();
    const [id, other] = prospectIds;
    const { plannedContact } = await contacts.closeExchange(exchange(id));

    expect(await contacts.movePlannedContact(id, "2027-02-01")).toEqual({ ...plannedContact, date: "2027-02-01" });
    expect(await contacts.getPlannedContact(id)).toEqual({ ...plannedContact, date: "2027-02-01" });
    expect(await contacts.movePlannedContact(other, "2027-02-01")).toBeNull();
  });

  it("supprime le contact planifié d'un prospect", async () => {
    const { contacts, prospectIds } = await create();
    const [id, other] = prospectIds;
    await contacts.closeExchange(exchange(id));
    await contacts.closeExchange(exchange(other));

    expect(await contacts.removePlannedContact(id)).toBe(true);
    expect(await contacts.removePlannedContact(id)).toBe(false);

    expect(await contacts.getPlannedContact(id)).toBeNull();
    expect((await contacts.listPlannedContacts()).map((c) => c.prospectId)).toEqual([other]);
  });

  it("liste les contacts planifiés par date", async () => {
    const { contacts, prospectIds } = await create();
    const [a, b] = prospectIds;
    await contacts.closeExchange(exchange(a, { nextContactDate: "2027-01-10" }));
    await contacts.closeExchange(exchange(b, { nextContactDate: "2026-12-20" }));

    expect((await contacts.listPlannedContacts()).map((c) => [c.prospectId, c.date])).toEqual([
      [b, "2026-12-20"],
      [a, "2027-01-10"],
    ]);
  });

  it.each([
    ["sans prospect", { prospectId: "" }],
    ["avec une date mal formée", { date: "14/12/2026" }],
    ["avec une note qui n'est pas du texte", { note: 42 }],
    ["sans date de prochain contact", { nextContactDate: null }],
    // Issue #11 : la base n'accepte pas une note démesurée.
    ["avec une note de plus de 20000 caractères", { note: "x".repeat(20_001) }],
  ])("refuse d'écrire un échange %s, et n'écrit rien", async (_label, malformed) => {
    const { contacts, prospectIds } = await create();
    const [id] = prospectIds;

    await expect(
      contacts.closeExchange({ ...exchange(id), ...malformed } as unknown as NewExchange),
    ).rejects.toThrow(InvalidContactError);
    expect(await contacts.listExchanges(id)).toEqual([]);
    expect(await contacts.listPlannedContacts()).toEqual([]);
  });

  it("refuse de déplacer un contact à une date mal formée, et ne change rien", async () => {
    const { contacts, prospectIds } = await create();
    const [id] = prospectIds;
    const { plannedContact } = await contacts.closeExchange(exchange(id));

    await expect(contacts.movePlannedContact(id, "demain")).rejects.toThrow(InvalidContactError);
    expect(await contacts.getPlannedContact(id)).toEqual(plannedContact);
  });
});
