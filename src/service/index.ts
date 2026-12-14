import "server-only";
import {
  authRepository,
  calendarRepository,
  contactRepository,
  createCalendarGateways,
  prospectRepository,
  readCalendarSettings,
} from "@/data";
import { readAuthConfig } from "./auth-config";
import { createAuthService, type AuthService } from "./auth-service";
import { readAppConfig, todayIn } from "./clock";
import { calendarRedirectUri, createCalendarService, withCalendarSync, type CalendarService } from "./calendar-service";
import { createContactService } from "./contact-service";
import { createLifecycleService } from "./lifecycle-service";
import { createProspectService } from "./prospect-service";

/** Today's calendar date in APP_TIME_ZONE, read on each call. */
const today = () => todayIn(readAppConfig().timeZone, new Date());

/** The time zone of the user's calendar day (APP_TIME_ZONE), read on each call. */
export const appTimeZone = () => readAppConfig().timeZone;

let calendarService: CalendarService | undefined;

/** Built on first use, so that building the app never needs the calendar settings. */
export function getCalendarService(): CalendarService {
  if (!calendarService) {
    const { appUrl } = readCalendarSettings();
    calendarService = createCalendarService({
      repository: calendarRepository,
      contacts: contactRepository,
      gateways: createCalendarGateways((provider) => calendarRedirectUri(appUrl, provider)),
      appUrl,
      timeZone: appTimeZone,
    });
  }
  return calendarService;
}

/** Each write that creates, moves or removes a planned contact is published to the calendars (lot 6). */
const publish = () => getCalendarService().reconcile();

// Wires the services to the repositories chosen by the data layer.
export const prospectService = withCalendarSync(createProspectService(prospectRepository, { today }), ["remove"], publish);
export const contactService = withCalendarSync(
  createContactService({ contacts: contactRepository, prospects: prospectRepository, today }),
  ["closeExchange", "moveNextContact", "removeNextContact"],
  publish,
);
export const lifecycleService = withCalendarSync(
  createLifecycleService({ prospects: prospectRepository, contacts: contactRepository }),
  ["changeStage"],
  publish,
);

/** Checks the calendar settings at startup; throws CalendarConfigError naming the variable. */
export function checkCalendarConfig(): void {
  readCalendarSettings();
}
export { allowedStages, isFinal } from "./lifecycle-service";

/** Today's calendar date in APP_TIME_ZONE, for default form values. */
export { today };

let authService: AuthService | undefined;

/** Built on first use, so that building the app never needs the authentication settings. */
export function getAuthService(): AuthService {
  authService ??= createAuthService({ config: readAuthConfig(), repository: authRepository });
  return authService;
}

export type { CalendarProvider, Exchange, PlannedContact, Prospect, ProspectDetails, Stage } from "@/data";
export type { CalendarService, CalendarStatus } from "./calendar-service";
export type { ContactErrors, ContactToMake } from "./contact-service";
export type {
  AddProspectResult,
  ProspectErrors,
  ProspectInput,
  ProspectSheetErrors,
  ProspectSheetInput,
} from "./prospect-service";
export type { Access, AuthService, ChangePasswordErrors } from "./auth-service";
