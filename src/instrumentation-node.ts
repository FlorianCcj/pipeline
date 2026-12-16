import { checkDatabaseConfig } from "@/service";
import { readAuthConfig } from "@/service/auth-config";
import { readCalendarFeedConfig } from "@/service/calendar-feed-service";
import { readAppConfig } from "@/service/clock";

/**
 * Wrong authentication, app or database settings stop the process, with a message that names the variable
 * (D-12, D-41): the app never serves a page without them.
 */
export function checkStartup(): void {
  try {
    readAuthConfig();
    readAppConfig();
    readCalendarFeedConfig();
    checkDatabaseConfig();
  } catch (error) {
    console.error(`Pipeline ne démarre pas. ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
