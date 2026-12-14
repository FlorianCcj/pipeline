// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProspectList } from "./prospect-list";
import { STAGE_LABELS } from "./stage-labels";
import { StageControl, type StageFormState } from "./stage-control";
import { StageFilter } from "./stage-filter";

afterEach(cleanup);

describe("étapes", () => {
  it("nomme les cinq étapes (D-02)", () => {
    expect(STAGE_LABELS).toEqual({
      nouveau: "Nouveau",
      contacte: "Contacté",
      "en-discussion": "En discussion",
      gagne: "Gagné",
      perdu: "Perdu",
    });
  });

  // Lot 5 · critère 1 : la liste affiche l'étape de chaque prospect.
  it("affiche l'étape de chaque prospect dans la liste", () => {
    render(<ProspectList prospects={[{ id: "a", lastName: "Martin", firstName: "Claire", stage: "contacte" }]} />);

    expect(screen.getByRole("listitem").textContent).toContain("Contacté");
  });
});

describe("filtre par étape", () => {
  // Lot 5 · critère 2 : je filtre la liste sur une étape.
  it("propose toutes les étapes, et marque celle qui est choisie", () => {
    render(<StageFilter current="contacte" />);

    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Toutes", "Nouveau", "Contacté", "En discussion", "Gagné", "Perdu"]);
    expect(screen.getByRole("link", { name: "Toutes" }).getAttribute("href")).toBe("/prospects");
    expect(screen.getByRole("link", { name: "Contacté" }).getAttribute("href")).toBe("/prospects?etape=contacte");
    expect(screen.getByRole("link", { name: "Contacté" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Toutes" }).getAttribute("aria-current")).toBeNull();
  });

  it("marque « Toutes » sans filtre", () => {
    render(<StageFilter current={null} />);

    expect(screen.getByRole("link", { name: "Toutes" }).getAttribute("aria-current")).toBe("page");
  });
});

describe("changement d'étape", () => {
  const initial: StageFormState = { errors: {} };

  // Lot 5 · critère 1 : sur la fiche, je fais passer le prospect à l'étape suivante.
  it("affiche l'étape et propose les étapes suivantes possibles", async () => {
    const action = vi.fn(async (_state: StageFormState, formData: FormData) => {
      expect(formData.get("stage")).toBe("contacte");
      return initial;
    });
    render(<StageControl stage="nouveau" allowed={["contacte", "perdu"]} initialState={initial} action={action} />);

    expect(screen.getByText("Nouveau")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Marquer comme perdu" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Passer à « Contacté »" }));

    await vi.waitFor(() => expect(action).toHaveBeenCalledOnce());
  });

  it("indique qu'un prospect gagné ou perdu est sorti du suivi", () => {
    render(<StageControl stage="gagne" allowed={[]} initialState={initial} action={vi.fn()} />);

    expect(screen.getByText("Gagné")).toBeTruthy();
    expect(screen.getByText(/sorti du suivi/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("affiche le refus renvoyé par le serveur", async () => {
    const action = vi.fn(async (): Promise<StageFormState> => ({ errors: { stage: "Ce passage d'étape n'est pas possible." } }));
    render(<StageControl stage="nouveau" allowed={["contacte"]} initialState={initial} action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Passer à « Contacté »" }));

    expect(await screen.findByText("Ce passage d'étape n'est pas possible.")).toBeTruthy();
  });
});
