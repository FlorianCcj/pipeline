import "server-only";
import { env, type EnvReader } from "@/config";

export type AuthMode = "rotation" | "fixed" | "off";
const MODES: readonly AuthMode[] = ["rotation", "fixed", "off"];

export interface AuthConfig {
  /** AUTH_MODE (D-05): rotation (default), fixed or off. */
  mode: AuthMode;
  /** AUTH_PASSWORD (D-04): required in rotation and fixed modes (D-12), null in off mode. */
  password: string | null;
  /** AUTH_PASSWORD_MAX_AGE_DAYS (D-06), default 90. */
  passwordMaxAgeDays: number;
  /** AUTH_PASSWORD_MIN_LENGTH, default 12: minimum length of AUTH_PASSWORD and of a new password (D-34). */
  passwordMinLength: number;
  /** AUTH_SESSION_MAX_AGE_HOURS, default 12: a session expires after this time. */
  sessionMaxAgeHours: number;
  /** AUTH_LOGIN_MAX_ATTEMPTS, default 5: login attempts allowed per window (D-36). */
  loginMaxAttempts: number;
  /** AUTH_LOGIN_WINDOW_MINUTES, default 15: the sliding window those attempts are counted in (D-36). */
  loginWindowMinutes: number;
  /** Session cookie sent over HTTPS only, in production (NODE_ENV). */
  secureCookies: boolean;
}

/** Wrong authentication settings: the app must not start (D-12). */
export class AuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthConfigError";
  }
}

function positiveInteger(reader: EnvReader, name: string, fallback: number): number {
  const value = reader.get(name);
  if (value === undefined) return fallback;
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new AuthConfigError(`${name} doit être un entier positif (reçu : « ${value} »).`);
  }
  return Number(value);
}

/** Picks from the environment only what authentication needs, and checks it. */
export function readAuthConfig(reader: EnvReader = env): AuthConfig {
  const rawMode = reader.get("AUTH_MODE") ?? "rotation";
  if (!MODES.includes(rawMode as AuthMode)) {
    throw new AuthConfigError(`AUTH_MODE doit valoir rotation, fixed ou off (reçu : « ${rawMode} »).`);
  }
  const mode = rawMode as AuthMode;

  const password = reader.get("AUTH_PASSWORD") ?? null;
  if (mode !== "off" && password === null) {
    throw new AuthConfigError(
      `La variable d'environnement AUTH_PASSWORD est obligatoire quand AUTH_MODE vaut ${mode} : l'application ne démarre pas sans elle.`,
    );
  }

  // AUTH_PASSWORD opens the app (for good in fixed mode): it is held to the same minimum length as a new one (#23).
  const passwordMinLength = positiveInteger(reader, "AUTH_PASSWORD_MIN_LENGTH", 12);
  if (mode !== "off" && password !== null && password.length < passwordMinLength) {
    throw new AuthConfigError(
      `AUTH_PASSWORD doit contenir au moins ${passwordMinLength} caractères (AUTH_PASSWORD_MIN_LENGTH) : l'application ne démarre pas avec un mot de passe plus court.`,
    );
  }

  return {
    mode,
    password: mode === "off" ? null : password,
    passwordMaxAgeDays: positiveInteger(reader, "AUTH_PASSWORD_MAX_AGE_DAYS", 90),
    passwordMinLength,
    sessionMaxAgeHours: positiveInteger(reader, "AUTH_SESSION_MAX_AGE_HOURS", 12),
    loginMaxAttempts: positiveInteger(reader, "AUTH_LOGIN_MAX_ATTEMPTS", 5),
    loginWindowMinutes: positiveInteger(reader, "AUTH_LOGIN_WINDOW_MINUTES", 15),
    secureCookies: reader.get("NODE_ENV") === "production",
  };
}
