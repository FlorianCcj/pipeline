"use client";

import { useState } from "react";

import { Button } from "@/presentation/components/ui/button";

type Theme = "light" | "dark";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  function apply(next: Theme) {
    document.documentElement.classList.toggle("dark", next === "dark");
    setTheme(next);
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
