import "server-only";
import type { Client } from "@libsql/client";
import type { AuthRepository, StoredPassword, StoredSession } from "@/domain";


/** Thrown when a repository is asked to write data that does not fit the database (D-22). */
export class InvalidAuthDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidAuthDataError";
  }
}

function record(input: unknown): Record<string, unknown> {
  return (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
}

function checkText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new InvalidAuthDataError(`${field} must be a non-empty string`);
  }
  return value;
}

function checkDate(value: unknown, field: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new InvalidAuthDataError(`${field} must be a valid date`);
  }
  return value;
}

function checkPositiveInteger(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new InvalidAuthDataError(`${field} must be a positive integer`);
  }
  return value;
}

function checkPassword(input: unknown): StoredPassword {
  const { hash, changedAt } = record(input);
  return { hash: checkText(hash, "hash"), changedAt: checkDate(changedAt, "changedAt") };
}

function checkSession(input: unknown): StoredSession {
  const { tokenHash, expiresAt } = record(input);
  return { tokenHash: checkText(tokenHash, "tokenHash"), expiresAt: checkDate(expiresAt, "expiresAt") };
}

export function createSqlAuthRepository(getClient: () => Promise<Client>): AuthRepository {
  return {
    async getPassword() {
      const client = await getClient();
      const { rows } = await client.execute("SELECT hash, changed_at FROM auth_password WHERE id = 1");
      const row = rows[0];
      return row ? { hash: String(row.hash), changedAt: new Date(String(row.changed_at)) } : null;
    },

    async savePassword(input) {
      const password = checkPassword(input);
      const client = await getClient();
      await client.execute({
        sql: `INSERT INTO auth_password (id, hash, changed_at) VALUES (1, ?, ?)
              ON CONFLICT (id) DO UPDATE SET hash = excluded.hash, changed_at = excluded.changed_at`,
        args: [password.hash, password.changedAt.toISOString()],
      });
    },

    async addSession(input) {
      const session = checkSession(input);
      const client = await getClient();
      await client.execute({
        sql: "INSERT INTO auth_sessions (token_hash, expires_at) VALUES (?, ?)",
        args: [session.tokenHash, session.expiresAt.toISOString()],
      });
    },

    async findSession(tokenHash) {
      const client = await getClient();
      const { rows } = await client.execute({
        sql: "SELECT token_hash, expires_at FROM auth_sessions WHERE token_hash = ?",
        args: [String(tokenHash)],
      });
      const row = rows[0];
      return row ? { tokenHash: String(row.token_hash), expiresAt: new Date(String(row.expires_at)) } : null;
    },

    async removeSession(tokenHash) {
      const client = await getClient();
      await client.execute({ sql: "DELETE FROM auth_sessions WHERE token_hash = ?", args: [String(tokenHash)] });
    },

    async removeSessionsExcept(input) {
      // A malformed hash would match no row, and close every session: it is refused (D-22).
      const tokenHash = checkText(input, "tokenHash");
      const client = await getClient();
      await client.execute({ sql: "DELETE FROM auth_sessions WHERE token_hash <> ?", args: [tokenHash] });
    },

    async removeExpiredSessions(input) {
      const now = checkDate(input, "now");
      const client = await getClient();
      // ISO 8601 dates in UTC sort as text.
      await client.execute({ sql: "DELETE FROM auth_sessions WHERE expires_at <= ?", args: [now.toISOString()] });
    },

    async addLoginAttempt(input) {
      const at = checkDate(input, "at");
      const client = await getClient();
      const result = await client.execute({
        sql: "INSERT INTO auth_login_attempts (attempted_at) VALUES (?)",
        args: [at.toISOString()],
      });
      return Number(result.lastInsertRowid);
    },

    async removeLoginAttempt(input) {
      const id = checkPositiveInteger(input, "id");
      const client = await getClient();
      await client.execute({ sql: "DELETE FROM auth_login_attempts WHERE rowid = ?", args: [id] });
    },

    async loginAttemptsSince(input, limitInput) {
      const since = checkDate(input, "since");
      const limit = checkPositiveInteger(limitInput, "limit");
      const client = await getClient();
      const { rows } = await client.execute({
        sql: "SELECT attempted_at FROM auth_login_attempts WHERE attempted_at >= ? ORDER BY attempted_at LIMIT ?",
        args: [since.toISOString(), limit],
      });
      return rows.map((row) => new Date(String(row.attempted_at)));
    },

    async removeLoginAttemptsBefore(input) {
      const before = checkDate(input, "before");
      const client = await getClient();
      await client.execute({ sql: "DELETE FROM auth_login_attempts WHERE attempted_at < ?", args: [before.toISOString()] });
    },

    async clearLoginAttempts() {
      const client = await getClient();
      await client.execute("DELETE FROM auth_login_attempts");
    },
  };
}

/** In-memory implementation, for tests that must not touch a real database. */
export function createInMemoryAuthRepository(): AuthRepository {
  let password: StoredPassword | null = null;
  const sessions = new Map<string, StoredSession>();
  let attempts: Array<{ id: number; at: Date }> = [];
  let nextAttemptId = 1;

  return {
    async getPassword() {
      return password && { ...password };
    },
    async savePassword(input) {
      password = checkPassword(input);
    },
    async addSession(input) {
      const session = checkSession(input);
      sessions.set(session.tokenHash, session);
    },
    async findSession(tokenHash) {
      const session = sessions.get(tokenHash);
      return session ? { ...session } : null;
    },
    async removeSession(tokenHash) {
      sessions.delete(tokenHash);
    },
    async removeSessionsExcept(input) {
      const tokenHash = checkText(input, "tokenHash");
      for (const key of [...sessions.keys()]) if (key !== tokenHash) sessions.delete(key);
    },
    async removeExpiredSessions(input) {
      const now = checkDate(input, "now");
      for (const [key, session] of [...sessions]) {
        if (session.expiresAt.getTime() <= now.getTime()) sessions.delete(key);
      }
    },
    async addLoginAttempt(input) {
      const id = nextAttemptId++;
      attempts.push({ id, at: new Date(checkDate(input, "at")) });
      return id;
    },
    async removeLoginAttempt(input) {
      const id = checkPositiveInteger(input, "id");
      attempts = attempts.filter((attempt) => attempt.id !== id);
    },
    async loginAttemptsSince(input, limitInput) {
      const since = checkDate(input, "since").getTime();
      const limit = checkPositiveInteger(limitInput, "limit");
      return attempts
        .filter(({ at }) => at.getTime() >= since)
        .sort((a, b) => a.at.getTime() - b.at.getTime())
        .slice(0, limit)
        .map(({ at }) => new Date(at));
    },
    async removeLoginAttemptsBefore(input) {
      const before = checkDate(input, "before").getTime();
      attempts = attempts.filter(({ at }) => at.getTime() >= before);
    },
    async clearLoginAttempts() {
      attempts = [];
    },
  };
}
