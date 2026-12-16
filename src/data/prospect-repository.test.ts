import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEnvReader } from "@/config/env";
import {
  DEFAULT_SQLITE_FILE,
  lazyDatabase,
  migrate,
  openDatabase,
  readDatabaseConfig,
  DatabaseConfigError,
} from "./database";
import {
  createInMemoryProspectRepository,
  createSqlProspectRepository,
  InvalidProspectError,
} from "./prospect-repository";
import { type NewProspect, type ProspectChanges, type ProspectRepository, type Stage } from "@/domain";

const changes: ProspectChanges = {
  lastName: "Martin",
  firstName: "Claire",
  birthDate: "1985-04-12",
  emails: [],
  phones: [],
};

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

  // Issue #11 : un nom démesuré n'est jamais écrit.
  it("refuse d'écrire un nom de plus de 1000 caractères, et n'écrit rien", async () => {
    const repository = await create();

    await expect(repository.add({ lastName: "x".repeat(1001), firstName: null })).rejects.toThrow(InvalidProspectError);
    expect(await repository.list()).toEqual([]);
  });

  it("n'écrit que les champs connus", async () => {
    const repository = await create();
    const withExtra = { lastName: "Martin", firstName: null, admin: true } as unknown as NewProspect;

    const prospect = await repository.add(withExtra);

    expect(Object.keys(prospect).sort()).toEqual(["firstName", "id", "lastName", "stage"]);
    expect(Object.keys((await repository.list())[0]).sort()).toEqual(["firstName", "id", "lastName", "stage"]);
  });

  it("trie la liste par nom puis par prénom", async () => {
    const repository = await create();
    await repository.add({ lastName: "Martin", firstName: "Paul" });
    await repository.add({ lastName: "Bernard", firstName: "Zoé" });
    await repository.add({ lastName: "Martin", firstName: "Claire" });

    const names = (await repository.list()).map((p) => `${p.lastName} ${p.firstName}`);

    expect(names).toEqual(["Bernard Zoé", "Martin Claire", "Martin Paul"]);
  });

  it("ouvre la fiche d'un prospect, vide au départ", async () => {
    const repository = await create();
    const { id } = await repository.add({ lastName: "Martin", firstName: "Claire" });

    expect(await repository.get(id)).toEqual({
      id,
      lastName: "Martin",
      firstName: "Claire",
      stage: "nouveau",
      birthDate: null,
      emails: [],
      phones: [],
    });
    expect(await repository.get("inconnu")).toBeNull();
  });

  it("remplace la fiche, mails et téléphones dans l'ordre", async () => {
    const repository = await create();
    const { id } = await repository.add({ lastName: "Martin", firstName: "Claire" });

    await repository.update(id, { ...changes, emails: ["a@exemple.fr", "b@exemple.fr"], phones: ["0611111111"] });
    const updated = await repository.update(id, {
      ...changes,
      lastName: "Durand",
      emails: ["c@exemple.fr", "a@exemple.fr"],
      phones: [],
    });

    const expected = {
      id,
      ...changes,
      lastName: "Durand",
      stage: "nouveau",
      emails: ["c@exemple.fr", "a@exemple.fr"],
      phones: [],
    };
    expect(updated).toEqual(expected);
    expect(await repository.get(id)).toEqual(expected);
    expect(await repository.list()).toEqual([{ id, lastName: "Durand", firstName: "Claire", stage: "nouveau" }]);
  });

  it("ne modifie rien pour un identifiant inconnu", async () => {
    const repository = await create();

    expect(await repository.update("inconnu", changes)).toBeNull();
    expect(await repository.list()).toEqual([]);
  });

  it("efface un prospect et toute sa fiche", async () => {
    const repository = await create();
    const { id } = await repository.add({ lastName: "Martin", firstName: "Claire" });
    const other = await repository.add({ lastName: "Bernard", firstName: null });
    await repository.update(id, { ...changes, emails: ["a@exemple.fr"], phones: ["0611111111"] });

    expect(await repository.remove(id)).toBe(true);
    expect(await repository.remove(id)).toBe(false);

    expect(await repository.get(id)).toBeNull();
    expect(await repository.list()).toEqual([other]);
  });

  it.each([
    ["un nom vide", { lastName: "" }],
    ["une date de naissance mal formée", { birthDate: "12/04/1985" }],
    ["des mails qui ne sont pas une liste", { emails: "a@exemple.fr" }],
    ["un mail vide", { emails: [""] }],
    ["un téléphone qui n'est pas du texte", { phones: [611111111] }],
    // Issue #11 : la base n'accepte pas un texte démesuré, même si le service l'a laissé passer.
    ["un nom de plus de 1000 caractères", { lastName: "x".repeat(1001) }],
    ["un prénom de plus de 1000 caractères", { firstName: "x".repeat(1001) }],
    ["plus de 50 mails", { emails: Array.from({ length: 51 }, (_, i) => `m${i}@exemple.fr`) }],
    ["un téléphone de plus de 1000 caractères", { phones: ["0".repeat(1001)] }],
  ])("refuse d'écrire une fiche avec %s, et n'écrit rien", async (_label, malformed) => {
    const repository = await create();
    const { id } = await repository.add({ lastName: "Martin", firstName: "Claire" });
    const before = await repository.get(id);

    await expect(
      repository.update(id, { ...changes, ...malformed } as unknown as ProspectChanges),
    ).rejects.toThrow(InvalidProspectError);
    expect(await repository.get(id)).toEqual(before);
  });

  it("place un nouveau prospect à l'étape Nouveau", async () => {
    const repository = await create();

    expect(await repository.add({ lastName: "Martin", firstName: null })).toMatchObject({ stage: "nouveau" });
  });

  it("change l'étape d'un prospect", async () => {
    const repository = await create();
    const { id } = await repository.add({ lastName: "Martin", firstName: "Claire" });

    expect(await repository.setStage(id, "contacte")).toMatchObject({ id, stage: "contacte" });
    expect(await repository.get(id)).toMatchObject({ stage: "contacte" });
    expect(await repository.list()).toMatchObject([{ id, stage: "contacte" }]);
    expect(await repository.setStage("inconnu", "contacte")).toBeNull();
  });

  it.each(["gagnee", "", 3, null])("refuse d'écrire l'étape %j, et ne change rien", async (stage) => {
    const repository = await create();
    const { id } = await repository.add({ lastName: "Martin", firstName: "Claire" });

    await expect(repository.setStage(id, stage as unknown as Stage)).rejects.toThrow(InvalidProspectError);
    expect(await repository.get(id)).toMatchObject({ stage: "nouveau" });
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
  // D-41 : Turso par défaut ; DATABASE_PROVIDER=sqlite bascule sur un fichier local.
  it("utilise Turso par défaut, et refuse sans DATABASE_URL en nommant DATABASE_URL et DATABASE_PROVIDER", () => {
    const read = () => readDatabaseConfig(createEnvReader({}));
    expect(read).toThrow(DatabaseConfigError);
    expect(read).toThrow(/DATABASE_URL.*DATABASE_PROVIDER=sqlite/);
  });

  it("utilise le fichier SQLite pipeline.db quand DATABASE_PROVIDER vaut sqlite", () => {
    expect(readDatabaseConfig(createEnvReader({ DATABASE_PROVIDER: "sqlite" }))).toEqual({
      url: "file:pipeline.db",
      authToken: undefined,
    });
    expect(DEFAULT_SQLITE_FILE).toBe("pipeline.db");
  });

  it("lit le fichier SQLite dans DATABASE_FILE, ou une base en mémoire", () => {
    const read = (file: string) => readDatabaseConfig(createEnvReader({ DATABASE_PROVIDER: "sqlite", DATABASE_FILE: file }));
    expect(read("data/essai.db").url).toBe("file:data/essai.db");
    expect(read(":memory:").url).toBe(":memory:");
  });

  it("bascule entre Turso et SQLite par la seule variable DATABASE_PROVIDER", () => {
    const both = {
      DATABASE_URL: "libsql://pipeline-org.turso.io",
      DATABASE_AUTH_TOKEN: "valeur-du-jeton-42",
      DATABASE_FILE: "local.db",
    };

    expect(readDatabaseConfig(createEnvReader({ ...both, DATABASE_PROVIDER: "turso" }))).toEqual({
      url: "libsql://pipeline-org.turso.io",
      authToken: "valeur-du-jeton-42",
    });
    expect(readDatabaseConfig(createEnvReader(both))).toEqual(
      readDatabaseConfig(createEnvReader({ ...both, DATABASE_PROVIDER: "turso" })),
    );
    expect(readDatabaseConfig(createEnvReader({ ...both, DATABASE_PROVIDER: "sqlite" }))).toEqual({
      url: "file:local.db",
      authToken: undefined,
    });
  });

  it.each(["postgres", "SQLite", "file"])("refuse un DATABASE_PROVIDER inconnu (%s), en le nommant", (provider) => {
    const read = () => readDatabaseConfig(createEnvReader({ DATABASE_PROVIDER: provider, DATABASE_FILE: "x.db" }));
    expect(read).toThrow(DatabaseConfigError);
    expect(read).toThrow(/DATABASE_PROVIDER.*turso.*sqlite/);
  });

  it.each(["file:pipeline.db", ":memory:"])("refuse une base SQLite (%s) dans DATABASE_URL en mode turso", (url) => {
    const read = () => readDatabaseConfig(createEnvReader({ DATABASE_URL: url }));
    expect(read).toThrow(DatabaseConfigError);
    expect(read).toThrow(/DATABASE_PROVIDER=sqlite/);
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

  // Turso : une base distante sans jeton est refusée au premier accès, en nommant la variable (D-41).
  it.each(["libsql://pipeline-org.turso.io", "https://pipeline-org.turso.io", "wss://pipeline-org.turso.io"])(
    "refuse la base distante %s sans DATABASE_AUTH_TOKEN",
    (url) => {
      const read = () => readDatabaseConfig(createEnvReader({ DATABASE_URL: url }));
      expect(read).toThrow(DatabaseConfigError);
      expect(read).toThrow(/DATABASE_AUTH_TOKEN/);
    },
  );

  it("accepte un jeton passé dans l'URL, et un serveur libSQL local sans jeton", () => {
    for (const url of ["libsql://pipeline-org.turso.io?authToken=abc", "http://127.0.0.1:8080", "ws://localhost:8080"]) {
      expect(readDatabaseConfig(createEnvReader({ DATABASE_URL: url })).url).toBe(url);
    }
  });

  // Issue #26 : http:// et ws:// ne transportent pas le jeton sans TLS hors de la machine.
  it.each([
    "http://pipeline-org.turso.io",
    "ws://pipeline-org.turso.io",
    "http://192.168.1.10:8080",
    "http://localhost.example.com:8080",
  ])("refuse %s, qui n'est pas un serveur local, même avec un jeton", (url) => {
    for (const token of [undefined, "valeur-du-jeton-42"]) {
      const read = () => readDatabaseConfig(createEnvReader({ DATABASE_URL: url, DATABASE_AUTH_TOKEN: token }));
      expect(read).toThrow(DatabaseConfigError);
      expect(read).toThrow(/DATABASE_URL.*(localhost|127\.0\.0\.1)/);
      expect(read).not.toThrow(/valeur-du-jeton-42/);
    }
  });

  it.each(["http://localhost:8080", "http://127.0.0.1:8080", "http://[::1]:8080", "ws://localhost:8080"])(
    "accepte le serveur libSQL local %s",
    (url) => {
      expect(readDatabaseConfig(createEnvReader({ DATABASE_URL: url })).url).toBe(url);
    },
  );

  it.each(["pipeline.db", "postgres://admin:motdepasse@db.example.com/pipeline", "libsql:"])(
    "refuse une DATABASE_URL de format inconnu (%s), sans afficher ses identifiants",
    (url) => {
      const read = () => readDatabaseConfig(createEnvReader({ DATABASE_URL: url, DATABASE_AUTH_TOKEN: "jeton" }));
      expect(read).toThrow(DatabaseConfigError);
      expect(read).toThrow(/DATABASE_URL/);
      expect(read).not.toThrow(/motdepasse|admin|jeton/);
    },
  );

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
