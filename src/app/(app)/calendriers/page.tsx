import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarSubscription } from "@/presentation/calendars/calendar-subscription";
import { calendarFeedService } from "@/service";

export const metadata: Metadata = {
  title: "Calendriers · Pipeline",
};

export default function CalendarsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-16">
      <h1 className="text-3xl font-semibold text-foreground">Calendriers</h1>
      <p className="text-muted-foreground">
        Abonnez Google Agenda et Outlook au flux de l&apos;app : chaque prochain contact y apparaît, avec un titre
        générique et le lien vers la fiche, ni nom ni coordonnée. La publication va dans un seul sens : une
        modification faite dans le calendrier ne change rien ici.
      </p>
      <Suspense fallback={<p className="text-muted-foreground">Chargement…</p>}>
        <Subscription />
      </Suspense>
    </main>
  );
}

async function Subscription() {
  // Read on every request (D-16).
  await connection();
  return <CalendarSubscription subscription={calendarFeedService.subscription()} />;
}
