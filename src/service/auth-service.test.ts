import { describe, expect, it, vi } from "vitest";
import { createInMemoryAuthRepository } from "@/data/auth-repository";
import type { AuthConfig } from "./auth-config";
import {
  CONFIRMATION_MISMATCH,
  createAuthService,
  PASSWORD_INCORRECT,
  PASSWORD_REQUIRED,
  PASSWORD_UNCHANGED,
  passwordTooShort,
  tooManyAttempts,
} from "./auth-service";
import { hashPassword, hashToken } from "./password";

const DAY = 24 * 60 * 60 * 1000;
const START = new Date("2026-12-14T09:00:00Z");

function setup(overrides: Partial<AuthConfig> = {}) {
  const config: AuthConfig = {
    mode: "rotation",
    password: "mot-de-passe-initial",
    passwordMaxAgeDays: 90,
    passwordMinLength: 12,
    sessionMaxAgeHours: 12,
    loginMaxAttempts: 5,
    loginWindowMinutes: 15,
    secureCookies: false,
    ...overrides,
  };
  let now = START;
  const repository = createInMemoryAuthRepository();
  const service = createAuthService({ config, repository, now: () => now });
  return {
    service,
    repository,
    advance: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
  };
}

async function loggedIn(context: ReturnType<typeof setup>, password = "mot-de-passe-initial") {
  const result = await context.service.login(password);
  if (!result.ok) throw new Error("login failed");
  return result.session.token;
}

describe("connexion", () => {
  // Lot 2 · critère 1 : sans connexion, toute page renvoie vers la connexion.
  it("demande la connexion sans jeton, avec un jeton inconnu ou expiré", async () => {
    const context = setup();
    const token = await loggedIn(context);

    expect(await context.service.access(undefined)).toBe("login");
    expect(await context.service.access("inconnu")).toBe("login");
    context.advance(13 * 60 * 60 * 1000);
    expect(await context.service.access(token)).toBe("login");
  });

  // Lot 2 · critère 1 : un mauvais mot de passe est refusé, aucune session n'est ouverte.
  it("refuse un mauvais mot de passe sans ouvrir de session", async () => {
    const { service, repository } = setup();
    const addSession = vi.spyOn(repository, "addSession");

    const result = await service.login("mauvais");

    expect(result).toEqual({ ok: false, errors: { password: PASSWORD_INCORRECT } });
    expect(addSession).not.toHaveBeenCalled();
  });

  it.each([undefined, null, 42, "", ["mot-de-passe-initial"]])("refuse une entrée invalide (%j)", async (input) => {
    const { service, repository } = setup();
    const addSession = vi.spyOn(repository, "addSession");

    const result = await service.login(input);

    expect(result.ok).toBe(false);
    expect(addSession).not.toHaveBeenCalled();
  });

  it("ouvre une session qui expire après la durée configurée", async () => {
    const { service } = setup({ mode: "fixed", sessionMaxAgeHours: 12 });

    const result = await service.login("mot-de-passe-initial");

    expect(result).toMatchObject({ ok: true, session: { expiresAt: new Date(START.getTime() + 12 * 60 * 60 * 1000) } });
  });

  it("annonce que le mot de passe est obligatoire", async () => {
    const { service } = setup();
    expect(await service.login("")).toEqual({ ok: false, errors: { password: PASSWORD_REQUIRED } });
  });

  // Issue #24 : les sessions expirées sont supprimées de la base, pas seulement ignorées.
  it("supprime les sessions expirées à la connexion suivante", async () => {
    const context = setup({ mode: "fixed", sessionMaxAgeHours: 12 });
    const expired = await loggedIn(context);
    context.advance(13 * 60 * 60 * 1000);
    const fresh = await loggedIn(context);

    expect(await context.repository.findSession(hashToken(expired))).toBeNull();
    expect(await context.repository.findSession(hashToken(fresh))).not.toBeNull();
  });

  it("ferme la session à la déconnexion", async () => {
    const context = setup({ mode: "fixed" });
    const token = await loggedIn(context);

    await context.service.logout(token);

    expect(await context.service.access(token)).toBe("login");
  });
});

describe("limite des tentatives de connexion", () => {
  const MINUTE = 60 * 1000;

  async function failTimes(context: ReturnType<typeof setup>, times: number) {
    for (let i = 0; i < times; i++) {
      expect(await context.service.login("mauvais")).toEqual({ ok: false, errors: { password: PASSWORD_INCORRECT } });
    }
  }

  // Issue #22 : au-delà de AUTH_LOGIN_MAX_ATTEMPTS tentatives dans la fenêtre, la connexion est refusée, même avec le bon mot de passe.
  it("refuse toute connexion après trop de tentatives, sans vérifier le mot de passe ni ouvrir de session", async () => {
    const context = setup();
    await failTimes(context, 5);
    const getPassword = vi.spyOn(context.repository, "getPassword");
    const addSession = vi.spyOn(context.repository, "addSession");

    const result = await context.service.login("mot-de-passe-initial");

    expect(result).toEqual({ ok: false, errors: { password: tooManyAttempts(15) } });
    expect(getPassword).not.toHaveBeenCalled();
    expect(addSession).not.toHaveBeenCalled();
  });

  it("annonce le délai avant la prochaine tentative possible", async () => {
    const context = setup();
    await failTimes(context, 5);
    context.advance(11 * MINUTE);

    expect(await context.service.login("mot-de-passe-initial")).toEqual({
      ok: false,
      errors: { password: tooManyAttempts(4) },
    });
    expect(tooManyAttempts(1)).toMatch(/1 minute\.$/);
    expect(tooManyAttempts(4)).toMatch(/4 minutes\.$/);
  });

  it("accepte de nouveau le bon mot de passe une fois la fenêtre passée", async () => {
    const context = setup();
    await failTimes(context, 5);
    context.advance(15 * MINUTE + 1);

    expect((await context.service.login("mot-de-passe-initial")).ok).toBe(true);
  });

  it("remet le compte à zéro après une connexion réussie", async () => {
    const context = setup();
    await failTimes(context, 4);
    await loggedIn(context);
    await failTimes(context, 4);

    expect((await context.service.login("mot-de-passe-initial")).ok).toBe(true);
  });

  it("ne compte pas une entrée vide ou invalide, qui ne vérifie aucun mot de passe", async () => {
    const context = setup();
    for (const input of ["", undefined, null, 42, ["a"]]) await context.service.login(input);
    for (const input of ["", undefined]) await context.service.login(input);
    const addLoginAttempt = vi.spyOn(context.repository, "addLoginAttempt");
    await context.service.login("");

    expect(addLoginAttempt).not.toHaveBeenCalled();
    expect((await context.service.login("mot-de-passe-initial")).ok).toBe(true);
  });

  // Issue #25 : une tentative refusée n'est pas gardée, et chaque tentative lit au plus AUTH_LOGIN_MAX_ATTEMPTS + 1 lignes.
  it("ne garde pas les tentatives refusées, quel que soit leur nombre", async () => {
    const context = setup();
    await failTimes(context, 5);
    for (let i = 0; i < 200; i++) await context.service.login("mauvais");

    expect(await context.repository.loginAttemptsSince(new Date(0), 1000)).toHaveLength(5);
  });

  it("borne chaque lecture à AUTH_LOGIN_MAX_ATTEMPTS + 1 tentatives", async () => {
    const context = setup({ loginMaxAttempts: 5 });
    const loginAttemptsSince = vi.spyOn(context.repository, "loginAttemptsSince");

    await failTimes(context, 5);
    for (let i = 0; i < 10; i++) await context.service.login("mauvais");

    expect(loginAttemptsSince.mock.calls.every(([, limit]) => limit === 6)).toBe(true);
  });

  it("n'allonge pas l'attente de celui qui insiste", async () => {
    const context = setup();
    await failTimes(context, 5);
    context.advance(5 * MINUTE);
    for (let i = 0; i < 50; i++) await context.service.login("mauvais");

    context.advance(10 * MINUTE + 1);

    expect((await context.service.login("mot-de-passe-initial")).ok).toBe(true);
  });

  it("ne vérifie pas plus de AUTH_LOGIN_MAX_ATTEMPTS mots de passe, même en parallèle", async () => {
    const context = setup({ loginMaxAttempts: 5 });
    const getPassword = vi.spyOn(context.repository, "getPassword");

    await Promise.all(Array.from({ length: 20 }, () => context.service.login("mauvais")));

    expect(getPassword.mock.calls.length).toBeLessThanOrEqual(5);
  });
});

describe("mode rotation", () => {
  // Lot 2 · critère 2 : à la première connexion, seul l'écran de changement est accessible.
  it("impose le changement à la première connexion", async () => {
    const context = setup();
    const token = await loggedIn(context);

    expect(await context.service.access(token)).toBe("change-password");
  });

  // Lot 2 · critère 2 : un nouveau mot de passe identique à l'ancien est refusé.
  it("refuse un nouveau mot de passe identique à l'ancien", async () => {
    const context = setup();
    const token = await loggedIn(context);
    const savePassword = vi.spyOn(context.repository, "savePassword");

    const result = await context.service.changePassword(token, {
      newPassword: "mot-de-passe-initial",
      confirmation: "mot-de-passe-initial",
    });

    expect(result).toEqual({ ok: false, errors: { newPassword: PASSWORD_UNCHANGED } });
    expect(savePassword).not.toHaveBeenCalled();
  });

  it("donne accès après le changement, puis le nouveau mot de passe remplace l'ancien", async () => {
    const context = setup();
    const token = await loggedIn(context);

    const result = await context.service.changePassword(token, {
      newPassword: "un nouveau mot de passe",
      confirmation: "un nouveau mot de passe",
    });

    expect(result).toEqual({ ok: true });
    expect(await context.service.access(token)).toBe("granted");
    expect(await context.service.login("mot-de-passe-initial")).toEqual({
      ok: false,
      errors: { password: PASSWORD_INCORRECT },
    });
    expect((await context.service.login("un nouveau mot de passe")).ok).toBe(true);
  });

  // Issue #24 : changer le mot de passe ferme toutes les autres sessions ; celle qui a fait le changement reste ouverte.
  it("ferme les autres sessions au changement de mot de passe", async () => {
    const context = setup();
    const current = await loggedIn(context);
    const other = await loggedIn(context);

    await context.service.changePassword(current, {
      newPassword: "un nouveau mot de passe",
      confirmation: "un nouveau mot de passe",
    });

    expect(await context.service.access(other)).toBe("login");
    expect(await context.repository.findSession(hashToken(other))).toBeNull();
    expect(await context.service.access(current)).toBe("granted");
  });

  it("garde les autres sessions quand le changement est refusé", async () => {
    const context = setup();
    const current = await loggedIn(context);
    const other = await loggedIn(context);

    await context.service.changePassword(current, { newPassword: "court", confirmation: "court" });

    expect(await context.repository.findSession(hashToken(other))).not.toBeNull();
  });

  // Lot 2 · critère 2 : un mot de passe plus vieux que AUTH_PASSWORD_MAX_AGE_DAYS impose le changement.
  it("impose le changement quand le mot de passe a dépassé sa durée de validité", async () => {
    const context = setup({ passwordMaxAgeDays: 90, sessionMaxAgeHours: 24 * 365 });
    await context.repository.savePassword({ hash: await hashPassword("un nouveau mot de passe"), changedAt: START });
    const token = await loggedIn(context, "un nouveau mot de passe");

    context.advance(89 * DAY);
    expect(await context.service.access(token)).toBe("granted");
    context.advance(2 * DAY);
    expect(await context.service.access(token)).toBe("change-password");
  });

  it("refuse un mot de passe trop court ou une confirmation différente", async () => {
    const context = setup({ passwordMinLength: 12 });
    const token = await loggedIn(context);

    expect(await context.service.changePassword(token, { newPassword: "court", confirmation: "court" })).toEqual({
      ok: false,
      errors: { newPassword: passwordTooShort(12) },
    });
    expect(
      await context.service.changePassword(token, {
        newPassword: "un nouveau mot de passe",
        confirmation: "un autre mot de passe",
      }),
    ).toEqual({ ok: false, errors: { confirmation: CONFIRMATION_MISMATCH } });
  });

  it.each([null, "texte", { newPassword: 42, confirmation: 42 }, { newPassword: ["a"], confirmation: "a" }])(
    "refuse une entrée de changement invalide (%j)",
    async (input) => {
      const context = setup();
      const token = await loggedIn(context);
      const savePassword = vi.spyOn(context.repository, "savePassword");

      const result = await context.service.changePassword(token, input);

      expect(result.ok).toBe(false);
      expect(savePassword).not.toHaveBeenCalled();
    },
  );

  it("refuse le changement sans session valide", async () => {
    const { service, repository } = setup();
    const savePassword = vi.spyOn(repository, "savePassword");

    const result = await service.changePassword("inconnu", {
      newPassword: "un nouveau mot de passe",
      confirmation: "un nouveau mot de passe",
    });

    expect(result.ok).toBe(false);
    expect(savePassword).not.toHaveBeenCalled();
  });
});

describe("mode fixed", () => {
  // Lot 2 · critère 3 : connexion avec AUTH_PASSWORD, aucun changement jamais demandé.
  it("donne accès avec AUTH_PASSWORD et ne demande jamais de changement", async () => {
    const context = setup({ mode: "fixed", sessionMaxAgeHours: 24 * 1000 });
    const token = await loggedIn(context);

    expect(await context.service.access(token)).toBe("granted");
    context.advance(400 * DAY);
    expect(await context.service.access(token)).toBe("granted");
  });

  it("refuse tout changement de mot de passe", async () => {
    const context = setup({ mode: "fixed" });
    const token = await loggedIn(context);

    const result = await context.service.changePassword(token, {
      newPassword: "un nouveau mot de passe",
      confirmation: "un nouveau mot de passe",
    });

    expect(result.ok).toBe(false);
  });
});

describe("mode off", () => {
  // Lot 2 · critère 4 : toutes les pages s'affichent sans connexion.
  it("donne accès sans jeton", async () => {
    const { service } = setup({ mode: "off", password: null });

    expect(await service.access(undefined)).toBe("granted");
  });
});
