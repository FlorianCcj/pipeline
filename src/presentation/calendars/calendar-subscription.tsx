import type { FeedSubscription } from "@/service";

/** How to subscribe to the feed from Google Agenda and Outlook (lot 6, D-29). */
export function CalendarSubscription({ subscription }: { subscription: FeedSubscription }) {
  if (!subscription.enabled) {
    return (
      <p className="text-muted-foreground">
        Le flux est fermé. Pour l&apos;ouvrir, définissez CALENDAR_FEED_TOKEN (au moins 32 caractères, par exemple la
        sortie de openssl rand -hex 32) et APP_URL (l&apos;adresse publique de l&apos;app), puis redémarrez l&apos;app.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-foreground">Adresse du flux, à garder secrète :</p>
        <code className="break-all rounded-sm bg-muted px-2 py-1 text-sm text-foreground">{subscription.url}</code>
        <p className="text-muted-foreground">
          Qui connaît cette adresse voit les dates des prochains contacts, sans nom. Pour la révoquer, changez
          CALENDAR_FEED_TOKEN puis abonnez-vous à la nouvelle adresse.
        </p>
      </div>
      <section className="flex flex-col gap-2 border-t border-rule pt-6">
        <h2 className="text-xl font-semibold text-foreground">Google Agenda</h2>
        <p className="text-foreground">
          Sur ordinateur : Autres agendas, bouton +, À partir de l&apos;URL. Collez l&apos;adresse du flux, puis Ajouter
          l&apos;agenda.
        </p>
      </section>
      <section className="flex flex-col gap-2 border-t border-rule pt-6">
        <h2 className="text-xl font-semibold text-foreground">Outlook</h2>
        <p className="text-foreground">
          Calendrier, Ajouter un calendrier, S&apos;abonner à partir du web. Collez l&apos;adresse du flux, puis
          Importer.
        </p>
      </section>
      <p className="text-muted-foreground">
        Google et Outlook relisent le flux à leur rythme : un changement fait ici peut mettre plusieurs heures à y
        apparaître. Les menus peuvent changer de nom selon les versions.
      </p>
    </div>
  );
}
