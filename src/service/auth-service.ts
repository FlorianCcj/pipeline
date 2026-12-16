import "server-only";
import type { AuthRepository } from "@/domain";
import type { AuthConfig, AuthMode } from "./auth-config";
import { hashPassword, hashToken, newSessionToken, sameText, verifyPassword } from "./password";

export const PASSWORD_REQUIRED = "Le mot de passe est obligatoire.";
export const PASSWORD_INCORRECT = "Mot de passe incorrect.";
export const PASSWORD_UNCHANGED = "Le nouveau mot de passe doit être différent de l'ancien.";
export const CONFIRMATION_MISMATCH = "Les deux mots de passe ne sont pas identiques.";
export const CHANGE_NOT_ALLOWED = "Le changement de mot de passe n'est pas disponible.";
export const SESSION_EXPIRED = "Votre session a expiré : reconnectez-vous.";
export const passwordTooShort = (length: number) => `Le mot de passe doit contenir au moins ${length} caractères.`;
export const tooManyAttempts = (minutes: number) =>
  `Trop de tentatives de connexion : réessayez dans ${minutes} minute${minutes > 1 ? "s" : ""}.`;

/** What the holder of a session token may do. */
export type Access = "granted" | "login" | "change-password";

export interface Session {
  token: string;
  expiresAt: Date;
}

export type LoginResult = { ok: true; session: Session } | { ok: false; errors: { password: string } };

export type ChangePasswordErrors = { newPassword?: string; confirmation?: string; form?: string };
export type ChangePasswordResult = { ok: true } | { ok: false; errors: ChangePasswordErrors };

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

interface Dependencies {
  config: AuthConfig;
  repository: AuthRepository;
  now?: () => Date;
}

function record(input: unknown): Record<string, unknown> {
  return (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
}

export function createAuthService({ config, repository, now = () => new Date() }: Dependencies) {
  /** The password that opens the app now: the stored one in rotation mode, else AUTH_PASSWORD. */
  async function matchesCurrentPassword(password: string): Promise<boolean> {
    const stored = config.mode === "rotation" ? await repository.getPassword() : null;
    if (stored) return verifyPassword(password, stored.hash);
    return config.password !== null && sameText(password, config.password);
  }

  async function validSession(token: unknown): Promise<boolean> {
    if (typeof token !== "string" || token === "") return false;
    const session = await repository.findSession(hashToken(token));
    return session !== null && session.expiresAt.getTime() > now().getTime();
  }

  /**
   * Counts this attempt, then says how long to wait when it is over the limit (D-39): null when the password may be
   * checked. The attempt is recorded before the count, so parallel requests cannot check more passwords than allowed.
   * A refused attempt is removed again, and the read stops at loginMaxAttempts + 1 rows: whatever the number of
   * requests, the database holds and reads a bounded number of rows (#25).
   */
  async function minutesToWait(): Promise<number | null> {
    const at = now();
    const window = config.loginWindowMinutes * MINUTE;
    const windowStart = new Date(at.getTime() - window);
    await repository.removeLoginAttemptsBefore(windowStart);
    const id = await repository.addLoginAttempt(at);
    const attempts = await repository.loginAttemptsSince(windowStart, config.loginMaxAttempts + 1);
    if (attempts.length <= config.loginMaxAttempts) return null;
    await repository.removeLoginAttempt(id);
    // Only checked attempts are kept: a new one is allowed once the oldest leaves the window.
    const freedAt = attempts[0].getTime() + window;
    return Math.max(1, Math.ceil((freedAt - at.getTime()) / MINUTE));
  }

  async function mustChangePassword(): Promise<boolean> {
    if (config.mode !== "rotation") return false;
    const stored = await repository.getPassword();
    return stored === null || now().getTime() - stored.changedAt.getTime() > config.passwordMaxAgeDays * DAY;
  }

  return {
    mode: config.mode as AuthMode,
    secureCookies: config.secureCookies,

    /** Opens a session when the password is right, within the attempts limit (D-39). The input is checked at run time (D-22). */
    async login(password: unknown): Promise<LoginResult> {
      if (typeof password !== "string" || password === "") {
        return { ok: false, errors: { password: PASSWORD_REQUIRED } };
      }
      if (config.mode === "off") return { ok: false, errors: { password: PASSWORD_INCORRECT } };

      const wait = await minutesToWait();
      if (wait !== null) return { ok: false, errors: { password: tooManyAttempts(wait) } };
      if (!(await matchesCurrentPassword(password))) {
        return { ok: false, errors: { password: PASSWORD_INCORRECT } };
      }
      await repository.clearLoginAttempts();
      const token = newSessionToken();
      const expiresAt = new Date(now().getTime() + config.sessionMaxAgeHours * HOUR);
      await repository.removeExpiredSessions(now());
      await repository.addSession({ tokenHash: hashToken(token), expiresAt });
      return { ok: true, session: { token, expiresAt } };
    },

    /** Off mode opens everything (D-10); otherwise a valid session is needed, and a fresh password in rotation mode. */
    async access(token: unknown): Promise<Access> {
      if (config.mode === "off") return "granted";
      if (!(await validSession(token))) return "login";
      return (await mustChangePassword()) ? "change-password" : "granted";
    },

    /** Rotation mode only: replaces the password, which must differ from the current one, and closes the other sessions. */
    async changePassword(token: unknown, input: unknown): Promise<ChangePasswordResult> {
      if (config.mode !== "rotation") return { ok: false, errors: { form: CHANGE_NOT_ALLOWED } };
      if (!(await validSession(token))) return { ok: false, errors: { form: SESSION_EXPIRED } };

      const { newPassword, confirmation } = record(input);
      if (typeof newPassword !== "string" || newPassword === "") {
        return { ok: false, errors: { newPassword: PASSWORD_REQUIRED } };
      }
      if (newPassword.length < config.passwordMinLength) {
        return { ok: false, errors: { newPassword: passwordTooShort(config.passwordMinLength) } };
      }
      if (typeof confirmation !== "string" || confirmation !== newPassword) {
        return { ok: false, errors: { confirmation: CONFIRMATION_MISMATCH } };
      }
      if (await matchesCurrentPassword(newPassword)) {
        return { ok: false, errors: { newPassword: PASSWORD_UNCHANGED } };
      }

      await repository.savePassword({ hash: await hashPassword(newPassword), changedAt: now() });
      // A session opened elsewhere (a stolen one) must not outlive the old password (#24, D-35).
      await repository.removeSessionsExcept(hashToken(token as string));
      return { ok: true };
    },

    async logout(token: unknown): Promise<void> {
      if (typeof token === "string" && token !== "") await repository.removeSession(hashToken(token));
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
