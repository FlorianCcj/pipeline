import { connection } from "next/server";
import { toICalendar } from "@/presentation/calendars/ical";
import { calendarFeedService } from "@/service";

/**
 * The iCal feed that Google Agenda and Outlook subscribe to (lot 6, D-29). No session: the secret token in
 * the address protects it, and the proxy lets only this path through.
 */
export async function GET(_request: Request, { params }: RouteContext<"/agenda/[token]/pipeline.ics">) {
  // Computed on every read, never cached.
  await connection();
  const { token } = await params;
  const events = await calendarFeedService.events(token);
  if (!events) {
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }
  return new Response(toICalendar(events, new Date()), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="pipeline.ics"',
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
