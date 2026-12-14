import { Button } from "@/presentation/components/ui/button";
import type { CalendarProvider, CalendarStatus } from "@/service";

const NAMES: Record<CalendarProvider, string> = { google: "Google Agenda", microsoft: "Outlook" };
const ENV_PREFIX: Record<CalendarProvider, string> = { google: "GOOGLE", microsoft: "MICROSOFT" };

type FormAction = (formData: FormData) => void | Promise<void>;

function formatMoment(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone }).format(date);
}

/** The external calendars: connect them once, then each planned contact is published there (lot 6). */
export function CalendarConnections({
  calendars,
  timeZone,
  connectAction,
  disconnectAction,
  syncAction,
}: {
  calendars: CalendarStatus[];
  timeZone?: string;
  connectAction: FormAction;
  disconnectAction: FormAction;
  syncAction: FormAction;
}) {
  return (
    <div className="flex flex-col gap-8">
      {calendars.map((calendar) => {
        const name = NAMES[calendar.provider];
        const headingId = `calendar-${calendar.provider}`;
        return (
          <section key={calendar.provider} aria-labelledby={headingId} className="flex flex-col gap-3 border-t border-rule pt-6">
            <h2 id={headingId} className="text-xl font-semibold text-foreground">
              {name}
            </h2>
            {!calendar.configured ? (
              <>
                <p className="text-muted-foreground">
                  Pas encore configuré : définissez {ENV_PREFIX[calendar.provider]}_CLIENT_ID,{" "}
                  {ENV_PREFIX[calendar.provider]}_CLIENT_SECRET et CALENDAR_ENCRYPTION_KEY, puis redémarrez l&apos;app.
                  Adresse de retour à déclarer dans le client OAuth :
                </p>
                <code className="break-all text-sm text-foreground">{calendar.redirectUri}</code>
              </>
            ) : calendar.connected ? (
              <>
                <p className="text-foreground">
                  Connecté
                  {calendar.connectedAt ? ` depuis le ${formatMoment(calendar.connectedAt, timeZone)}` : ""}.
                </p>
                <p className="text-muted-foreground">
                  {calendar.lastSyncAt
                    ? `Dernière publication : ${formatMoment(calendar.lastSyncAt, timeZone)}.`
                    : "Aucune publication pour l'instant."}
                </p>
                {calendar.lastError ? <p className="text-destructive">{calendar.lastError}</p> : null}
                <form action={disconnectAction}>
                  <Button type="submit" name="provider" value={calendar.provider} variant="outline">
                    Déconnecter {name}
                  </Button>
                </form>
              </>
            ) : (
              <>
                <p className="text-muted-foreground">Pas encore connecté.</p>
                <form action={connectAction}>
                  <Button type="submit" name="provider" value={calendar.provider}>
                    Connecter {name}
                  </Button>
                </form>
              </>
            )}
          </section>
        );
      })}
      {calendars.some((calendar) => calendar.connected) ? (
        <form action={syncAction} className="border-t border-rule pt-6">
          <Button type="submit" variant="outline">
            Publier maintenant
          </Button>
        </form>
      ) : null}
    </div>
  );
}
