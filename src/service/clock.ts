import "server-only";
import { env, type EnvReader } from "@/config";

export interface AppConfig {
  /** APP_TIME_ZONE, default Europe/Paris: the user's calendar day ("today") is computed in it. */
  timeZone: string;
}

export class AppConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppConfigError";
  }
}

/** Picks from the environment what the whole app shares, and checks it. */
export function readAppConfig(reader: EnvReader = env): AppConfig {
  const timeZone = reader.get("APP_TIME_ZONE") ?? "Europe/Paris";
  try {
    new Intl.DateTimeFormat("fr", { timeZone });
  } catch {
    throw new AppConfigError(`APP_TIME_ZONE doit être un fuseau horaire IANA, par exemple Europe/Paris (reçu : « ${timeZone} »).`);
  }
  return { timeZone };
}

/** The calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function todayIn(timeZone: string, now: Date): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** True when the text is a real calendar date written YYYY-MM-DD. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
