import { describe, expect, it } from "vitest";
import { hashPassword, hashToken, newSessionToken, verifyPassword } from "./password";

describe("hachage des mots de passe", () => {
  it("vérifie le bon mot de passe et refuse un autre", async () => {
    const hash = await hashPassword("correct horse battery");

    expect(hash).not.toContain("correct horse battery");
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("correct horse batterie", hash)).toBe(false);
  });

  it("sale chaque hachage", async () => {
    expect(await hashPassword("même mot")).not.toBe(await hashPassword("même mot"));
  });

  it("refuse un hachage mal formé sans lever d'erreur", async () => {
    expect(await verifyPassword("x", "pas-un-hachage")).toBe(false);
  });
});

describe("jetons de session", () => {
  it("tire des jetons différents et les hache de façon stable", () => {
    const token = newSessionToken();

    expect(token).not.toBe(newSessionToken());
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toContain(token);
  });
});
