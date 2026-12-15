import { describe, expect, it } from "vitest";
import { createEnvReader } from "@/config/env";
import { AuthConfigError, readAuthConfig } from "./auth-config";

const read = (vars: Record<string, string>) => readAuthConfig(createEnvReader(vars));

describe("configuration de l'authentification", () => {
  it("vaut rotation, 90 jours, par défaut", () => {
    expect(read({ AUTH_PASSWORD: "un secret assez long" })).toMatchObject({
      mode: "rotation",
      password: "un secret assez long",
      passwordMaxAgeDays: 90,
    });
  });

  // Issue #22 : 5 tentatives de connexion par fenêtre de 15 minutes, par défaut.
  it("limite les tentatives de connexion par défaut, et lit leurs réglages", () => {
    expect(read({ AUTH_PASSWORD: "un secret assez long" })).toMatchObject({ loginMaxAttempts: 5, loginWindowMinutes: 15 });
    expect(
      read({ AUTH_PASSWORD: "un secret assez long", AUTH_LOGIN_MAX_ATTEMPTS: "3", AUTH_LOGIN_WINDOW_MINUTES: "60" }),
    ).toMatchObject({ loginMaxAttempts: 3, loginWindowMinutes: 60 });
  });

  it("lit le mode, la durée de validité, la longueur minimale et la durée de session", () => {
    const config = read({
      AUTH_MODE: "fixed",
      AUTH_PASSWORD: "un secret assez long",
      AUTH_PASSWORD_MAX_AGE_DAYS: "30",
      AUTH_PASSWORD_MIN_LENGTH: "8",
      AUTH_SESSION_MAX_AGE_HOURS: "2",
    });

    expect(config).toMatchObject({
      mode: "fixed",
      passwordMaxAgeDays: 30,
      passwordMinLength: 8,
      sessionMaxAgeHours: 2,
    });
  });

  // Lot 2 · critère 5 : sans AUTH_PASSWORD en mode rotation ou fixed, l'app refuse de démarrer en nommant AUTH_PASSWORD.
  it.each(["rotation", "fixed"])("refuse le mode %s sans AUTH_PASSWORD, en nommant la variable", (mode) => {
    expect(() => read({ AUTH_MODE: mode })).toThrow(AuthConfigError);
    expect(() => read({ AUTH_MODE: mode })).toThrow(/AUTH_PASSWORD/);
  });

  it("refuse le mode par défaut sans AUTH_PASSWORD", () => {
    expect(() => read({})).toThrow(/AUTH_PASSWORD/);
  });

  // Issue #23 : AUTH_PASSWORD respecte la même longueur minimale qu'un nouveau mot de passe.
  it.each(["rotation", "fixed"])(
    "refuse le mode %s avec un AUTH_PASSWORD plus court que AUTH_PASSWORD_MIN_LENGTH, en nommant les deux variables",
    (mode) => {
      const tooShort = () => read({ AUTH_MODE: mode, AUTH_PASSWORD: "a" });
      expect(tooShort).toThrow(AuthConfigError);
      expect(tooShort).toThrow(/AUTH_PASSWORD .*12.*AUTH_PASSWORD_MIN_LENGTH/);
      expect(() => read({ AUTH_MODE: mode, AUTH_PASSWORD: "onze-carac." })).toThrow(AuthConfigError);
      expect(read({ AUTH_MODE: mode, AUTH_PASSWORD: "douze-caract" }).password).toBe("douze-caract");
    },
  );

  it("applique la longueur minimale configurée à AUTH_PASSWORD", () => {
    expect(() => read({ AUTH_PASSWORD: "un secret assez long", AUTH_PASSWORD_MIN_LENGTH: "30" })).toThrow(/30/);
    expect(read({ AUTH_PASSWORD: "court123", AUTH_PASSWORD_MIN_LENGTH: "8" }).password).toBe("court123");
  });

  it("accepte le mode off sans mot de passe", () => {
    expect(read({ AUTH_MODE: "off" })).toMatchObject({ mode: "off", password: null });
  });

  it("refuse un mode inconnu en nommant AUTH_MODE", () => {
    expect(() => read({ AUTH_MODE: "open", AUTH_PASSWORD: "un secret assez long" })).toThrow(/AUTH_MODE/);
  });

  it.each([
    "AUTH_PASSWORD_MAX_AGE_DAYS",
    "AUTH_PASSWORD_MIN_LENGTH",
    "AUTH_SESSION_MAX_AGE_HOURS",
    "AUTH_LOGIN_MAX_ATTEMPTS",
    "AUTH_LOGIN_WINDOW_MINUTES",
  ])(
    "refuse une valeur de %s qui n'est pas un entier positif",
    (name) => {
      expect(() => read({ AUTH_PASSWORD: "un secret assez long", [name]: "-3" })).toThrow(new RegExp(name));
      expect(() => read({ AUTH_PASSWORD: "un secret assez long", [name]: "abc" })).toThrow(new RegExp(name));
    },
  );
});
