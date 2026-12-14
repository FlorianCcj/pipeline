"use client";

import { useSyncExternalStore } from "react";

import { Button } from "@/presentation/components/ui/button";

type Theme = "light" | "dark";

/** The theme is the `dark` class on <html>, set by the system (issue #15) or by these buttons. */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const currentTheme = (): Theme => (document.documentElement.classList.contains("dark") ? "dark" : "light");

export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme>(subscribe, currentTheme, () => "light");

  function apply(next: Theme) {
    document.documentElement.classList.toggle("dark", next === "dark");
  }

  return (
    <div role="group" aria-label="Thème affiché" className="flex gap-2">
      <Button
        variant={theme === "light" ? "default" : "outline"}
        aria-pressed={theme === "light"}
        onClick={() => apply("light")}
      >
        Clair
      </Button>
      <Button
        variant={theme === "dark" ? "default" : "outline"}
        aria-pressed={theme === "dark"}
        onClick={() => apply("dark")}
      >
        Sombre
      </Button>
    </div>
  );
}
