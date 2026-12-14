import "server-only";
import type { EnvReader } from "@/config";
import { MIN_ENCRYPTION_KEY_LENGTH } from "./token-cipher";

/**
 * Adapters to the external calendars (lot 6, D-28). Publication only goes one way: they create, move and
 * delete events, and never read the calendar.
 */
export const CALENDAR_PROVIDERS = ["google", "microsoft"] as const;
export type CalendarProvider = (typeof CALENDAR_PROVIDERS)[number];

export function isCalendarProvider(value: unknown): value is CalendarProvider {
  return CALENDAR_PROVIDERS.includes(value as CalendarProvider);
}

/** An all-day event: a generic title and the link to the sheet, nothing else (D-09). */
export interface ExternalEvent {
  date: string;
  title: string;
  description: string;
  timeZone: string;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export interface CalendarGateway {
  readonly provider: CalendarProvider;
  authorizationUrl(state: string): string;
  exchangeCode(code: string): Promise<OAuthTokens>;
  refresh(refreshToken: string): Promise<OAuthTokens>;
  /** The id of the event in the external calendar. */
  createEvent(accessToken: string, event: ExternalEvent): Promise<string>;
  updateEvent(accessToken: string, externalId: string, event: ExternalEvent): Promise<void>;
  /** An event already gone from the external calendar counts as deleted. */
  deleteEvent(accessToken: string, externalId: string): Promise<void>;
}

export class CalendarGatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CalendarGatewayError";
  }
}

export class CalendarConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CalendarConfigError";
  }
}

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
}

export interface CalendarGatewayConfig {
  /** Public URL of the app: links in the events and OAuth return addresses. */
  appUrl: string;
  /** Required as soon as one calendar is configured. */
  encryptionKey: string | null;
  google: OAuthClient | null;
  microsoft: (OAuthClient & { tenant: string }) | null;
}

function readClient(reader: EnvReader, prefix: string): OAuthClient | null {
  const clientId = reader.get(`${prefix}_CLIENT_ID`);
  const clientSecret = reader.get(`${prefix}_CLIENT_SECRET`);
  if (!clientId && !clientSecret) return null;
  if (!clientId || !clientSecret) {
    const missing = clientId ? `${prefix}_CLIENT_SECRET` : `${prefix}_CLIENT_ID`;
    throw new CalendarConfigError(
      `La variable d'environnement ${missing} est obligatoire quand ${prefix}_CLIENT_ID ou ${prefix}_CLIENT_SECRET est défini.`,
    );
  }
  return { clientId, clientSecret };
}

/** Reads the calendar settings. No calendar is configured by default: the app works without them. */
export function readCalendarGatewayConfig(reader: EnvReader): CalendarGatewayConfig {
  const rawUrl = reader.get("APP_URL") ?? "http://localhost:3000";
  let appUrl: string;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
    appUrl = url.toString().replace(/\/+$/, "");
  } catch {
    throw new CalendarConfigError("La variable d'environnement APP_URL doit être une URL http(s), par exemple https://pipeline.example.");
  }

  const google = readClient(reader, "GOOGLE");
  const microsoftClient = readClient(reader, "MICROSOFT");
  const microsoft = microsoftClient && { ...microsoftClient, tenant: reader.get("MICROSOFT_TENANT") ?? "common" };

  const encryptionKey = reader.get("CALENDAR_ENCRYPTION_KEY") ?? null;
  if ((google || microsoft) && (!encryptionKey || encryptionKey.length < MIN_ENCRYPTION_KEY_LENGTH)) {
    throw new CalendarConfigError(
      `La variable d'environnement CALENDAR_ENCRYPTION_KEY est obligatoire dès qu'un calendrier est configuré, avec au moins ${MIN_ENCRYPTION_KEY_LENGTH} caractères.`,
    );
  }

  return { appUrl, encryptionKey, google, microsoft };
}

interface GatewayOptions extends OAuthClient {
  redirectUri: string;
  fetch?: typeof globalThis.fetch;
  now?: () => Date;
}

function nextDay(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await response.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function createOAuthClient(
  options: GatewayOptions,
  { label, tokenUrl, scope }: { label: string; tokenUrl: string; scope?: string },
) {
  const fetch = options.fetch ?? globalThis.fetch;
  const now = options.now ?? (() => new Date());

  async function requestTokens(params: Record<string, string>, previousRefreshToken?: string): Promise<OAuthTokens> {
    const body = new URLSearchParams({
      ...params,
      client_id: options.clientId,
      client_secret: options.clientSecret,
      ...(scope ? { scope } : {}),
    });
    const response = await fetch(tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const json = await readJson(response);
    if (!response.ok) {
      throw new CalendarGatewayError(`${label} a refusé l'autorisation (${response.status}${typeof json.error === "string" ? ` ${json.error}` : ""}).`);
    }
    const refreshToken = typeof json.refresh_token === "string" ? json.refresh_token : previousRefreshToken;
    if (typeof json.access_token !== "string" || typeof json.expires_in !== "number" || !refreshToken) {
      throw new CalendarGatewayError(`${label} a renvoyé une réponse d'autorisation incomplète.`);
    }
    return { accessToken: json.access_token, refreshToken, expiresAt: new Date(now().getTime() + json.expires_in * 1000) };
  }

  return {
    exchangeCode: (code: string) =>
      requestTokens({ grant_type: "authorization_code", code, redirect_uri: options.redirectUri }),
    refresh: (refreshToken: string) => requestTokens({ grant_type: "refresh_token", refresh_token: refreshToken }, refreshToken),
    async call(method: string, url: string, accessToken: string, payload?: unknown, gone: number[] = []) {
      const response = await fetch(url, {
        method,
        headers: {
          authorization: `Bearer ${accessToken}`,
          ...(payload === undefined ? {} : { "content-type": "application/json" }),
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      if (gone.includes(response.status)) return {};
      if (!response.ok) throw new CalendarGatewayError(`${label} a refusé la requête (${response.status}).`);
      return response.status === 204 ? {} : readJson(response);
    },
  };
}

function eventId(json: Record<string, unknown>, label: string): string {
  if (typeof json.id !== "string" || json.id === "") throw new CalendarGatewayError(`${label} n'a pas renvoyé d'identifiant d'événement.`);
  return json.id;
}

const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.events";
const GOOGLE_EVENTS = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

export function createGoogleGateway(options: GatewayOptions): CalendarGateway {
  const label = "Google Agenda";
  const client = createOAuthClient(options, { label, tokenUrl: "https://oauth2.googleapis.com/token" });
  const toGoogle = (event: ExternalEvent) => ({
    summary: event.title,
    description: event.description,
    start: { date: event.date },
    end: { date: nextDay(event.date) },
  });

  return {
    provider: "google",
    authorizationUrl(state) {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.search = new URLSearchParams({
        client_id: options.clientId,
        redirect_uri: options.redirectUri,
        response_type: "code",
        scope: GOOGLE_SCOPE,
        // A refresh token, every time: publication goes on without the user.
        access_type: "offline",
        prompt: "consent",
        state,
      }).toString();
      return url.toString();
    },
    exchangeCode: client.exchangeCode,
    refresh: client.refresh,
    async createEvent(accessToken, event) {
      return eventId(await client.call("POST", GOOGLE_EVENTS, accessToken, toGoogle(event)), label);
    },
    async updateEvent(accessToken, externalId, event) {
      await client.call("PATCH", `${GOOGLE_EVENTS}/${encodeURIComponent(externalId)}`, accessToken, toGoogle(event));
    },
    async deleteEvent(accessToken, externalId) {
      await client.call("DELETE", `${GOOGLE_EVENTS}/${encodeURIComponent(externalId)}`, accessToken, undefined, [404, 410]);
    },
  };
}

const MICROSOFT_SCOPE = "offline_access Calendars.ReadWrite";
const MICROSOFT_EVENTS = "https://graph.microsoft.com/v1.0/me/events";

export function createMicrosoftGateway(options: GatewayOptions & { tenant: string }): CalendarGateway {
  const label = "Outlook";
  const base = `https://login.microsoftonline.com/${encodeURIComponent(options.tenant)}/oauth2/v2.0`;
  const client = createOAuthClient(options, { label, tokenUrl: `${base}/token`, scope: MICROSOFT_SCOPE });
  const toGraph = (event: ExternalEvent) => ({
    subject: event.title,
    body: { contentType: "text", content: event.description },
    isAllDay: true,
    start: { dateTime: `${event.date}T00:00:00`, timeZone: event.timeZone },
    end: { dateTime: `${nextDay(event.date)}T00:00:00`, timeZone: event.timeZone },
  });

  return {
    provider: "microsoft",
    authorizationUrl(state) {
      const url = new URL(`${base}/authorize`);
      url.search = new URLSearchParams({
        client_id: options.clientId,
        redirect_uri: options.redirectUri,
        response_type: "code",
        response_mode: "query",
        scope: MICROSOFT_SCOPE,
        state,
      }).toString();
      return url.toString();
    },
    exchangeCode: client.exchangeCode,
    refresh: client.refresh,
    async createEvent(accessToken, event) {
      return eventId(await client.call("POST", MICROSOFT_EVENTS, accessToken, toGraph(event)), label);
    },
    async updateEvent(accessToken, externalId, event) {
      await client.call("PATCH", `${MICROSOFT_EVENTS}/${encodeURIComponent(externalId)}`, accessToken, toGraph(event));
    },
    async deleteEvent(accessToken, externalId) {
      await client.call("DELETE", `${MICROSOFT_EVENTS}/${encodeURIComponent(externalId)}`, accessToken, undefined, [404, 410]);
    },
  };
}

const FAR_FUTURE = new Date("9999-12-31T00:00:00.000Z");

/** A fake calendar, for tests: it keeps its events in memory and can fail on demand. */
export function createInMemoryCalendarGateway(provider: CalendarProvider) {
  const events = new Map<string, ExternalEvent>();
  const calls: string[] = [];
  let failure: string | null = null;
  let counter = 0;

  function record(call: string) {
    calls.push(call);
    if (failure !== null) {
      const message = failure;
      failure = null;
      throw new CalendarGatewayError(message);
    }
  }

  return {
    provider,
    events,
    calls,
    failNext(message: string) {
      failure = message;
    },
    authorizationUrl: (state: string) => `https://fake.example/${provider}/authorize?state=${encodeURIComponent(state)}`,
    async exchangeCode(): Promise<OAuthTokens> {
      record("exchange");
      return { accessToken: "access-from-code", refreshToken: "refresh-from-code", expiresAt: FAR_FUTURE };
    },
    async refresh(refreshToken: string): Promise<OAuthTokens> {
      record("refresh");
      return { accessToken: "access-refreshed", refreshToken, expiresAt: FAR_FUTURE };
    },
    async createEvent(_accessToken: string, event: ExternalEvent) {
      record("create");
      const id = `${provider}-${++counter}`;
      events.set(id, { ...event });
      return id;
    },
    async updateEvent(_accessToken: string, externalId: string, event: ExternalEvent) {
      record("update");
      events.set(externalId, { ...event });
    },
    async deleteEvent(_accessToken: string, externalId: string) {
      record("delete");
      events.delete(externalId);
    },
  } satisfies CalendarGateway & Record<string, unknown>;
}
