import "server-only";
import type { Client, Row } from "@libsql/client";
import { isCalendarProvider, type CalendarProvider } from "./calendar-gateways";
import type { TokenCipher } from "./token-cipher";

/** A connected external calendar. Its tokens are stored encrypted (D-28). */
export interface CalendarConnection {
  provider: CalendarProvider;
  refreshToken: string;
  accessToken: string;
  accessTokenExpiresAt: Date;
  connectedAt: Date;
  lastSyncAt: Date | null;
  lastError: string | null;
}

/** A planned contact (`eventId`, the id of the internal event) as published in one external calendar. */
export interface PublishedEvent {
  provider: CalendarProvider;
  eventId: string;
  externalId: string;
  date: string;
}

export interface CalendarRepository {
  /** Adds or replaces the connection of its provider. */
  saveConnection(connection: CalendarConnection): Promise<void>;
  listConnections(): Promise<CalendarConnection[]>;
  /** Also forgets the events published in that calendar. */
  removeConnection(provider: CalendarProvider): Promise<void>;
  /** Adds or replaces the event of its provider and internal id. */
  savePublished(event: PublishedEvent): Promise<void>;
  listPublished(provider: CalendarProvider): Promise<PublishedEvent[]>;
  removePublished(provider: CalendarProvider, eventId: string): Promise<void>;
}

export class InvalidCalendarDataError extends Error {
  constructor(message: string) {
    super(`Invalid calendar data: ${message}`);
    this.name = "InvalidCalendarDataError";
  }
}

const MAX_ERROR_LENGTH = 500;
const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

function checkProvider(value: unknown): CalendarProvider {
  if (!isCalendarProvider(value)) throw new InvalidCalendarDataError("unknown provider");
  return value;
}

function checkText(value: unknown, field: string): string {
  if (typeof value !== "string" || value === "" || value.length > 10_000) {
    throw new InvalidCalendarDataError(`${field} must be a non-empty string`);
  }
  return value;
}

function checkDate(value: unknown, field: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) throw new InvalidCalendarDataError(`${field} must be a date`);
  return new Date(value.getTime());
}

/** Only the known fields, checked: what the data layer writes never depends on its caller (D-22). */
function checkConnection(input: unknown): CalendarConnection {
  if (!input || typeof input !== "object") throw new InvalidCalendarDataError("connection must be an object");
  const value = input as Record<string, unknown>;
  if (value.lastError !== null && typeof value.lastError !== "string") {
    throw new InvalidCalendarDataError("lastError must be a string or null");
  }
  return {
    provider: checkProvider(value.provider),
    refreshToken: checkText(value.refreshToken, "refreshToken"),
    accessToken: checkText(value.accessToken, "accessToken"),
    accessTokenExpiresAt: checkDate(value.accessTokenExpiresAt, "accessTokenExpiresAt"),
    connectedAt: checkDate(value.connectedAt, "connectedAt"),
    lastSyncAt: value.lastSyncAt === null ? null : checkDate(value.lastSyncAt, "lastSyncAt"),
    lastError: value.lastError === null ? null : value.lastError.slice(0, MAX_ERROR_LENGTH),
  };
}

function checkPublished(input: unknown): PublishedEvent {
  if (!input || typeof input !== "object") throw new InvalidCalendarDataError("event must be an object");
  const value = input as Record<string, unknown>;
  if (typeof value.date !== "string" || !CALENDAR_DATE.test(value.date)) {
    throw new InvalidCalendarDataError("date must be YYYY-MM-DD");
  }
  return {
    provider: checkProvider(value.provider),
    eventId: checkText(value.eventId, "eventId"),
    externalId: checkText(value.externalId, "externalId"),
    date: value.date,
  };
}

const optionalDate = (value: unknown) => (value === null ? null : new Date(String(value)));

export function createSqlCalendarRepository(
  getClient: () => Promise<Client>,
  getCipher: () => TokenCipher,
): CalendarRepository {
  const toConnection = (row: Row, cipher: TokenCipher): CalendarConnection => ({
    provider: checkProvider(row.provider),
    refreshToken: cipher.decrypt(String(row.refresh_token)),
    accessToken: cipher.decrypt(String(row.access_token)),
    accessTokenExpiresAt: new Date(String(row.access_token_expires_at)),
    connectedAt: new Date(String(row.connected_at)),
    lastSyncAt: optionalDate(row.last_sync_at),
    lastError: row.last_error === null ? null : String(row.last_error),
  });

  return {
    async saveConnection(input) {
      const connection = checkConnection(input);
      const cipher = getCipher();
      const client = await getClient();
      await client.execute({
        sql: `INSERT INTO calendar_connections
                (provider, refresh_token, access_token, access_token_expires_at, connected_at, last_sync_at, last_error)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(provider) DO UPDATE SET
                refresh_token = excluded.refresh_token, access_token = excluded.access_token,
                access_token_expires_at = excluded.access_token_expires_at, connected_at = excluded.connected_at,
                last_sync_at = excluded.last_sync_at, last_error = excluded.last_error`,
        args: [
          connection.provider,
          cipher.encrypt(connection.refreshToken),
          cipher.encrypt(connection.accessToken),
          connection.accessTokenExpiresAt.toISOString(),
          connection.connectedAt.toISOString(),
          connection.lastSyncAt?.toISOString() ?? null,
          connection.lastError,
        ],
      });
    },

    async listConnections() {
      const client = await getClient();
      const { rows } = await client.execute("SELECT * FROM calendar_connections ORDER BY provider");
      if (rows.length === 0) return [];
      const cipher = getCipher();
      return rows.map((row) => toConnection(row, cipher));
    },

    async removeConnection(input) {
      const provider = checkProvider(input);
      const client = await getClient();
      await client.batch(
        [
          { sql: "DELETE FROM calendar_events WHERE provider = ?", args: [provider] },
          { sql: "DELETE FROM calendar_connections WHERE provider = ?", args: [provider] },
        ],
        "write",
      );
    },

    async savePublished(input) {
      const event = checkPublished(input);
      const client = await getClient();
      await client.execute({
        sql: `INSERT INTO calendar_events (provider, event_id, external_id, date) VALUES (?, ?, ?, ?)
              ON CONFLICT(provider, event_id) DO UPDATE SET external_id = excluded.external_id, date = excluded.date`,
        args: [event.provider, event.eventId, event.externalId, event.date],
      });
    },

    async listPublished(input) {
      const provider = checkProvider(input);
      const client = await getClient();
      const { rows } = await client.execute({
        sql: "SELECT provider, event_id, external_id, date FROM calendar_events WHERE provider = ? ORDER BY date, event_id",
        args: [provider],
      });
      return rows.map((row) => ({
        provider: checkProvider(row.provider),
        eventId: String(row.event_id),
        externalId: String(row.external_id),
        date: String(row.date),
      }));
    },

    async removePublished(input, eventId) {
      const provider = checkProvider(input);
      const client = await getClient();
      await client.execute({
        sql: "DELETE FROM calendar_events WHERE provider = ? AND event_id = ?",
        args: [provider, String(eventId)],
      });
    },
  };
}

export function createInMemoryCalendarRepository(): CalendarRepository {
  const connections = new Map<CalendarProvider, CalendarConnection>();
  const published = new Map<string, PublishedEvent>();
  const key = (provider: CalendarProvider, eventId: string) => `${provider}\u0000${eventId}`;
  const copyConnection = (connection: CalendarConnection): CalendarConnection => ({
    ...connection,
    accessTokenExpiresAt: new Date(connection.accessTokenExpiresAt),
    connectedAt: new Date(connection.connectedAt),
    lastSyncAt: connection.lastSyncAt && new Date(connection.lastSyncAt),
  });

  return {
    async saveConnection(input) {
      const connection = checkConnection(input);
      connections.set(connection.provider, connection);
    },
    async listConnections() {
      return [...connections.values()].sort((a, b) => a.provider.localeCompare(b.provider)).map(copyConnection);
    },
    async removeConnection(input) {
      const provider = checkProvider(input);
      connections.delete(provider);
      for (const [id, event] of published) if (event.provider === provider) published.delete(id);
    },
    async savePublished(input) {
      const event = checkPublished(input);
      published.set(key(event.provider, event.eventId), event);
    },
    async listPublished(input) {
      const provider = checkProvider(input);
      return [...published.values()]
        .filter((event) => event.provider === provider)
        .sort((a, b) => a.date.localeCompare(b.date) || a.eventId.localeCompare(b.eventId))
        .map((event) => ({ ...event }));
    },
    async removePublished(input, eventId) {
      published.delete(key(checkProvider(input), String(eventId)));
    },
  };
}
