/** Cookie that keeps the OAuth state between the departure to the provider and the return (lot 6). */
export const CALENDAR_STATE_COOKIE = "pipeline_calendar_state";
export const CALENDARS_PATH = "/calendriers";

/** What the return from a provider led to, as written in `?resultat=`. Never text from the URL itself. */
export const CALENDAR_RESULTS = {
  connecte: "Calendrier connecté : les prochains contacts y sont publiés.",
  refuse: "Connexion annulée : l'accès au calendrier n'a pas été accordé.",
  echec: "La connexion n'a pas abouti : recommencez.",
  "non-configure": "Ce calendrier n'est pas configuré.",
} as const;

export type CalendarResult = keyof typeof CALENDAR_RESULTS;

export function calendarResult(value: unknown): CalendarResult | null {
  return typeof value === "string" && Object.hasOwn(CALENDAR_RESULTS, value) ? (value as CalendarResult) : null;
}
