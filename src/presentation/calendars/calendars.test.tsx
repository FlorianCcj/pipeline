// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CalendarStatus } from "@/service";
import { CalendarConnections } from "./calendar-connections";

afterEach(cleanup);

const base: CalendarStatus = {
  provider: "google",
  configured: true,
  connected: false,
  connectedAt: null,
  lastSyncAt: null,
  lastError: null,
  redirectUri: "https://pipeline.example/calendriers/google/retour",
};

const actions = { connectAction: vi.fn(), disconnectAction: vi.fn(), syncAction: vi.fn() };

function section(name: string) {
  return within(screen.getByRole("region", { name }));
}

describe("calendriers externes", () => {
  it("explique comment configurer un calendrier qui ne l'est pas", () => {
    render(<CalendarConnections calendars={[{ ...base, configured: false }]} {...actions} />);

    const google = section("Google Agenda");
    expect(google.getByText(/GOOGLE_CLIENT_ID/)).toBeTruthy();
    expect(google.getByText("https://pipeline.example/calendriers/google/retour")).toBeTruthy();
    expect(google.queryByRole("button")).toBeNull();
  });

  // Lot 6 : je connecte une fois mon compte Google et mon compte Outlook.
  it("propose de connecter un calendrier configuré", () => {
    render(
      <CalendarConnections
        calendars={[base, { ...base, provider: "microsoft", redirectUri: "https://pipeline.example/calendriers/microsoft/retour" }]}
        {...actions}
      />,
    );

    expect(section("Google Agenda").getByRole("button", { name: "Connecter Google Agenda" })).toBeTruthy();
    expect(section("Outlook").getByRole("button", { name: "Connecter Outlook" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Publier maintenant" })).toBeNull();
  });

  it("affiche un calendrier connecté, sa dernière publication et sa dernière erreur", () => {
    render(
      <CalendarConnections
        calendars={[
          {
            ...base,
            connected: true,
            connectedAt: new Date("2026-12-14T09:00:00Z"),
            lastSyncAt: new Date("2026-12-14T10:30:00Z"),
            lastError: "Google a refusé le jeton.",
          },
        ]}
        {...actions}
      />,
    );

    const google = section("Google Agenda");
    expect(google.getByText(/Connecté/)).toBeTruthy();
    expect(google.getByText("Google a refusé le jeton.")).toBeTruthy();
    expect(google.getByRole("button", { name: "Déconnecter Google Agenda" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Publier maintenant" })).toBeTruthy();
  });
});
