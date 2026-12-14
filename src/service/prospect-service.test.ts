import { describe, expect, it, vi } from "vitest";
import { createInMemoryProspectRepository } from "@/data/prospect-repository";
import {
  BIRTH_DATE_IN_FUTURE,
  BIRTH_DATE_INVALID,
  createProspectService,
  EMAIL_INVALID,
  EMAILS_TOO_MANY,
  FIRST_NAME_INVALID,
  FIRST_NAME_TOO_LONG,
  LAST_NAME_REQUIRED,
  LAST_NAME_TOO_LONG,
  PHONES_TOO_MANY,
  PHONE_INVALID,
  PROSPECT_NOT_FOUND,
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

describe("fiche d'un prospect", () => {
  const TODAY = "2026-12-14";

  async function sheetSetup() {
    const repository = createInMemoryProspectRepository();
    const update = vi.spyOn(repository, "update");
    const service = createProspectService(repository, { today: () => TODAY });
    const added = await service.add({ lastName: "Martin", firstName: "Claire" });
    if (!added.ok) throw new Error("add failed");
    return { service, repository, update, id: added.prospect.id };
  }

  const sheet = (changes: Record<string, unknown> = {}) => ({
    lastName: "Martin",
    firstName: "Claire",
    birthDate: "",
    emails: [],
    phones: [],
    ...changes,
  });

  it("ouvre une fiche vide au départ", async () => {
    const { service, id } = await sheetSetup();

    expect(await service.get(id)).toEqual({
      id,
      lastName: "Martin",
      firstName: "Claire",
      stage: "nouveau",
      birthDate: null,
      emails: [],
      phones: [],
    });
  });

  // Lot 3 · critère 1 : j'ajoute deux adresses mail, la fiche affiche les deux.
  it("enregistre deux adresses mail", async () => {
    const { service, id } = await sheetSetup();

    const result = await service.update(id, sheet({ emails: ["claire@exemple.fr", " c.martin@travail.fr "] }));

    expect(result.ok).toBe(true);
    expect((await service.get(id))?.emails).toEqual(["claire@exemple.fr", "c.martin@travail.fr"]);
  });

  it("enregistre la date de naissance et les téléphones, et ignore les lignes vides", async () => {
    const { service, id } = await sheetSetup();

    await service.update(id, sheet({ birthDate: "1985-04-12", phones: ["06 12 34 56 78", "", "+33 1 23 45 67 89"], emails: [""] }));

    expect(await service.get(id)).toMatchObject({
      birthDate: "1985-04-12",
      phones: ["06 12 34 56 78", "+33 1 23 45 67 89"],
      emails: [],
    });
  });

  // Lot 3 · critère 2 : un mail mal formé est refusé avec un message.
  it("refuse un mail mal formé, avec un message sur la bonne ligne", async () => {
    const { service, update, id } = await sheetSetup();

    const result = await service.update(id, sheet({ emails: ["claire@exemple.fr", "claire.exemple.fr"] }));

    expect(result).toEqual({ ok: false, errors: { "emails.1": EMAIL_INVALID } });
    expect(update).not.toHaveBeenCalled();
  });

  // Lot 3 · critère 2 : une date de naissance dans le futur est refusée avec un message.
  it("refuse une date de naissance dans le futur", async () => {
    const { service, update, id } = await sheetSetup();

    expect(await service.update(id, sheet({ birthDate: "2026-12-15" }))).toEqual({
      ok: false,
      errors: { birthDate: BIRTH_DATE_IN_FUTURE },
    });
    expect((await service.update(id, sheet({ birthDate: TODAY }))).ok).toBe(true);
    expect(update).toHaveBeenCalledOnce();
  });

  it.each(["2026-02-30", "12/04/1985", "demain", 19850412])("refuse une date de naissance invalide (%j)", async (birthDate) => {
    const { service, update, id } = await sheetSetup();

    expect(await service.update(id, sheet({ birthDate }))).toEqual({
      ok: false,
      errors: { birthDate: BIRTH_DATE_INVALID },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it.each(["12", "06-12-34-56-78-90-12-34", "appelle-moi", "06 12 + 34 56"])("refuse un téléphone invalide (%j)", async (phone) => {
    const { service, update, id } = await sheetSetup();

    expect(await service.update(id, sheet({ phones: [phone] }))).toEqual({
      ok: false,
      errors: { "phones.0": PHONE_INVALID },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    ["un nom vide", { lastName: " " }, "lastName"],
    ["des mails qui ne sont pas une liste", { emails: "claire@exemple.fr" }, "emails"],
    ["un mail qui n'est pas du texte", { emails: [42] }, "emails.0"],
    ["des téléphones qui ne sont pas une liste", { phones: { 0: "0612345678" } }, "phones"],
  ])("refuse %s", async (_label, changes, field) => {
    const { service, update, id } = await sheetSetup();

    const result = await service.update(id, sheet(changes));

    expect(result.ok).toBe(false);
    expect(result.ok ? {} : result.errors).toHaveProperty([field]);
    expect(update).not.toHaveBeenCalled();
  });

  it.each([undefined, 42, "", ["id"]])("refuse un identifiant invalide (%j) sans appeler le dépôt", async (id) => {
    const { service, update } = await sheetSetup();

    expect(await service.get(id)).toBeNull();
    expect(await service.update(id, sheet())).toEqual({ ok: false, errors: { form: PROSPECT_NOT_FOUND } });
    expect(await service.remove(id)).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it("ne trouve pas de prospect pour un identifiant inconnu", async () => {
    const { service } = await sheetSetup();

    expect(await service.get("inconnu")).toBeNull();
    expect(await service.update("inconnu", sheet())).toEqual({ ok: false, errors: { form: PROSPECT_NOT_FOUND } });
    expect(await service.remove("inconnu")).toBe(false);
  });

  // Lot 3 · critère 4 : j'efface le prospect, ses données disparaissent.
  it("efface un prospect et sa fiche", async () => {
    const { service, id } = await sheetSetup();
    await service.update(id, sheet({ emails: ["claire@exemple.fr"] }));

    expect(await service.remove(id)).toBe(true);

    expect(await service.get(id)).toBeNull();
    expect(await service.list()).toEqual([]);
  });
});

// Issue #11 : les Server Actions sont des points d'entrée HTTP ; aucun texte n'y est illimité.
describe("longueur des champs d'un prospect", () => {
  const long = "x".repeat(101);

  it("accepte un nom et un prénom de 100 caractères", async () => {
    const { service } = setup();

    expect(await service.add({ lastName: "x".repeat(100), firstName: "y".repeat(100) })).toMatchObject({ ok: true });
  });

  it("refuse à l'ajout un nom ou un prénom de plus de 100 caractères, sans appeler le dépôt", async () => {
    const { service, add } = setup();

    expect(await service.add({ lastName: long, firstName: long })).toEqual({
      ok: false,
      errors: { lastName: LAST_NAME_TOO_LONG, firstName: FIRST_NAME_TOO_LONG },
    });
    expect(add).not.toHaveBeenCalled();
  });

  it("refuse sur la fiche un nom trop long, un mail ou un téléphone démesuré, et trop de lignes", async () => {
    const { service, repository } = setup();
    const { id } = await repository.add({ lastName: "Martin", firstName: null });
    const update = vi.spyOn(repository, "update");

    const result = await service.update(id, {
      lastName: long,
      emails: [`${"a".repeat(250)}@exemple.fr`],
      phones: [`06 ${" ".repeat(40)}12 34 56 78`],
    });

    expect(result).toEqual({
      ok: false,
      errors: { lastName: LAST_NAME_TOO_LONG, "emails.0": EMAIL_INVALID, "phones.0": PHONE_INVALID },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("refuse plus de 10 mails ou 10 téléphones", async () => {
    const { service, repository } = setup();
    const { id } = await repository.add({ lastName: "Martin", firstName: null });

    const result = await service.update(id, {
      lastName: "Martin",
      emails: Array.from({ length: 11 }, (_, i) => `m${i}@exemple.fr`),
      phones: Array.from({ length: 11 }, (_, i) => `06 12 34 56 ${10 + i}`),
    });

    expect(result).toEqual({ ok: false, errors: { emails: EMAILS_TOO_MANY, phones: PHONES_TOO_MANY } });
  });

  it("annonce les limites", () => {
    expect(LAST_NAME_TOO_LONG).toBe("Le nom ne doit pas dépasser 100 caractères.");
    expect(EMAILS_TOO_MANY).toBe("10 adresses mail au plus.");
  });
});

