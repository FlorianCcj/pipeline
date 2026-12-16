import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createInMemoryAuthRepository,
  createSqlAuthRepository,
  InvalidAuthDataError,
} from "./auth-repository";
import { type AuthRepository, type StoredPassword, type StoredSession } from "@/domain";

const minute = (n: number) => new Date(Date.UTC(2026, 11, 15, 9, n));
import { migrate, openDatabase } from "./database";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

const implementations: Array<[string, () => Promise<AuthRepository>]> = [
  [
    "SQLite",
    async () => {
      const dir = mkdtempSync(join(tmpdir(), "pipeline-auth-"));
      const client = openDatabase({ url: `file:${join(dir, "test.db")}` });
      await migrate(client);
      cleanups.push(() => {
        client.close();
        rmSync(dir, { recursive: true, force: true });
      });
      return createSqlAuthRepository(async () => client);
    },
  ],
  ["en mémoire", async () => createInMemoryAuthRepository()],
];

const changedAt = new Date("2026-12-14T09:00:00.000Z");
const expiresAt = new Date("2026-12-14T21:00:00.000Z");

describe.each(implementations)("dépôt d'authentification (%s)", (_name, create) => {
  it("n'a pas de mot de passe enregistré au départ", async () => {
    expect(await (await create()).getPassword()).toBeNull();
  });

  it("enregistre le mot de passe haché et le remplace", async () => {
    const repository = await create();

    await repository.savePassword({ hash: "scrypt$a", changedAt });
    await repository.savePassword({ hash: "scrypt$b", changedAt: expiresAt });

    expect(await repository.getPassword()).toEqual({ hash: "scrypt$b", changedAt: expiresAt });
  });

  it("enregistre, retrouve et supprime une session", async () => {
    const repository = await create();

    await repository.addSession({ tokenHash: "abc", expiresAt });
    expect(await repository.findSession("abc")).toEqual({ tokenHash: "abc", expiresAt });
    expect(await repository.findSession("autre")).toBeNull();

    await repository.removeSession("abc");
    expect(await repository.findSession("abc")).toBeNull();
  });

  // Issue #24 : fermer toutes les sessions sauf une, et supprimer les sessions expirées.
  it("supprime toutes les sessions sauf celle donnée", async () => {
    const repository = await create();
    await repository.addSession({ tokenHash: "courante", expiresAt });
    await repository.addSession({ tokenHash: "autre", expiresAt });
    await repository.addSession({ tokenHash: "volée", expiresAt });

    await repository.removeSessionsExcept("courante");

    expect(await repository.findSession("courante")).toEqual({ tokenHash: "courante", expiresAt });
    expect(await repository.findSession("autre")).toBeNull();
    expect(await repository.findSession("volée")).toBeNull();
  });

  it("supprime les sessions expirées à la date donnée, et garde les autres", async () => {
    const repository = await create();
    await repository.addSession({ tokenHash: "expirée", expiresAt: changedAt });
    await repository.addSession({ tokenHash: "à l'heure pile", expiresAt });
    await repository.addSession({ tokenHash: "valide", expiresAt: new Date("2026-12-15T09:00:00.000Z") });

    await repository.removeExpiredSessions(expiresAt);

    expect(await repository.findSession("expirée")).toBeNull();
    expect(await repository.findSession("à l'heure pile")).toBeNull();
    expect(await repository.findSession("valide")).not.toBeNull();
  });

  it.each(["", "  ", 42, null, undefined])(
    "refuse de fermer les sessions avec un jeton mal formé (%j), et ne supprime rien",
    async (tokenHash) => {
      const repository = await create();
      await repository.addSession({ tokenHash: "abc", expiresAt });

      await expect(repository.removeSessionsExcept(tokenHash as unknown as string)).rejects.toThrow(InvalidAuthDataError);
      expect(await repository.findSession("abc")).not.toBeNull();
    },
  );

  it.each([null, "2026-12-15", new Date("invalide")])(
    "refuse de purger avec une date mal formée (%j), et ne supprime rien",
    async (now) => {
      const repository = await create();
      await repository.addSession({ tokenHash: "abc", expiresAt: changedAt });

      await expect(repository.removeExpiredSessions(now as unknown as Date)).rejects.toThrow(InvalidAuthDataError);
      expect(await repository.findSession("abc")).not.toBeNull();
    },
  );

  // Issue #22 : les tentatives de connexion récentes, pour limiter leur nombre.
  it("enregistre les tentatives de connexion et rend, dans l'ordre, celles faites depuis une date", async () => {
    const repository = await create();
    await repository.addLoginAttempt(minute(10));
    await repository.addLoginAttempt(minute(2));
    await repository.addLoginAttempt(minute(5));

    expect(await repository.loginAttemptsSince(minute(5), 10)).toEqual([minute(5), minute(10)]);
    expect(await repository.loginAttemptsSince(minute(11), 10)).toEqual([]);
  });

  // Issue #25 : la lecture est bornée, et une tentative refusée peut être retirée seule.
  it("ne rend que les plus anciennes tentatives, dans la limite demandée", async () => {
    const repository = await create();
    for (const n of [9, 1, 5, 7]) await repository.addLoginAttempt(minute(n));

    expect(await repository.loginAttemptsSince(minute(0), 2)).toEqual([minute(1), minute(5)]);
  });

  it("retire une seule tentative, désignée par l'identifiant rendu à son ajout", async () => {
    const repository = await create();
    const first = await repository.addLoginAttempt(minute(1));
    const second = await repository.addLoginAttempt(minute(1));
    expect(second).not.toBe(first);

    await repository.removeLoginAttempt(second);

    expect(await repository.loginAttemptsSince(minute(0), 10)).toEqual([minute(1)]);
  });

  it.each([0, -1, 1.5, "2", null])("refuse une limite de lecture mal formée (%j)", async (limit) => {
    const repository = await create();

    await expect(repository.loginAttemptsSince(minute(0), limit as unknown as number)).rejects.toThrow(
      InvalidAuthDataError,
    );
  });

  it.each([0, -1, 1.5, "1", null])("refuse un identifiant de tentative mal formé (%j), sans rien supprimer", async (id) => {
    const repository = await create();
    await repository.addLoginAttempt(minute(1));

    await expect(repository.removeLoginAttempt(id as unknown as number)).rejects.toThrow(InvalidAuthDataError);
    expect(await repository.loginAttemptsSince(minute(0), 10)).toEqual([minute(1)]);
  });

  it("supprime les tentatives antérieures à une date, ou toutes", async () => {
    const repository = await create();
    for (const n of [1, 5, 9]) await repository.addLoginAttempt(minute(n));

    await repository.removeLoginAttemptsBefore(minute(5));
    expect(await repository.loginAttemptsSince(minute(0), 10)).toEqual([minute(5), minute(9)]);

    await repository.clearLoginAttempts();
    expect(await repository.loginAttemptsSince(minute(0), 10)).toEqual([]);
  });

  it.each([null, "2026-12-15", new Date("invalide")])(
    "refuse une date de tentative mal formée (%j), sans rien écrire ni supprimer",
    async (date) => {
      const repository = await create();
      await repository.addLoginAttempt(minute(1));

      await expect(repository.addLoginAttempt(date as unknown as Date)).rejects.toThrow(InvalidAuthDataError);
      await expect(repository.removeLoginAttemptsBefore(date as unknown as Date)).rejects.toThrow(InvalidAuthDataError);
      await expect(repository.loginAttemptsSince(date as unknown as Date, 10)).rejects.toThrow(InvalidAuthDataError);
      expect(await repository.loginAttemptsSince(minute(0), 10)).toEqual([minute(1)]);
    },
  );

  it.each([
    { hash: "", changedAt },
    { hash: 42, changedAt },
    { hash: "scrypt$a", changedAt: "2026-12-14" },
    { hash: "scrypt$a", changedAt: new Date("invalide") },
  ])("refuse d'écrire un mot de passe mal formé (%j), et n'écrit rien", async (password) => {
    const repository = await create();

    await expect(repository.savePassword(password as unknown as StoredPassword)).rejects.toThrow(InvalidAuthDataError);
    expect(await repository.getPassword()).toBeNull();
  });

  it.each([
    { tokenHash: "", expiresAt },
    { tokenHash: 1, expiresAt },
    { tokenHash: "abc", expiresAt: null },
  ])("refuse d'écrire une session mal formée (%j), et n'écrit rien", async (session) => {
    const repository = await create();

    await expect(repository.addSession(session as unknown as StoredSession)).rejects.toThrow(InvalidAuthDataError);
    expect(await repository.findSession("abc")).toBeNull();
  });
});
