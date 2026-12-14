"use client";

import { Button } from "@/presentation/components/ui/button";

/** When the data cannot be reached: what happened, and a way to try again (issue #10). */
export function Unavailable({ onRetry }: { onRetry?: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold text-foreground">Pipeline ne répond pas</h1>
      <p className="text-foreground">
        Les données ne sont pas joignables pour l&apos;instant. Réessayez dans un instant ; si le problème dure, la base
        de données est sans doute arrêtée ou mal configurée (DATABASE_URL).
      </p>
      <div>
        <Button type="button" onClick={onRetry ?? (() => window.location.reload())}>
          Réessayer
        </Button>
      </div>
    </main>
  );
}
