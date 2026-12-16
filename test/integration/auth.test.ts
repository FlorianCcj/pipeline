// Authentification de bout en bout : service et vraie base SQLite.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSqlAuthRepository } from "@/data/auth-repository";
import { migrate, openDatabase } from "@/data/database";
import type { AuthConfig } from "@/service/auth-config";
import { createAuthService, PASSWORD_INCORRECT, tooManyAttempts } from "@/service/auth-service";

let dir: string;
const clients: Client[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pipeline-auth-integration-"));
});

afterEach(() => {
  while (clients.length > 0) clients.pop()?.close();
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const config: AuthConfig = {
  mode: "rotation",
  password: "mot-de-passe-initial",
  passwordMaxAgeDays: 90,
  passwordMinLength: 12,
  sessionMaxAgeHours: 12,
  loginMaxAttempts: 5,
  loginWindowMinutes: 15,
  secureCookies: false,
};

async function startApp(overrides: Partial<AuthConfig> = {}) {
  const client = openDatabase({ url: `file:${join(dir, "pipeline.db")}` });
  clients.push(client);
  await migrate(client);
  return createAuthService({ config: { ...config, ...overrides }, repository: createSqlAuthRepository(async () => client) });
}

describe("authentification", () => {
  // Lot 2 · critère 1 : un mauvais mot de passe est refusé, l'accès reste fermé.
  it("refuse un mauvais mot de passe", async () => {
    const service = await startApp();

    expect(await service.login("mauvais")).toEqual({ ok: false, errors: { password: PASSWORD_INCORRECT } });
    expect(await service.access(undefined)).toBe("login");
  });

  // Lot 2 · critère 2 : changement imposé à la première connexion ; le nouveau mot de passe survit au redémarrage.
  it("impose le changement à la première connexion et garde le nouveau mot de passe après redémarrage", async () => {
    const first = await startApp();
    const login = await first.login("mot-de-passe-initial");
    if (!login.ok) throw new Error("login failed");
    expect(await first.access(login.session.token)).toBe("change-password");
    expect(
      await first.changePassword(login.session.token, {
        newPassword: "un nouveau mot de passe",
        confirmation: "un nouveau mot de passe",
      }),
    ).toEqual({ ok: true });

    const second = await startApp();

    expect(await second.access(login.session.token)).toBe("granted");
    expect((await second.login("mot-de-passe-initial")).ok).toBe(false);
    expect((await second.login("un nouveau mot de passe")).ok).toBe(true);
  });

  // Issue #24 : après un changement de mot de passe, une session ouverte ailleurs (volée) ne donne plus accès.
  it("ferme les autres sessions au changement de mot de passe, même après redémarrage", async () => {
    const first = await startApp();
    const mine = await first.login("mot-de-passe-initial");
    const stolen = await first.login("mot-de-passe-initial");
    if (!mine.ok || !stolen.ok) throw new Error("login failed");

    await first.changePassword(mine.session.token, {
      newPassword: "un nouveau mot de passe",
      confirmation: "un nouveau mot de passe",
    });
    const second = await startApp();

    expect(await second.access(stolen.session.token)).toBe("login");
    expect(await second.access(mine.session.token)).toBe("granted");
  });

  // Issue #22 : la limite des tentatives survit à un redémarrage (elle est en base).
  it("refuse la connexion après trop de tentatives, même après redémarrage", async () => {
    const first = await startApp({ mode: "fixed" });
    for (let i = 0; i < 5; i++) await first.login("mauvais");

    const second = await startApp({ mode: "fixed" });

    expect(await second.login("mot-de-passe-initial")).toEqual({
      ok: false,
      errors: { password: expect.stringMatching(/^Trop de tentatives/) },
    });
    expect(tooManyAttempts(15)).toMatch(/15 minutes/);
  });

  // Issue #25 : les refus ne s'accumulent pas dans la base.
  it("ne garde en base que les tentatives vérifiées", async () => {
    const service = await startApp({ mode: "fixed" });
    for (let i = 0; i < 60; i++) await service.login("mauvais");

    const { rows } = await clients[0].execute("SELECT COUNT(*) AS count FROM auth_login_attempts");
    expect(Number(rows[0].count)).toBe(5);
  });

  // Lot 2 · critère 3 : en mode fixed, l'accès est donné sans changement.
  it("donne accès directement en mode fixed", async () => {
    const service = await startApp({ mode: "fixed" });
    const login = await service.login("mot-de-passe-initial");
    if (!login.ok) throw new Error("login failed");

    expect(await service.access(login.session.token)).toBe("granted");
  });
});

describe("démarrage", () => {
  // Lot 2 · critère 5 : sans AUTH_PASSWORD en mode rotation ou fixed, l'app refuse de démarrer en nommant AUTH_PASSWORD.
  it.each(["rotation", "fixed", ""])("refuse de démarrer en mode « %s » sans AUTH_PASSWORD", async (mode) => {
    vi.stubEnv("AUTH_MODE", mode);
    vi.stubEnv("AUTH_PASSWORD", "");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { register } = await import("@/instrumentation");

    await register();

    expect(exit).toHaveBeenCalledWith(1);
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/AUTH_PASSWORD/));
  });

  // Lot 2 · critère 4 : en mode off, l'app démarre sans mot de passe.
  it("démarre en mode off sans AUTH_PASSWORD", async () => {
    vi.stubEnv("AUTH_MODE", "off");
    vi.stubEnv("AUTH_PASSWORD", "");
    vi.stubEnv("DATABASE_PROVIDER", "sqlite");
    const { register } = await import("@/instrumentation");

    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);

    await register();

    expect(exit).not.toHaveBeenCalled();
  });

  // D-41 : une base mal configurée arrête le serveur au démarrage, au lieu de faire échouer chaque page.
  it("refuse de démarrer sans DATABASE_URL quand la base est Turso (par défaut)", async () => {
    vi.stubEnv("AUTH_MODE", "off");
    vi.stubEnv("DATABASE_PROVIDER", "");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { register } = await import("@/instrumentation");

    await register();

    expect(exit).toHaveBeenCalledWith(1);
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/DATABASE_URL/));
  });

  it("démarre sur SQLite quand DATABASE_PROVIDER vaut sqlite", async () => {
    vi.stubEnv("AUTH_MODE", "off");
    vi.stubEnv("DATABASE_PROVIDER", "sqlite");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    const { register } = await import("@/instrumentation");

    await register();

    expect(exit).not.toHaveBeenCalled();
  });
});
