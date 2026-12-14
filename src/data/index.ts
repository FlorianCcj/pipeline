import "server-only";
import { lazyDatabase, migrate, openDatabase, readDatabaseConfig } from "./database";
import { env } from "@/config";
import { createSqlAuthRepository } from "./auth-repository";
import { createGoogleGateway, createMicrosoftGateway, readCalendarGatewayConfig, type CalendarGateway, type CalendarProvider } from "./calendar-gateways";
import { createSqlCalendarRepository } from "./calendar-repository";
import { createTokenCipher } from "./token-cipher";
import { createSqlContactRepository } from "./contact-repository";
import { createSqlProspectRepository } from "./prospect-repository";

// Composition root: the only place that picks the implementations, from the configuration.
// The database is opened on first use, so importing this module never touches it (e.g. at build time).
const getDatabase = lazyDatabase(async () => {
  const client = openDatabase(readDatabaseConfig());
  try {
    await migrate(client);
    return client;
  } catch (error) {
    client.close();
    throw error;
  }
});

export const prospectRepository = createSqlProspectRepository(getDatabase);
export const authRepository = createSqlAuthRepository(getDatabase);
export const contactRepository = createSqlContactRepository(getDatabase);

/** The calendar settings (lot 6), read on each call: none are needed to build or run the app. */
export const readCalendarSettings = () => readCalendarGatewayConfig(env);

export const calendarRepository = createSqlCalendarRepository(getDatabase, () => {
  const { encryptionKey } = readCalendarSettings();
  if (!encryptionKey) throw new Error("CALENDAR_ENCRYPTION_KEY is not set");
  return createTokenCipher(encryptionKey);
});

/** One adapter per configured calendar; `redirectUri` gives the OAuth return address of each. */
export function createCalendarGateways(
  redirectUri: (provider: CalendarProvider) => string,
): Partial<Record<CalendarProvider, CalendarGateway>> {
  const { google, microsoft } = readCalendarSettings();
  return {
    ...(google && { google: createGoogleGateway({ ...google, redirectUri: redirectUri("google") }) }),
    ...(microsoft && { microsoft: createMicrosoftGateway({ ...microsoft, redirectUri: redirectUri("microsoft") }) }),
  };
}

export { CALENDAR_PROVIDERS, CalendarConfigError, isCalendarProvider } from "./calendar-gateways";
export type { CalendarGateway, CalendarProvider, ExternalEvent } from "./calendar-gateways";
export type { CalendarConnection, CalendarRepository, PublishedEvent } from "./calendar-repository";

export type { ContactRepository, Exchange, NewExchange, PlannedContact } from "./contact-repository";
export type { AuthRepository, StoredPassword, StoredSession } from "./auth-repository";
export { PROSPECT_STAGES } from "./prospect-repository";
export type {
  Stage,
  NewProspect,
  Prospect,
  ProspectChanges,
  ProspectDetails,
  ProspectRepository,
} from "./prospect-repository";
