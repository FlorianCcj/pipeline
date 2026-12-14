import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import type { Access } from "@/service/auth-service";
import {
  CHANGE_PASSWORD_PATH,
  createAccessProxy,
  HOME_PATH,
  LOGIN_PATH,
  SESSION_COOKIE,
  UNAVAILABLE_PATH,
} from "./access-proxy";

function request(path: string, token?: string) {
  const headers = token ? { cookie: `${SESSION_COOKIE}=${token}` } : undefined;
  return new NextRequest(new URL(path, "http://localhost:3000"), { headers });
}

async function visit(access: Access, path: string, token?: string) {
  const getAccess = vi.fn(async () => access);
  const response = await createAccessProxy(getAccess)(request(path, token));
  const location = response.headers.get("location");
  return { getAccess, redirect: location ? new URL(location).pathname : null };
}

const PAGES = ["/", "/prospects", "/prospects/nouveau", "/design"];

describe("contrôle d'accès des pages", () => {
  // Lot 2 · critère 1 : sans connexion, n'importe quelle page renvoie vers la connexion.
  it.each(PAGES)("renvoie %s vers la connexion quand il faut se connecter", async (path) => {
    expect((await visit("login", path)).redirect).toBe(LOGIN_PATH);
  });

  it("laisse afficher la page de connexion à qui doit se connecter", async () => {
    expect((await visit("login", LOGIN_PATH)).redirect).toBeNull();
  });

  it("transmet le jeton de session au service", async () => {
    const { getAccess } = await visit("granted", "/prospects", "jeton");
    expect(getAccess).toHaveBeenCalledWith("jeton");
  });

  // Lot 2 · critère 2 : seul l'écran de changement est accessible.
  it.each([...PAGES, LOGIN_PATH])("renvoie %s vers le changement de mot de passe quand il est imposé", async (path) => {
    expect((await visit("change-password", path, "jeton")).redirect).toBe(CHANGE_PASSWORD_PATH);
  });

  it("laisse afficher l'écran de changement quand il est imposé", async () => {
    expect((await visit("change-password", CHANGE_PASSWORD_PATH, "jeton")).redirect).toBeNull();
  });

  // Lot 2 · critères 3 et 4 : avec l'accès (mode fixed connecté, ou mode off), les pages s'affichent.
  it.each(PAGES)("laisse afficher %s avec l'accès", async (path) => {
    expect((await visit("granted", path)).redirect).toBeNull();
  });

  it.each([LOGIN_PATH, CHANGE_PASSWORD_PATH])("renvoie %s vers l'accueil quand l'accès est déjà donné", async (path) => {
    expect((await visit("granted", path)).redirect).toBe(HOME_PATH);
  });
});

describe("flux iCal des calendriers", () => {
  // Lot 6 : Google Agenda et Outlook lisent le flux sans session ; son jeton secret le protège (D-29).
  it.each(["/agenda/un-jeton/pipeline.ics", "/agenda/autre/pipeline.ics"])(
    "laisse passer %s sans demander la session",
    async (path) => {
      const { getAccess, redirect } = await visit("login", path);

      expect(redirect).toBeNull();
      expect(getAccess).not.toHaveBeenCalled();
    },
  );

  it.each(["/agenda", "/agenda/un-jeton", "/agenda/un-jeton/autre.ics", "/agenda/a/b/pipeline.ics"])(
    "protège %s comme toute autre page",
    async (path) => {
      expect((await visit("login", path)).redirect).toBe(LOGIN_PATH);
    },
  );
});

// Issue #10 : quand la base ne répond pas, une page compréhensible, pas l'erreur générique.
describe("base de données injoignable", () => {
  it("montre la page « indisponible », sans changer l'adresse", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const getAccess = vi.fn(async (): Promise<Access> => {
      throw new Error("connect ECONNREFUSED");
    });

    const response = await createAccessProxy(getAccess)(request("/prospects"));

    expect(response.headers.get("location")).toBeNull();
    expect(new URL(response.headers.get("x-middleware-rewrite") ?? "").pathname).toBe(UNAVAILABLE_PATH);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("affiche la page « indisponible » sans demander la session", async () => {
    const { getAccess, redirect } = await visit("login", UNAVAILABLE_PATH);

    expect(redirect).toBeNull();
    expect(getAccess).not.toHaveBeenCalled();
  });
});

