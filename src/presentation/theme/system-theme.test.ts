// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_THEME_SCRIPT } from "./system-theme";

type Listener = () => void;

function mockSystem(dark: boolean) {
  const listeners: Listener[] = [];
  const media = {
    matches: dark,
    addEventListener: (_type: string, listener: Listener) => listeners.push(listener),
  };
  vi.stubGlobal("matchMedia", vi.fn(() => media));
  return {
    change(next: boolean) {
      media.matches = next;
      for (const listener of listeners) listener();
    },
  };
}

const run = () => new Function(SYSTEM_THEME_SCRIPT)();
const isDark = () => document.documentElement.classList.contains("dark");

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.classList.remove("dark");
});

// Issue #15 : l'app suit le réglage clair ou sombre du système.
describe("thème du système", () => {
  it("applique le thème sombre quand le système est en sombre", () => {
    mockSystem(true);

    run();

    expect(isDark()).toBe(true);
  });

  it("reste clair quand le système est en clair", () => {
    mockSystem(false);

    run();

    expect(isDark()).toBe(false);
  });

  it("suit le système quand son réglage change", () => {
    const system = mockSystem(false);
    run();

    system.change(true);
    expect(isDark()).toBe(true);

    system.change(false);
    expect(isDark()).toBe(false);
  });

  it("ne casse rien sans matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);

    expect(run).not.toThrow();
    expect(isDark()).toBe(false);
  });
});
