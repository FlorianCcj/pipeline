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
}
