import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEnvReader } from "@/config/env";
import {
  DEFAULT_DATABASE_URL,
  lazyDatabase,
  migrate,
  openDatabase,
  readDatabaseConfig,
} from "./database";
import {
  createInMemoryProspectRepository,
  createSqlProspectRepository,
  InvalidProspectError,
  type NewProspect,
  type ProspectRepository,
} from "./prospect-repository";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

async function openTemporaryDatabase(): Promise<Client> {
  const dir = mkdtempSync(join(tmpdir(), "pipeline-data-"));
  const client = openDatabase({ url: `file:${join(dir, "test.db")}` });
  await migrate(client);
  cleanups.push(() => {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return client;
}

// The same contract for every implementation of the repository.
const implementations: Array<[string, () => Promise<ProspectRepository>]> = [
  [
    "SQLite",
    async () => {
      const client = await openTemporaryDatabase();
      return createSqlProspectRepository(async () => client);
    },
  ],
  ["en mémoire", async () => createInMemoryProspectRepository()],
];

describe.each(implementations)("dépôt de prospects (%s)", (_name, create) => {
  it("renvoie une liste vide au départ", async () => {
    const repository = await create();

    expect(await repository.list()).toEqual([]);
  });

  it("enregistre un prospect et lui donne un identifiant", async () => {
    const repository = await create();

    const prospect = await repository.add({ lastName: "Martin", firstName: "Claire" });

    expect(prospect.id).toEqual(expect.any(String));
    expect(await repository.list()).toEqual([prospect]);
  });

  it("enregistre un prospect sans prénom", async () => {
    const repository = await create();

    await repository.add({ lastName: "Martin", firstName: null });

    expect(await repository.list()).toMatchObject([{ lastName: "Martin", firstName: null }]);
  });

  it("refuse d'écrire un prospect sans nom, et n'écrit rien", async () => {
    const repository = await create();

    await expect(repository.add({ lastName: "  ", firstName: null })).rejects.toThrow(InvalidProspectError);
    expect(await repository.list()).toEqual([]);
  });

  it("refuse d'écrire un prénom qui n'est ni du texte ni null, et n'écrit rien", async () => {
    const repository = await create();
    const malformed = { lastName: "Martin", firstName: 42 } as unknown as NewProspect;

    await expect(repository.add(malformed)).rejects.toThrow(InvalidProspectError);
    expect(await repository.list()).toEqual([]);
  });

  it("n'écrit que les champs connus", async () => {
    const repository = await create();
    const withExtra = { lastName: "Martin", firstName: null, admin: true } as unknown as NewProspect;

    const prospect = await repository.add(withExtra);

    expect(Object.keys(prospect).sort()).toEqual(["firstName", "id", "lastName"]);
    expect(Object.keys((await repository.list())[0]).sort()).toEqual(["firstName", "id", "lastName"]);
  });

  it("trie la liste par nom puis par prénom", async () => {
    const repository = await create();
    await repository.add({ lastName: "Martin", firstName: "Paul" });
    await repository.add({ lastName: "Bernard", firstName: "Zoé" });
    await repository.add({ lastName: "Martin", firstName: "Claire" });

    const names = (await repository.list()).map((p) => `${p.lastName} ${p.firstName}`);

    expect(names).toEqual(["Bernard Zoé", "Martin Claire", "Martin Paul"]);
  });

  // Issue #9 : les noms accentués se trient à la française, quelle que soit l'implémentation.
  it("trie les noms accentués à la française", async () => {
    const repository = await create();
    for (const lastName of ["Zoé", "Émile", "Eric", "élodie", "Bernard"]) {
      await repository.add({ lastName, firstName: null });
    }

    const names = (await repository.list()).map((p) => p.lastName);

    expect(names).toEqual(["Bernard", "élodie", "Émile", "Eric", "Zoé"]);
  });
});

describe("configuration de la base", () => {
  it("utilise un fichier SQLite local par défaut", () => {
    expect(readDatabaseConfig(createEnvReader({}))).toEqual({ url: DEFAULT_DATABASE_URL, authToken: undefined });
    expect(DEFAULT_DATABASE_URL).toBe("file:pipeline.db");
  });

  // Lot 1 · critère 4 : passer à une base managée ne change que la configuration.
  it("lit l'URL et le jeton d'une base managée dans l'environnement", () => {
    const config = readDatabaseConfig(
      createEnvReader({
        DATABASE_URL: "https://pipeline-example.turso.io",
        DATABASE_AUTH_TOKEN: "token",
        AUTH_PASSWORD: "not-for-the-database",
      }),
    );

    expect(config).toEqual({ url: "https://pipeline-example.turso.io", authToken: "token" });
  });

  // Lot 1 · critère 4 : passer à une base managée ne change que la configuration.
  it("ouvre un client distant pour une URL de base managée", () => {
    const client = openDatabase({ url: "https://pipeline-example.turso.io", authToken: "token" });
    cleanups.push(() => client.close());

    expect(client.protocol).toBe("http");
  });
});

describe("ouverture de la base", () => {
  const client = {} as Client;

  it("ouvre la base au premier appel puis réutilise la même connexion", async () => {
    const open = vi.fn(async () => client);
    const getDatabase = lazyDatabase(open);

    expect(open).not.toHaveBeenCalled();
    expect(await getDatabase()).toBe(client);
    expect(await getDatabase()).toBe(client);
    expect(open).toHaveBeenCalledOnce();
  });

  // Issue #8 : un échec d'ouverture ne doit pas bloquer l'app jusqu'au prochain démarrage.
  it("réessaie d'ouvrir la base après un échec", async () => {
    const open = vi
      .fn<() => Promise<Client>>()
      .mockRejectedValueOnce(new Error("base injoignable"))
      .mockResolvedValue(client);
    const getDatabase = lazyDatabase(open);

    await expect(getDatabase()).rejects.toThrow("base injoignable");
    expect(await getDatabase()).toBe(client);
    expect(open).toHaveBeenCalledTimes(2);
  });
});
