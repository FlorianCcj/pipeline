// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProspectForm, type ProspectFormState } from "./prospect-form";
import { ProspectList } from "./prospect-list";

afterEach(cleanup);

describe("liste des prospects", () => {
  it("indique qu'il n'y a encore aucun prospect", () => {
    render(<ProspectList prospects={[]} />);

    expect(screen.getByText("Aucun prospect pour l'instant.")).toBeTruthy();
  });

  // Lot 1 · critère 1 : j'ajoute « Martin Claire », la liste affiche « Martin Claire ».
  it("affiche chaque prospect par son nom puis son prénom", () => {
    render(
      <ProspectList
        prospects={[
          { id: "1", lastName: "Martin", firstName: "Claire", stage: "nouveau" },
          { id: "2", lastName: "Bernard", firstName: null, stage: "nouveau" },
        ]}
      />,
    );

    const names = screen.getAllByRole("link").map((link) => link.textContent);
    expect(names).toEqual(["Martin Claire", "Bernard"]);
  });

  it("ouvre la fiche de chaque prospect", () => {
    render(<ProspectList prospects={[{ id: "abc", lastName: "Martin", firstName: "Claire", stage: "nouveau" }]} />);

    expect(screen.getByRole("link", { name: "Martin Claire" }).getAttribute("href")).toBe("/prospects/abc");
  });
});

describe("formulaire d'ajout d'un prospect", () => {
  it("propose un nom, un prénom et un bouton Enregistrer", () => {
    render(<ProspectForm action={vi.fn()} />);

    expect(screen.getByLabelText("Nom")).toBeTruthy();
    expect(screen.getByLabelText("Prénom (facultatif)")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeTruthy();
  });

  // Lot 1 · critère 3 : sans nom, un message indique que le nom est obligatoire.
  it("affiche le message d'erreur renvoyé pour le nom", async () => {
    const action = vi.fn(
      async (): Promise<ProspectFormState> => ({
        errors: { lastName: "Le nom est obligatoire." },
        values: { lastName: "", firstName: "Claire" },
      }),
    );
    render(<ProspectForm action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Le nom est obligatoire.")).toBeTruthy();
    expect(screen.getByLabelText("Nom").getAttribute("aria-invalid")).toBe("true");
    expect((screen.getByLabelText("Prénom (facultatif)") as HTMLInputElement).value).toBe("Claire");
    expect(action).toHaveBeenCalledOnce();
  });

  it("affiche le message d'erreur renvoyé pour le prénom", async () => {
    const action = vi.fn(
      async (): Promise<ProspectFormState> => ({
        errors: { firstName: "Le prénom est invalide." },
        values: { lastName: "Martin", firstName: "" },
      }),
    );
    render(<ProspectForm action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Le prénom est invalide.")).toBeTruthy();
    expect(screen.getByLabelText("Prénom (facultatif)").getAttribute("aria-invalid")).toBe("true");
  });
});
