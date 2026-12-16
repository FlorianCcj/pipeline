// `pnpm db:migrate` de bout en bout (D-37) : la commande que l'on lance avant le premier déploiement sur Turso.
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";

const run = promisify(execFile);
let dir: string | undefined;

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

async function migrateCommand(variables: Record<string, string>) {
  const env: NodeJS.ProcessEnv = { NODE_ENV: "test", PATH: process.env.PATH, HOME: process.env.HOME, ...variables };
  try {
    const { stdout, stderr } = await run("pnpm", ["-s", "db:migrate"], { env, timeout: 30_000 });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string };
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr };
  }
}

describe("pnpm db:migrate", () => {
  it("applique le schéma à la base de DATABASE_URL et annonce la version", async () => {
    dir = mkdtempSync(join(tmpdir(), "pipeline-migrate-command-"));
    const file = join(dir, "pipeline.db");
    const url = `file:${file}`;

    const first = await migrateCommand({ DATABASE_PROVIDER: "sqlite", DATABASE_FILE: file });
    const second = await migrateCommand({ DATABASE_PROVIDER: "sqlite", DATABASE_FILE: file });

    expect(first.code).toBe(0);
    expect(first.stdout).toMatch(new RegExp(`Schéma à jour : version \\d+ sur ${url.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}\\.`));
    expect(second.stdout).toBe(first.stdout);
    // pnpm echoes the command it runs on stderr; nothing else may be there (no Node warning, no error).
    const messages = first.stderr.split("\n").filter((line) => line !== "" && !line.startsWith("$ "));
    expect(messages).toEqual([]);
  }, 60_000);

  // D-41 : Turso est la base par défaut ; sans DATABASE_URL, la commande échoue au lieu d'écrire dans un fichier local.
  it("échoue sans DATABASE_URL, Turso étant la base par défaut", async () => {
    const result = await migrateCommand({});

    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/Schéma non appliqué : DATABASE_URL/);
  }, 60_000);

  it("échoue sans jeton pour une base Turso, en nommant DATABASE_AUTH_TOKEN", async () => {
    const result = await migrateCommand({ DATABASE_URL: "libsql://pipeline-org.turso.io" });

    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/Schéma non appliqué : DATABASE_AUTH_TOKEN est obligatoire/);
  }, 60_000);

  it("n'affiche jamais le jeton, même quand la base refuse la connexion", async () => {
    const result = await migrateCommand({ DATABASE_URL: "http://127.0.0.1:9", DATABASE_AUTH_TOKEN: "jeton-de-test-secret" });

    expect(result.code).toBe(1);
    expect(result.stdout + result.stderr).not.toMatch(/jeton-de-test-secret/);
  }, 60_000);
});
