// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { COLOR_TOKENS, DesignSystem } from "./design-system";

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("dark");
});

describe("DesignSystem", () => {
  it("shows a swatch for every color token", () => {
    render(<DesignSystem />);

    for (const { token } of COLOR_TOKENS) {
      expect(screen.getByText(`--${token}`)).toBeDefined();
    }
  });

  it("shows the multi-line field", () => {
    render(<DesignSystem />);

    expect(screen.getByLabelText("Note (zone de texte)").tagName).toBe("TEXTAREA");
  });

  it("switches the dark class on the document", () => {
    render(<DesignSystem />);

    fireEvent.click(screen.getByRole("button", { name: "Sombre" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Clair" }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  // Issue #15 : la bascule montre le thème appliqué, y compris celui venu du système.
  it("shows the theme already applied by the system", () => {
    document.documentElement.classList.add("dark");

    render(<DesignSystem />);

    expect(screen.getByRole("button", { name: "Sombre" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Clair" }).getAttribute("aria-pressed")).toBe("false");
  });
});
