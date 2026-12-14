import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, describe, expect, it } from "vitest";
import {
  createInMemoryCalendarRepository,
  createSqlCalendarRepository,
  InvalidCalendarDataError,
  type CalendarConnection,
  type CalendarRepository,
  type PublishedEvent,
} from "./calendar-repository";
import { migrate, openDatabase } from "./database";
import { createTokenCipher } from "./token-cipher";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

let lastClient: Client | null = null;
const cipher = createTokenCipher("une-clé-de-test-assez-longue-pour-aes-256");

const implementations: Array<[string, () => Promise<CalendarRepository>]> = [
  [
    "SQLite",
    async () => {
      const dir = mkdtempSync(join(tmpdir(), "pipeline-calendars-"));
      const client = openDatabase({ url: `file:${join(dir, "test.db")}` });
      await migrate(client);
      lastClient = client;
      cleanups.push(() => {
        client.close();
        rmSync(dir, { recursive: true, force: true });
      });
      return createSqlCalendarRepository(async () => client, () => cipher);
    },
  ],
  ["en mémoire", async () => createInMemoryCalendarRepository()],
];

const connection: CalendarConnection = {
  provider: "google",
  refreshToken: "refresh-secret",
  accessToken: "access-secret",
  accessTokenExpiresAt: new Date("2026-12-14T10:00:00.000Z"),
  connectedAt: new Date("2026-12-14T09:00:00.000Z"),
  lastSyncAt: null,
  lastError: null,
};

const published: PublishedEvent = { provider: "google", eventId: "e1", externalId: "google-1", date: "2026-12-21" };

describe.each(implementations)("dépôt des calendriers (%s)", (_name, create) => {
  it("enregistre, remplace et retire une connexion", async () => {
    const repository = await create();

    await repository.saveConnection(connection);
    await repository.saveConnection({ ...connection, lastError: "jeton refusé" });
    expect(await repository.listConnections()).toEqual([{ ...connection, lastError: "jeton refusé" }]);

    await repository.savePublished(published);
    await repository.removeConnection("google");
    expect(await repository.listConnections()).toEqual([]);
    expect(await repository.listPublished("google")).toEqual([]);
  });

  it("enregistre, met à jour et retire un événement publié", async () => {
    const repository = await create();

    await repository.savePublished(published);
    await repository.savePublished({ ...published, date: "2027-01-04" });
    await repository.savePublished({ ...published, provider: "microsoft", externalId: "outlook-1" });

    expect(await repository.listPublished("google")).toEqual([{ ...published, date: "2027-01-04" }]);
    await repository.removePublished("google", "e1");
    expect(await repository.listPublished("google")).toEqual([]);
    expect(await repository.listPublished("microsoft")).toHaveLength(1);
  });

  it.each([
    ["un fournisseur inconnu", { provider: "yahoo" }],
    ["un jeton de rafraîchissement vide", { refreshToken: "" }],
    ["une date de connexion invalide", { connectedAt: "hier" }],
  ])("refuse d'écrire une connexion avec %s, et n'écrit rien", async (_label, malformed) => {
    const repository = await create();

    await expect(
      repository.saveConnection({ ...connection, ...malformed } as unknown as CalendarConnection),
    ).rejects.toThrow(InvalidCalendarDataError);
    expect(await repository.listConnections()).toEqual([]);
  });

  it.each([
    ["sans identifiant externe", { externalId: "" }],
    ["avec une date mal formée", { date: "21/12/2026" }],
  ])("refuse d'écrire un événement publié %s, et n'écrit rien", async (_label, malformed) => {
    const repository = await create();

    await expect(
      repository.savePublished({ ...published, ...malformed } as unknown as PublishedEvent),
    ).rejects.toThrow(InvalidCalendarDataError);
    expect(await repository.listPublished("google")).toEqual([]);
  });
});

describe("chiffrement des jetons", () => {
  it("ne stocke jamais un jeton en clair", async () => {
    const repository = (await implementations[0][1]()) as CalendarRepository;
    await repository.saveConnection(connection);

    const { rows } = await (lastClient as Client).execute("SELECT * FROM calendar_connections");
    const stored = JSON.stringify(rows);
    expect(stored).not.toContain("refresh-secret");
    expect(stored).not.toContain("access-secret");
  });

  it("chiffre et déchiffre, et refuse une autre clé", () => {
    const sealed = cipher.encrypt("refresh-secret");

    expect(sealed).not.toContain("refresh-secret");
    expect(cipher.encrypt("refresh-secret")).not.toBe(sealed);
    expect(cipher.decrypt(sealed)).toBe("refresh-secret");
    expect(() => createTokenCipher("une-autre-clé-de-test-assez-longue").decrypt(sealed)).toThrow();
  });
});
