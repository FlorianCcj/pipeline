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
