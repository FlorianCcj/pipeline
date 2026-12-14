// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeleteProspectButton, ProspectSheetForm, type ProspectSheetFormState } from "./prospect-sheet";

afterEach(cleanup);

const state = (overrides: Partial<ProspectSheetFormState> = {}): ProspectSheetFormState => ({
  values: {
    lastName: "Martin",
    firstName: "Claire",
    birthDate: "1985-04-12",
    emails: ["claire@exemple.fr", "c.martin@travail.fr"],
    phones: ["06 12 34 56 78"],
  },
  errors: {},
  saved: false,
  revision: 0,
  ...overrides,
});

const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

describe("fiche d'un prospect", () => {
  // Lot 3 · critère 1 : la fiche affiche les deux adresses mail.
  it("affiche le nom, la date de naissance, chaque mail et chaque téléphone", () => {
    render(<ProspectSheetForm initialState={state()} action={vi.fn()} />);

    expect(value("Nom")).toBe("Martin");
    expect(value("Prénom (facultatif)")).toBe("Claire");
    expect(value("Date de naissance")).toBe("1985-04-12");
    expect(screen.getByLabelText("Date de naissance").getAttribute("type")).toBe("date");
    expect(value("Mail 1")).toBe("claire@exemple.fr");
    expect(value("Mail 2")).toBe("c.martin@travail.fr");
    expect(value("Téléphone 1")).toBe("06 12 34 56 78");
  });

  it("ajoute et retire des lignes de mail et de téléphone", () => {
    render(<ProspectSheetForm initialState={state()} action={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Ajouter un mail" }));
    expect(value("Mail 3")).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "Retirer le mail 1" }));
    expect(value("Mail 1")).toBe("c.martin@travail.fr");
    expect(screen.queryByLabelText("Mail 3")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Ajouter un téléphone" }));
    expect(value("Téléphone 2")).toBe("");
  });

  // Lot 3 · critère 2 : un mail mal formé ou une date de naissance future sont refusés avec un message.
  it("affiche le refus renvoyé par le serveur à côté du bon champ", async () => {
    const action = vi.fn(
      async (): Promise<ProspectSheetFormState> =>
        state({
          errors: {
            "emails.1": "Adresse mail invalide.",
            birthDate: "La date de naissance ne peut pas être dans le futur.",
          },
          revision: 1,
        }),
    );
    render(<ProspectSheetForm initialState={state()} action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Adresse mail invalide.")).toBeTruthy();
    expect(screen.getByText("La date de naissance ne peut pas être dans le futur.")).toBeTruthy();
    expect(screen.getByLabelText("Mail 2").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Mail 1").getAttribute("aria-invalid")).toBeNull();
    expect(screen.getByLabelText("Date de naissance").getAttribute("aria-invalid")).toBe("true");
  });

  it("confirme l'enregistrement", async () => {
    const action = vi.fn(async (): Promise<ProspectSheetFormState> => state({ saved: true, revision: 1 }));
    render(<ProspectSheetForm initialState={state()} action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Fiche enregistrée.")).toBeTruthy();
  });
});

describe("effacement d'un prospect", () => {
  // Lot 3 · critère 4 : j'efface le prospect, après confirmation.
  it("demande une confirmation avant d'effacer", async () => {
    const action = vi.fn(async () => {});
    render(<DeleteProspectButton action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Effacer le prospect" }));
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByText(/définitivement/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByRole("button", { name: "Confirmer l'effacement" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Effacer le prospect" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'effacement" }));
    await vi.waitFor(() => expect(action).toHaveBeenCalledOnce());
  });
});
