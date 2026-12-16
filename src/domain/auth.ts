// The authentication model and the repository the service needs (issue #14, D-31).

/** The password chosen by the user, stored hashed (rotation mode). */
export interface StoredPassword {
  hash: string;
  changedAt: Date;
}

/** An open session: only the hash of its token is stored. */
export interface StoredSession {
  tokenHash: string;
  expiresAt: Date;
}

export interface AuthRepository {
  getPassword(): Promise<StoredPassword | null>;
  /** Replaces the stored password. */
  savePassword(password: StoredPassword): Promise<void>;
  addSession(session: StoredSession): Promise<void>;
  findSession(tokenHash: string): Promise<StoredSession | null>;
  removeSession(tokenHash: string): Promise<void>;
  /** Closes every session but the given one (password change, #24). */
  removeSessionsExcept(tokenHash: string): Promise<void>;
  /** Deletes the sessions expired at `now` (#24). */
  removeExpiredSessions(now: Date): Promise<void>;
  /** Records a login attempt (#22) and returns its id. */
  addLoginAttempt(at: Date): Promise<number>;
  /** Removes one attempt, a refused one (#25). */
  removeLoginAttempt(id: number): Promise<void>;
  /** The oldest `limit` login attempts made at or after `since`, oldest first: the read is bounded (#25). */
  loginAttemptsSince(since: Date, limit: number): Promise<Date[]>;
  /** Deletes the login attempts made before `before`. */
  removeLoginAttemptsBefore(before: Date): Promise<void>;
  clearLoginAttempts(): Promise<void>;
}
