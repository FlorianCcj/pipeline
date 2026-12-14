import { readAuthConfig } from "@/service/auth-config";
import { readCalendarFeedConfig } from "@/service/calendar-feed-service";
import { readAppConfig } from "@/service/clock";

/**
 * Wrong authentication or app settings stop the process, with a message that names the variable (D-12):
 * the app never serves a page without them.
 */
export function checkStartup(): void {
  try {
    readAuthConfig();
    readAppConfig();
    readCalendarFeedConfig();
  } catch (error) {
    console.error(`Pipeline ne démarre pas. ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
