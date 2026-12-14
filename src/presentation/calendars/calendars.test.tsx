// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CalendarSubscription } from "./calendar-subscription";

afterEach(cleanup);

const URL = "https://pipeline.example/agenda/jeton-de-test-assez-long-pour-le-flux-0123/pipeline.ics";

describe("abonnement aux calendriers", () => {
  it("explique comment ouvrir le flux quand il est fermé", () => {
    render(<CalendarSubscription subscription={{ enabled: false }} />);

    expect(screen.getByText(/CALENDAR_FEED_TOKEN/)).toBeTruthy();
    expect(screen.queryByText(/\.ics/)).toBeNull();
  });

  // Lot 6 : je m'abonne une fois au flux, depuis Google Agenda et depuis Outlook.
  it("donne l'adresse du flux et la marche à suivre dans Google Agenda et Outlook", () => {
    render(<CalendarSubscription subscription={{ enabled: true, url: URL }} />);

    expect(screen.getByText(URL)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Google Agenda" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Outlook" })).toBeTruthy();
    expect(screen.getByText(/plusieurs heures/)).toBeTruthy();
  });
});
