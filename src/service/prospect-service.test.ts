import { describe, expect, it, vi } from "vitest";
import { createInMemoryProspectRepository } from "@/data/prospect-repository";
import {
  createProspectService,
  FIRST_NAME_INVALID,
  LAST_NAME_REQUIRED,
  type ProspectInput,
} from "./prospect-service";

// Input forged by a client: the types say nothing at run time (D-22).
const forged = (value: unknown) => value as ProspectInput;

function setup() {
  const repository = createInMemoryProspectRepository();
  const add = vi.spyOn(repository, "add");
  return { service: createProspectService(repository), repository, add };
}

describe("ajout d'un prospect", () => {
  it("enregistre le nom et le prénom sans les espaces autour", async () => {
    const { service, repository } = setup();

    const result = await service.add({ lastName: "  Martin ", firstName: " Claire  " });

    expect(result).toMatchObject({ ok: true, prospect: { lastName: "Martin", firstName: "Claire" } });
    expect(await repository.list()).toMatchObject([{ lastName: "Martin", firstName: "Claire" }]);
  });

  it("accepte un prospect sans prénom", async () => {
    const { service } = setup();

    const result = await service.add({ lastName: "Martin", firstName: "   " });

    expect(result).toMatchObject({ ok: true, prospect: { lastName: "Martin", firstName: null } });
  });

  // Lot 1 · critère 3 : sans nom, un message indique que le nom est obligatoire et rien n'est enregistré.
  it("refuse un prospect sans nom et n'enregistre rien", async () => {
    const { service, add } = setup();

    const result = await service.add({ lastName: "", firstName: "Claire" });

    expect(result).toEqual({ ok: false, errors: { lastName: LAST_NAME_REQUIRED } });
    expect(add).not.toHaveBeenCalled();
  });

  // Lot 1 · critère 3 : sans nom, un message indique que le nom est obligatoire et rien n'est enregistré.
  it("refuse un nom fait seulement d'espaces", async () => {
    const { service, add } = setup();

    const result = await service.add({ lastName: "   " });

    expect(result).toEqual({ ok: false, errors: { lastName: LAST_NAME_REQUIRED } });
    expect(add).not.toHaveBeenCalled();
  });

  it("refuse un nom qui n'est pas du texte", async () => {
    const { service, add } = setup();

    const result = await service.add(forged({ lastName: 42, firstName: "Claire" }));

    expect(result).toEqual({ ok: false, errors: { lastName: LAST_NAME_REQUIRED } });
    expect(add).not.toHaveBeenCalled();
  });

  it("refuse un prénom qui n'est pas du texte", async () => {
    const { service, add } = setup();

    const result = await service.add(forged({ lastName: "Martin", firstName: ["Claire"] }));

    expect(result).toEqual({ ok: false, errors: { firstName: FIRST_NAME_INVALID } });
    expect(add).not.toHaveBeenCalled();
  });

  it("refuse une entrée qui n'est pas un objet", async () => {
    const { service, add } = setup();

    const result = await service.add(forged(null));

    expect(result).toEqual({ ok: false, errors: { lastName: LAST_NAME_REQUIRED } });
    expect(add).not.toHaveBeenCalled();
  });

  it("ignore les champs inattendus", async () => {
    const { service, add } = setup();

    await service.add(forged({ lastName: "Martin", firstName: null, id: "imposé", admin: true }));

    expect(add).toHaveBeenCalledWith({ lastName: "Martin", firstName: null });
  });

  it("annonce que le nom est obligatoire", () => {
    expect(LAST_NAME_REQUIRED).toBe("Le nom est obligatoire.");
  });
});

describe("liste des prospects", () => {
  it("renvoie les prospects du dépôt", async () => {
    const { service } = setup();
    await service.add({ lastName: "Martin", firstName: "Claire" });

    expect(await service.list()).toMatchObject([{ lastName: "Martin", firstName: "Claire" }]);
  });
});
