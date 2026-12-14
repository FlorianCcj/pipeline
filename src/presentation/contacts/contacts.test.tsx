// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExchangeForm } from "./exchange-form";
import { emptyExchangeForm, type ExchangeFormState } from "./exchange-state";
import { ExchangeList } from "./exchange-list";
import { formatDate } from "./format-date";
import { NextContactForm, type NextContactFormState } from "./next-contact-form";
import { ToContactList } from "./to-contact-list";

afterEach(cleanup);

describe("dates", () => {
  it("écrit une date en toutes lettres, sans décalage de fuseau", () => {
    expect(formatDate("2026-12-21")).toBe("lundi 21 décembre 2026");
    expect(formatDate("2027-01-01")).toBe("vendredi 1 janvier 2027");
  });
});

describe("formulaire d'échange", () => {
  it("propose la date du jour, une note et la date du prochain contact", () => {
    render(<ExchangeForm initialState={emptyExchangeForm("2026-12-14")} action={vi.fn()} />);

    expect((screen.getByLabelText("Date de l'échange") as HTMLInputElement).value).toBe("2026-12-14");
    expect(screen.getByLabelText("Note").tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("Date du prochain contact").getAttribute("type")).toBe("date");
    expect(screen.getByRole("button", { name: "Clôturer l'échange" })).toBeTruthy();
  });

  // Lot 4 · critère 1 : clôturer sans date de prochain contact est refusé, avec un message.
  it("affiche le refus de clôture renvoyé par le serveur", async () => {
    const message = "La date du prochain contact est obligatoire pour clôturer l'échange.";
    const action = vi.fn(
      async (state: ExchangeFormState): Promise<ExchangeFormState> => ({
        ...state,
        errors: { nextContactDate: message },
        revision: 1,
      }),
    );
    render(<ExchangeForm initialState={emptyExchangeForm("2026-12-14")} action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Clôturer l'échange" }));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByLabelText("Date du prochain contact").getAttribute("aria-invalid")).toBe("true");
  });

  it("confirme l'échange enregistré", async () => {
    const action = vi.fn(
      async (): Promise<ExchangeFormState> => ({ ...emptyExchangeForm("2026-12-14"), saved: true, revision: 1 }),
    );
    render(<ExchangeForm initialState={emptyExchangeForm("2026-12-14")} action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Clôturer l'échange" }));

    expect(await screen.findByText("Échange enregistré.")).toBeTruthy();
  });
});

describe("historique des échanges", () => {
  it("affiche chaque échange avec sa note et le prochain contact prévu", () => {
    render(
      <ExchangeList
        exchanges={[
          { id: "e1", prospectId: "p", date: "2026-12-14", note: "Premier appel", nextContactDate: "2026-12-21" },
        ]}
      />,
    );

    const item = screen.getByRole("listitem");
    expect(item.textContent).toContain("lundi 14 décembre 2026");
    expect(item.textContent).toContain("Premier appel");
    expect(item.textContent).toContain("lundi 21 décembre 2026");
  });

  it("indique qu'il n'y a pas encore d'échange", () => {
    render(<ExchangeList exchanges={[]} />);

    expect(screen.getByText("Aucun échange pour l'instant.")).toBeTruthy();
  });
});

describe("à contacter", () => {
  const contacts = [
    { prospect: { id: "paul", lastName: "Bernard", firstName: "Paul", stage: "contacte" as const }, date: "2026-12-14", due: true },
    { prospect: { id: "claire", lastName: "Martin", firstName: "Claire", stage: "nouveau" as const }, date: "2026-12-21", due: false },
  ];

  // Lot 4 · critère 2 : le prospect figure à la date de son prochain contact.
  it("affiche chaque prospect à sa date, avec un lien vers sa fiche", () => {
    render(<ToContactList contacts={contacts} />);

    const items = screen.getAllByRole("listitem");
    expect(items[1].textContent).toContain("lundi 21 décembre 2026");
    expect(within(items[1]).getByRole("link", { name: "Martin Claire" }).getAttribute("href")).toBe(
      "/prospects/claire",
    );
  });

  // Lot 4 · critère 3 : un contact dû apparaît en tête, marqué comme dû (rouge de marge).
  it("marque les contacts dus, dans l'ordre reçu", () => {
    render(<ToContactList contacts={contacts} />);

    const [first, second] = screen.getAllByRole("listitem");
    expect(within(first).getByText("Dû")).toBeTruthy();
    expect(first.getAttribute("data-due")).toBe("true");
    expect(first.className).toContain("border-l-destructive");
    expect(second.getAttribute("data-due")).toBeNull();
    expect(within(second).queryByText("Dû")).toBeNull();
  });

  it("indique qu'il n'y a personne à contacter", () => {
    render(<ToContactList contacts={[]} />);

    expect(screen.getByText("Personne à contacter pour l'instant.")).toBeTruthy();
  });
});

describe("prochain contact", () => {
  const initial: NextContactFormState = { errors: {}, saved: false, revision: 0 };

  it("affiche la date prévue et propose d'en changer", () => {
    render(<NextContactForm date="2026-12-21" initialState={initial} action={vi.fn()} />);

    expect(screen.getByText("lundi 21 décembre 2026")).toBeTruthy();
    expect((screen.getByLabelText("Nouvelle date") as HTMLInputElement).value).toBe("2026-12-21");
    expect(screen.getByRole("button", { name: "Changer la date" })).toBeTruthy();
  });

  // Lot 5 · critère 4 : supprimer le prochain contact d'un prospect actif est refusé, avec un message.
  it("envoie la demande de suppression et affiche son refus", async () => {
    const message = "Un prospect actif garde toujours un prochain contact : changez sa date.";
    const action = vi.fn(
      async (_state: NextContactFormState, formData: FormData): Promise<NextContactFormState> => ({
        errors: formData.get("intent") === "remove" ? { form: message } : {},
        saved: false,
        revision: 1,
      }),
    );
    render(<NextContactForm date="2026-12-21" initialState={initial} action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Supprimer le prochain contact" }));

    expect(await screen.findByText(message)).toBeTruthy();
  });

  it("affiche le refus renvoyé par le serveur", async () => {
    const action = vi.fn(
      async (): Promise<NextContactFormState> => ({
        errors: { date: "Le prochain contact ne peut pas être dans le passé." },
        saved: false,
        revision: 1,
      }),
    );
    render(<NextContactForm date="2026-12-21" initialState={initial} action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Changer la date" }));

    expect(await screen.findByText("Le prochain contact ne peut pas être dans le passé.")).toBeTruthy();
  });
});
