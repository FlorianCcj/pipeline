import "server-only";
import { authRepository, contactRepository, prospectRepository } from "@/data";
import { readAuthConfig } from "./auth-config";
import { createAuthService, type AuthService } from "./auth-service";
import { readAppConfig, todayIn } from "./clock";
import { createCalendarFeedService, readCalendarFeedConfig } from "./calendar-feed-service";
import { createContactService } from "./contact-service";
import { createLifecycleService } from "./lifecycle-service";
import { createProspectService } from "./prospect-service";

/** Today's calendar date in APP_TIME_ZONE, read on each call. */
const today = () => todayIn(readAppConfig().timeZone, new Date());

// Wires the services to the repositories chosen by the data layer.
export const prospectService = createProspectService(prospectRepository, { today });
export const contactService = createContactService({ contacts: contactRepository, prospects: prospectRepository, today });
export const lifecycleService = createLifecycleService({ prospects: prospectRepository, contacts: contactRepository });
export { allowedStages, isFinal } from "./lifecycle-service";
/** The iCal feed of the next contacts (lot 6); its settings are read on each call. */
export const calendarFeedService = createCalendarFeedService({
  contacts: contactRepository,
  prospects: prospectRepository,
  config: () => readCalendarFeedConfig(),
});

/** Today's calendar date in APP_TIME_ZONE, for default form values. */
export { today };
/** Startup check of the database settings (D-41). */
export { checkDatabaseConfig } from "@/data";

let authService: AuthService | undefined;

/** Built on first use, so that building the app never needs the authentication settings. */
export function getAuthService(): AuthService {
  authService ??= createAuthService({ config: readAuthConfig(), repository: authRepository });
  return authService;
}

export type { Exchange, PlannedContact, Prospect, ProspectDetails, Stage } from "@/domain";
export type { ContactErrors, ContactToMake } from "./contact-service";
export type { FeedEvent, FeedSubscription } from "./calendar-feed-service";
export type {
  AddProspectResult,
  ProspectErrors,
  ProspectInput,
  ProspectSheetErrors,
  ProspectSheetInput,
} from "./prospect-service";
export type { Access, AuthService, ChangePasswordErrors } from "./auth-service";
