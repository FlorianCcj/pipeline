import "server-only";
import { randomBytes } from "node:crypto";
import {
  CALENDAR_PROVIDERS,
  isCalendarProvider,
  type CalendarConnection,
  type CalendarGateway,
  type CalendarProvider,
  type CalendarRepository,
  type ContactRepository,
  type ExternalEvent,
  type PlannedContact,
} from "@/data";
import { sameText } from "./password";

/** The only text of an external event, with the link to the sheet (D-09). */
export const EVENT_TITLE = "Contact prospect (Pipeline)";
export const CALENDAR_NOT_CONFIGURED = "Ce calendrier n'est pas configuré.";
export const CALENDAR_STATE_MISMATCH = "La connexion n'a pas abouti : recommencez depuis la page Calendriers.";
export const CALENDAR_CONNECTION_FAILED = "Le fournisseur a refusé la connexion : recommencez depuis la page Calendriers.";
const SYNC_FAILED = "La publication a échoué.";

/** A token is renewed a minute before it expires. */
const TOKEN_MARGIN_MS = 60_000;

/** The OAuth return address of a provider: to register in its OAuth client. */
export function calendarRedirectUri(appUrl: string, provider: CalendarProvider): string {
  return `${appUrl}/calendriers/${provider}/retour`;
}

export interface CalendarStatus {
  provider: CalendarProvider;
  configured: boolean;
  connected: boolean;
  connectedAt: Date | null;
  lastSyncAt: Date | null;
  lastError: string | null;
  redirectUri: string;
}

interface Dependencies {
  repository: CalendarRepository;
  contacts: ContactRepository;
  gateways: Partial<Record<CalendarProvider, CalendarGateway>>;
  appUrl: string;
  timeZone: () => string;
  now?: () => Date;
  newState?: () => string;
}

const isText = (value: unknown, max = 4096): value is string =>
  typeof value === "string" && value !== "" && value.length <= max;

export function createCalendarService({
  repository,
  contacts,
  gateways,
  appUrl,
  timeZone,
  now = () => new Date(),
  newState = () => randomBytes(24).toString("base64url"),
}: Dependencies) {
  const toEvent = (contact: PlannedContact): ExternalEvent => ({
    date: contact.date,
    title: EVENT_TITLE,
    description: `${appUrl}/prospects/${encodeURIComponent(contact.prospectId)}`,
    timeZone: timeZone(),
  });

  async function freshToken(gateway: CalendarGateway, connection: CalendarConnection): Promise<CalendarConnection> {
    if (connection.accessTokenExpiresAt.getTime() - TOKEN_MARGIN_MS > now().getTime()) return connection;
    const tokens = await gateway.refresh(connection.refreshToken);
    const renewed = {
      ...connection,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessTokenExpiresAt: tokens.expiresAt,
    };
    await repository.saveConnection(renewed);
    return renewed;
  }

  /** Makes one calendar hold exactly the planned contacts: create, move, delete. Never reads it. */
  async function publish(gateway: CalendarGateway, initial: CalendarConnection, planned: PlannedContact[]) {
    let connection = initial;
    try {
      connection = await freshToken(gateway, connection);
      const published = new Map(
        (await repository.listPublished(gateway.provider)).map((event) => [event.eventId, event]),
      );
      for (const contact of planned) {
        const current = published.get(contact.id);
        published.delete(contact.id);
        if (!current) {
          const externalId = await gateway.createEvent(connection.accessToken, toEvent(contact));
          await repository.savePublished({ provider: gateway.provider, eventId: contact.id, externalId, date: contact.date });
        } else if (current.date !== contact.date) {
          await gateway.updateEvent(connection.accessToken, current.externalId, toEvent(contact));
          await repository.savePublished({ ...current, date: contact.date });
        }
      }
      for (const gone of published.values()) {
        await gateway.deleteEvent(connection.accessToken, gone.externalId);
        await repository.removePublished(gone.provider, gone.eventId);
      }
      await repository.saveConnection({ ...connection, lastSyncAt: now(), lastError: null });
    } catch (error) {
      // One calendar failing never blocks the other, nor the app: the next publication retries.
      const message = error instanceof Error && error.name === "CalendarGatewayError" ? error.message : SYNC_FAILED;
      await repository.saveConnection({ ...connection, lastError: message });
    }
  }

  async function reconcileNow(): Promise<void> {
    const connections = (await repository.listConnections()).filter((connection) => gateways[connection.provider]);
    if (connections.length === 0) return;
    const planned = await contacts.listPlannedContacts();
    for (const connection of connections) {
      await publish(gateways[connection.provider] as CalendarGateway, connection, planned);
    }
  }

  // One publication at a time: two at once could publish the same contact twice.
  let running: Promise<void> = Promise.resolve();

  return {
    /** Publishes every planned contact to every connected calendar (lot 6). Errors are kept, not thrown. */
    reconcile(): Promise<void> {
      running = running.then(reconcileNow, reconcileNow);
      return running;
    },

    /** Where to send the user to grant access, and the state to check on their return. */
    startConnection(provider: unknown): { ok: true; state: string; url: string } | { ok: false; error: string } {
      const gateway = isCalendarProvider(provider) ? gateways[provider] : undefined;
      if (!gateway) return { ok: false, error: CALENDAR_NOT_CONFIGURED };
      const state = newState();
      return { ok: true, state, url: gateway.authorizationUrl(state) };
    },

    /** Saves the connection the provider granted, then publishes the contacts already planned. */
    async completeConnection(
      provider: unknown,
      { code, state, expectedState }: { code: unknown; state: unknown; expectedState: unknown },
    ): Promise<{ ok: true } | { ok: false; error: string }> {
      const gateway = isCalendarProvider(provider) ? gateways[provider] : undefined;
      if (!gateway) return { ok: false, error: CALENDAR_NOT_CONFIGURED };
      if (!isText(state, 200) || !isText(expectedState, 200) || !sameText(state, expectedState)) {
        return { ok: false, error: CALENDAR_STATE_MISMATCH };
      }
      if (!isText(code)) return { ok: false, error: CALENDAR_CONNECTION_FAILED };

      let tokens;
      try {
        tokens = await gateway.exchangeCode(code);
      } catch {
        return { ok: false, error: CALENDAR_CONNECTION_FAILED };
      }
      await repository.saveConnection({
        provider: gateway.provider,
        refreshToken: tokens.refreshToken,
        accessToken: tokens.accessToken,
        accessTokenExpiresAt: tokens.expiresAt,
        connectedAt: now(),
        lastSyncAt: null,
        lastError: null,
      });
      await this.reconcile();
      return { ok: true };
    },

    /** Forgets the calendar. Its published events are deleted first, as far as it still answers. */
    async disconnect(provider: unknown): Promise<void> {
      if (!isCalendarProvider(provider)) return;
      const connection = (await repository.listConnections()).find((c) => c.provider === provider);
      const gateway = gateways[provider];
      if (connection && gateway) {
        try {
          const { accessToken } = await freshToken(gateway, connection);
          for (const event of await repository.listPublished(provider)) {
            await gateway.deleteEvent(accessToken, event.externalId);
          }
        } catch {
          // The calendar no longer answers: forget it anyway.
        }
      }
      await repository.removeConnection(provider);
    },

    async status(): Promise<CalendarStatus[]> {
      const connections = await repository.listConnections();
      return CALENDAR_PROVIDERS.map((provider) => {
        const connection = connections.find((c) => c.provider === provider);
        return {
          provider,
          configured: Boolean(gateways[provider]),
          connected: Boolean(connection),
          connectedAt: connection?.connectedAt ?? null,
          lastSyncAt: connection?.lastSyncAt ?? null,
          lastError: connection?.lastError ?? null,
          redirectUri: calendarRedirectUri(appUrl, provider),
        };
      });
    },
  };
}

export type CalendarService = ReturnType<typeof createCalendarService>;

const succeeded = (result: unknown) =>
  result === true || (typeof result === "object" && result !== null && (result as { ok?: unknown }).ok === true);

/**
 * The same service, publishing to the external calendars after each successful write of `methods`.
 * A failed publication is logged and kept on the connection; it never fails the write (lot 6).
 */
export function withCalendarSync<T extends object>(service: T, methods: Array<keyof T>, sync: () => Promise<void>): T {
  const wrapped = { ...service } as Record<keyof T, unknown>;
  for (const method of methods) {
    const original = service[method];
    if (typeof original !== "function") continue;
    wrapped[method] = async (...args: unknown[]) => {
      const result = await original.apply(service, args);
      if (succeeded(result)) {
        try {
          await sync();
        } catch (error) {
          console.error("Publication vers les calendriers impossible :", error instanceof Error ? error.message : error);
        }
      }
      return result;
    };
  }
  return wrapped as T;
}
