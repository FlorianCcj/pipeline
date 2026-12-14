import { describe, expect, it, vi } from "vitest";
import { createEnvReader } from "@/config/env";
import {
  CalendarConfigError,
  CalendarGatewayError,
  createGoogleGateway,
  createMicrosoftGateway,
  readCalendarGatewayConfig,
  type ExternalEvent,
} from "./calendar-gateways";

type FetchCall = { url: string; method: string; headers: Record<string, string>; body: string | null };

function fakeFetch(responses: Array<{ status?: number; json?: unknown }>) {
  const calls: FetchCall[] = [];
  const fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method ?? "GET",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: init?.body === undefined || init?.body === null ? null : String(init.body),
    });
    const next = responses.shift() ?? { status: 200, json: {} };
    return new Response(next.json === undefined ? null : JSON.stringify(next.json), { status: next.status ?? 200 });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls };
}

const event: ExternalEvent = {
  date: "2026-12-31",
  title: "Contact prospect (Pipeline)",
  description: "https://pipeline.example/prospects/p1",
  timeZone: "Europe/Paris",
};

const NOW = new Date("2026-12-14T09:00:00Z");

describe("configuration des calendriers", () => {
  it("ne configure aucun calendrier par défaut", () => {
    expect(readCalendarGatewayConfig(createEnvReader({}))).toEqual({
      appUrl: "http://localhost:3000",
      encryptionKey: null,
      google: null,
      microsoft: null,
    });
  });

  it("lit les clients OAuth et l'URL publique", () => {
    const config = readCalendarGatewayConfig(
      createEnvReader({
        APP_URL: "https://pipeline.example/",
        CALENDAR_ENCRYPTION_KEY: "une-clé-de-test-assez-longue-pour-aes-256",
        GOOGLE_CLIENT_ID: "g-id",
        GOOGLE_CLIENT_SECRET: "g-secret",
        MICROSOFT_CLIENT_ID: "m-id",
        MICROSOFT_CLIENT_SECRET: "m-secret",
      }),
    );

    expect(config).toEqual({
      appUrl: "https://pipeline.example",
      encryptionKey: "une-clé-de-test-assez-longue-pour-aes-256",
      google: { clientId: "g-id", clientSecret: "g-secret" },
      microsoft: { clientId: "m-id", clientSecret: "m-secret", tenant: "common" },
    });
  });

  it.each([
    [{ GOOGLE_CLIENT_ID: "g-id", CALENDAR_ENCRYPTION_KEY: "k".repeat(32) }, /GOOGLE_CLIENT_SECRET/],
    [{ MICROSOFT_CLIENT_SECRET: "m", CALENDAR_ENCRYPTION_KEY: "k".repeat(32) }, /MICROSOFT_CLIENT_ID/],
    [{ GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s" }, /CALENDAR_ENCRYPTION_KEY/],
    [{ GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s", CALENDAR_ENCRYPTION_KEY: "courte" }, /CALENDAR_ENCRYPTION_KEY/],
    [{ APP_URL: "pipeline.example" }, /APP_URL/],
  ])("refuse une configuration incomplète (%j)", (vars, message) => {
    expect(() => readCalendarGatewayConfig(createEnvReader(vars))).toThrow(CalendarConfigError);
    expect(() => readCalendarGatewayConfig(createEnvReader(vars))).toThrow(message);
  });
});

describe("Google Calendar", () => {
  const options = { clientId: "g-id", clientSecret: "g-secret", redirectUri: "https://pipeline.example/calendriers/google/retour" };

  it("demande l'accès aux événements, avec un jeton de rafraîchissement", () => {
    const url = new URL(createGoogleGateway(options).authorizationUrl("etat-123"));

    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "g-id",
      redirect_uri: options.redirectUri,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/calendar.events",
      access_type: "offline",
      prompt: "consent",
      state: "etat-123",
    });
  });

  it("échange le code contre des jetons", async () => {
    const { fetch, calls } = fakeFetch([{ json: { access_token: "a", expires_in: 3600, refresh_token: "r" } }]);

    const tokens = await createGoogleGateway({ ...options, fetch, now: () => NOW }).exchangeCode("code-1");

    expect(tokens).toEqual({ accessToken: "a", refreshToken: "r", expiresAt: new Date(NOW.getTime() + 3600_000) });
    expect(calls[0].url).toBe("https://oauth2.googleapis.com/token");
    expect(Object.fromEntries(new URLSearchParams(calls[0].body ?? ""))).toEqual({
      grant_type: "authorization_code",
      code: "code-1",
      client_id: "g-id",
      client_secret: "g-secret",
      redirect_uri: options.redirectUri,
    });
  });

  // Lot 6 · critère 1 et 4 : l'événement est créé à la date, avec un titre générique et le lien, sans nom.
  it("crée un événement sur la journée, avec le titre et le lien seulement", async () => {
    const { fetch, calls } = fakeFetch([{ json: { id: "google-1" } }]);

    const id = await createGoogleGateway({ ...options, fetch }).createEvent("jeton", event);

    expect(id).toBe("google-1");
    expect(calls[0]).toMatchObject({
      url: "https://www.googleapis.com/calendar/v3/calendars/primary/events",
      method: "POST",
      headers: { authorization: "Bearer jeton", "content-type": "application/json" },
    });
    expect(JSON.parse(calls[0].body ?? "")).toEqual({
      summary: "Contact prospect (Pipeline)",
      description: "https://pipeline.example/prospects/p1",
      start: { date: "2026-12-31" },
      end: { date: "2027-01-01" },
    });
  });

  // Lot 6 · critère 2 : un changement de date déplace l'événement externe.
  it("déplace un événement", async () => {
    const { fetch, calls } = fakeFetch([{ json: { id: "google-1" } }]);

    await createGoogleGateway({ ...options, fetch }).updateEvent("jeton", "google-1", event);

    expect(calls[0]).toMatchObject({
      url: "https://www.googleapis.com/calendar/v3/calendars/primary/events/google-1",
      method: "PATCH",
    });
  });

  // Lot 6 · critère 3 : un événement supprimé dans l'app disparaît du calendrier externe.
  it.each([204, 404, 410])("supprime un événement (réponse %i)", async (status) => {
    const { fetch, calls } = fakeFetch([{ status }]);

    await createGoogleGateway({ ...options, fetch }).deleteEvent("jeton", "google-1");

    expect(calls[0]).toMatchObject({
      url: "https://www.googleapis.com/calendar/v3/calendars/primary/events/google-1",
      method: "DELETE",
    });
  });

  it("signale une erreur de l'API", async () => {
    const { fetch } = fakeFetch([{ status: 401, json: { error: "invalid_token" } }]);

    await expect(createGoogleGateway({ ...options, fetch }).createEvent("jeton", event)).rejects.toThrow(
      CalendarGatewayError,
    );
  });
});

describe("Outlook (Microsoft Graph)", () => {
  const options = {
    clientId: "m-id",
    clientSecret: "m-secret",
    tenant: "common",
    redirectUri: "https://pipeline.example/calendriers/microsoft/retour",
  };

  it("demande l'accès au calendrier, avec un jeton de rafraîchissement", () => {
    const url = new URL(createMicrosoftGateway(options).authorizationUrl("etat-456"));

    expect(url.origin + url.pathname).toBe("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "m-id",
      redirect_uri: options.redirectUri,
      response_type: "code",
      response_mode: "query",
      scope: "offline_access Calendars.ReadWrite",
      state: "etat-456",
    });
  });

  it("rafraîchit les jetons", async () => {
    const { fetch, calls } = fakeFetch([{ json: { access_token: "a2", expires_in: 60, refresh_token: "r2" } }]);

    const tokens = await createMicrosoftGateway({ ...options, fetch, now: () => NOW }).refresh("r1");

    expect(tokens).toEqual({ accessToken: "a2", refreshToken: "r2", expiresAt: new Date(NOW.getTime() + 60_000) });
    expect(calls[0].url).toBe("https://login.microsoftonline.com/common/oauth2/v2.0/token");
    expect(Object.fromEntries(new URLSearchParams(calls[0].body ?? ""))).toMatchObject({
      grant_type: "refresh_token",
      refresh_token: "r1",
      scope: "offline_access Calendars.ReadWrite",
    });
  });

  // Lot 6 · critères 1 et 4 : l'événement est créé à la date, avec un titre générique et le lien, sans nom.
  it("crée un événement sur la journée, avec le titre et le lien seulement", async () => {
    const { fetch, calls } = fakeFetch([{ status: 201, json: { id: "outlook-1" } }]);

    const id = await createMicrosoftGateway({ ...options, fetch }).createEvent("jeton", event);

    expect(id).toBe("outlook-1");
    expect(calls[0]).toMatchObject({ url: "https://graph.microsoft.com/v1.0/me/events", method: "POST" });
    expect(JSON.parse(calls[0].body ?? "")).toEqual({
      subject: "Contact prospect (Pipeline)",
      body: { contentType: "text", content: "https://pipeline.example/prospects/p1" },
      isAllDay: true,
      start: { dateTime: "2026-12-31T00:00:00", timeZone: "Europe/Paris" },
      end: { dateTime: "2027-01-01T00:00:00", timeZone: "Europe/Paris" },
    });
  });

  it("déplace puis supprime un événement", async () => {
    const { fetch, calls } = fakeFetch([{ json: {} }, { status: 204 }]);
    const gateway = createMicrosoftGateway({ ...options, fetch });

    await gateway.updateEvent("jeton", "outlook-1", event);
    await gateway.deleteEvent("jeton", "outlook-1");

    expect(calls.map((call) => [call.method, call.url])).toEqual([
      ["PATCH", "https://graph.microsoft.com/v1.0/me/events/outlook-1"],
      ["DELETE", "https://graph.microsoft.com/v1.0/me/events/outlook-1"],
    ]);
  });
});
