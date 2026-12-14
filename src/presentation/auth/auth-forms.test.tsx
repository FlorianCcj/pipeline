// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordForm, type ChangePasswordFormState } from "./change-password-form";
import { LoginForm, type LoginFormState } from "./login-form";

afterEach(cleanup);

describe("formulaire de connexion", () => {
  it("propose un champ mot de passe masqué et un bouton Se connecter", () => {
    render(<LoginForm action={vi.fn()} />);

    expect(screen.getByLabelText("Mot de passe").getAttribute("type")).toBe("password");
    expect(screen.getByRole("button", { name: "Se connecter" })).toBeTruthy();
  });

  // Lot 2 · critère 1 : un mauvais mot de passe est refusé avec un message.
  it("affiche le refus renvoyé par le serveur", async () => {
    const action = vi.fn(async (): Promise<LoginFormState> => ({ errors: { password: "Mot de passe incorrect." } }));
    render(<LoginForm action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));

    expect(await screen.findByText("Mot de passe incorrect.")).toBeTruthy();
    expect(screen.getByLabelText("Mot de passe").getAttribute("aria-invalid")).toBe("true");
  });
});

describe("formulaire de changement de mot de passe", () => {
  it("propose le nouveau mot de passe et sa confirmation, masqués", () => {
    render(<ChangePasswordForm action={vi.fn()} />);

    expect(screen.getByLabelText("Nouveau mot de passe").getAttribute("type")).toBe("password");
    expect(screen.getByLabelText("Confirmation").getAttribute("type")).toBe("password");
    expect(screen.getByRole("button", { name: "Changer le mot de passe" })).toBeTruthy();
  });

  // Lot 2 · critère 2 : un nouveau mot de passe identique à l'ancien est refusé avec un message.
  it("affiche le refus renvoyé par le serveur", async () => {
    const action = vi.fn(
      async (): Promise<ChangePasswordFormState> => ({
        errors: { newPassword: "Le nouveau mot de passe doit être différent de l'ancien." },
      }),
    );
    render(<ChangePasswordForm action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "Changer le mot de passe" }));

    expect(await screen.findByText("Le nouveau mot de passe doit être différent de l'ancien.")).toBeTruthy();
    expect(screen.getByLabelText("Nouveau mot de passe").getAttribute("aria-invalid")).toBe("true");
  });
});
