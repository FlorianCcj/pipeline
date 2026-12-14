import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import type { Access } from "@/service/auth-service";
import { CHANGE_PASSWORD_PATH, createAccessProxy, HOME_PATH, LOGIN_PATH, SESSION_COOKIE } from "./access-proxy";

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
