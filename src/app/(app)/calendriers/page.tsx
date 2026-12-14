import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarConnections } from "@/presentation/calendars/calendar-connections";
import { CALENDAR_RESULTS, calendarResult } from "@/presentation/calendars/calendar-state";
import { appTimeZone, getCalendarService } from "@/service";
import { connectCalendar, disconnectCalendar, syncCalendars } from "./actions";

export const metadata: Metadata = {
  title: "Calendriers · Pipeline",
};

export default function CalendarsPage({ searchParams }: PageProps<"/calendriers">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <h1 className="text-3xl font-semibold text-foreground">Calendriers</h1>
      <p className="text-muted-foreground">
        Chaque prochain contact est publié dans les calendriers connectés, avec un titre générique et le lien vers la
        fiche : ni nom ni coordonnée. La publication va dans un seul sens : une modification faite dans le calendrier
        ne change rien ici.
      </p>
      <Suspense fallback={<p className="text-muted-foreground">Chargement des calendriers…</p>}>
        <Calendars searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Calendars({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Read on every request (D-16).
  await connection();
  const result = calendarResult((await searchParams).resultat);
  return (
    <>
      {result ? (
        <p role="status" className={result === "connecte" ? "text-foreground" : "text-destructive"}>
          {CALENDAR_RESULTS[result]}
        </p>
      ) : null}
      <CalendarConnections
        calendars={await getCalendarService().status()}
        timeZone={appTimeZone()}
        connectAction={connectCalendar}
        disconnectAction={disconnectCalendar}
        syncAction={syncCalendars}
      />
    </>
  );
}
