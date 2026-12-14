import "server-only";
import { env, type EnvReader } from "@/config";
import type { ContactRepository, ProspectRepository } from "@/domain";
import { isFinal } from "./lifecycle-service";
import { sameText } from "./password";

/** The only text of an event in the feed, with the link to the sheet (D-09). */
export const FEED_EVENT_TITLE = "Contact prospect (Pipeline)";

const TOKEN_FORMAT = /^[A-Za-z0-9_-]{32,256}$/;

export interface CalendarFeedConfig {
  /** APP_URL: public address of the app, for the links in the events and the feed address. */
  appUrl: string;
  /** CALENDAR_FEED_TOKEN: the secret of the feed address. Null closes the feed. */
  feedToken: string | null;
}

export class CalendarFeedConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CalendarFeedConfigError";
  }
}

/** Reads the feed settings (D-29). Without a token, the app works and the feed stays closed. */
export function readCalendarFeedConfig(reader: EnvReader = env): CalendarFeedConfig {
  const rawUrl = reader.get("APP_URL") ?? "http://localhost:3000";
  let appUrl: string;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
    appUrl = url.toString().replace(/\/+$/, "");
  } catch {
    throw new CalendarFeedConfigError(
      "La variable d'environnement APP_URL doit être une URL http(s), par exemple https://pipeline.example.",
    );
  }

  const feedToken = reader.get("CALENDAR_FEED_TOKEN") ?? null;
  if (feedToken !== null && !TOKEN_FORMAT.test(feedToken)) {
    throw new CalendarFeedConfigError(
      "La variable d'environnement CALENDAR_FEED_TOKEN doit compter au moins 32 caractères parmi lettres, chiffres, « - » et « _ », par exemple la sortie de `openssl rand -hex 32`.",
    );
  }
  return { appUrl, feedToken };
}

/** One event of the feed: a stable id, a date, and nothing that names the prospect. */
export interface FeedEvent {
  uid: string;
  date: string;
  title: string;
  url: string;
}

export type FeedSubscription = { enabled: false } | { enabled: true; url: string };

interface Dependencies {
  contacts: ContactRepository;
  prospects: ProspectRepository;
  config: () => CalendarFeedConfig;
}

export function createCalendarFeedService({ contacts, prospects, config }: Dependencies) {
  return {
    /** The address to subscribe to from Google Agenda and Outlook, when the feed is open. */
    subscription(): FeedSubscription {
      const { appUrl, feedToken } = config();
      return feedToken ? { enabled: true, url: `${appUrl}/agenda/${feedToken}/pipeline.ics` } : { enabled: false };
    },

    /**
     * The next contacts of the active prospects (lot 6), or null when the token is wrong or the feed closed.
     * Only reads: nothing in the external calendars ever comes back into the app.
     */
    async events(token: unknown): Promise<FeedEvent[] | null> {
      const { appUrl, feedToken } = config();
      if (!feedToken || typeof token !== "string" || token.length > 256 || !sameText(token, feedToken)) return null;

      const [planned, all] = await Promise.all([contacts.listPlannedContacts(), prospects.list()]);
      const active = new Set(all.filter((prospect) => !isFinal(prospect.stage)).map((prospect) => prospect.id));
      return planned
        .filter((contact) => active.has(contact.prospectId))
        .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
        .map((contact) => ({
          uid: `${contact.id}@pipeline`,
          date: contact.date,
          title: FEED_EVENT_TITLE,
          url: `${appUrl}/prospects/${encodeURIComponent(contact.prospectId)}`,
        }));
    },
  };
}

export type CalendarFeedService = ReturnType<typeof createCalendarFeedService>;
