// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Unavailable } from "./unavailable";

afterEach(cleanup);

// Issue #10 : un message compréhensible et un moyen de réessayer.
describe("écran d'indisponibilité", () => {
  it("explique que les données sont injoignables et propose de réessayer", () => {
    const retry = vi.fn();
    render(<Unavailable onRetry={retry} />);

    expect(screen.getByRole("heading", { name: "Pipeline ne répond pas" })).toBeTruthy();
    expect(screen.getByText(/données ne sont pas joignables/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));

    expect(retry).toHaveBeenCalledOnce();
  });
});
