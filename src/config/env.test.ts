import { describe, expect, it } from "vitest";
import { createEnvReader, MissingEnvError } from "./env";

describe("lecture des variables d'environnement", () => {
  it("renvoie la valeur d'une variable, sans les espaces autour", () => {
    const env = createEnvReader({ DATABASE_URL: "  file:pipeline.db " });

    expect(env.get("DATABASE_URL")).toBe("file:pipeline.db");
  });

  it("traite une variable absente ou vide comme non définie", () => {
    const env = createEnvReader({ EMPTY: "", BLANK: "   " });

    expect(env.get("MISSING")).toBeUndefined();
    expect(env.get("EMPTY")).toBeUndefined();
    expect(env.get("BLANK")).toBeUndefined();
  });

  it("renvoie une variable obligatoire quand elle est définie", () => {
    const env = createEnvReader({ AUTH_PASSWORD: "secret" });

    expect(env.require("AUTH_PASSWORD")).toBe("secret");
  });

  it("refuse une variable obligatoire absente, avec un message qui la nomme", () => {
    const env = createEnvReader({ AUTH_PASSWORD: " " });

    expect(() => env.require("AUTH_PASSWORD")).toThrow(MissingEnvError);
    expect(() => env.require("AUTH_PASSWORD")).toThrow(
      "La variable d'environnement AUTH_PASSWORD est obligatoire.",
    );
  });

  it("lit la source au moment de l'appel, pas à la création", () => {
    const source: Record<string, string | undefined> = {};
    const env = createEnvReader(source);
    source.DATABASE_URL = "file:later.db";

    expect(env.get("DATABASE_URL")).toBe("file:later.db");
  });
});
