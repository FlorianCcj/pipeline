import { describe, expect, it, vi } from "vitest";
import { createInMemoryContactRepository } from "@/data/contact-repository";
import { createInMemoryProspectRepository } from "@/data/prospect-repository";
import { createContactService } from "./contact-service";
import { allowedStages, createLifecycleService, STAGE_CHANGE_REFUSED, STAGE_INVALID } from "./lifecycle-service";
import { PROSPECT_NOT_FOUND } from "./prospect-service";

function setup() {
  const prospects = createInMemoryProspectRepository([
    { id: "claire", lastName: "Martin", firstName: "Claire", stage: "nouveau" },
    { id: "paul", lastName: "Bernard", firstName: "Paul", stage: "contacte" },
    { id: "zoe", lastName: "Arnaud", firstName: "Zoé", stage: "en-discussion" },
    { id: "julie", lastName: "Petit", firstName: "Julie", stage: "perdu" },
  ]);
  const contacts = createInMemoryContactRepository();
  const lifecycle = createLifecycleService({ prospects, contacts });
  const contactService = createContactService({ contacts, prospects, today: () => "2026-12-14" });
  const setStage = vi.spyOn(prospects, "setStage");
  return { lifecycle, contactService, contacts, setStage };
}

const exchange = { date: "2026-12-14", note: "", nextContactDate: "2026-12-21" };

describe("étapes du cycle de vie", () => {
  it("propose les étapes suivantes possibles (D-02)", () => {
    expect(allowedStages("nouveau")).toEqual(["contacte", "perdu"]);
    expect(allowedStages("contacte")).toEqual(["en-discussion", "perdu"]);
    expect(allowedStages("en-discussion")).toEqual(["gagne", "perdu"]);
    expect(allowedStages("gagne")).toEqual([]);
    expect(allowedStages("perdu")).toEqual([]);
  });

  // Lot 5 · critère 1 : un prospect « Nouveau » passe à « Contacté ».
  it("fait passer un prospect à l'étape suivante", async () => {
    const { lifecycle } = setup();

    const result = await lifecycle.changeStage("claire", "contacte");

    expect(result).toMatchObject({ ok: true, prospect: { id: "claire", stage: "contacte" } });
    expect(await lifecycle.list("contacte")).toMatchObject([{ id: "paul" }, { id: "claire" }]);
  });

  it.each([
    ["claire", "en-discussion"],
    ["claire", "gagne"],
    ["paul", "nouveau"],
    ["julie", "contacte"],
    ["zoe", "en-discussion"],
  ])("refuse de faire passer %s à %s", async (id, stage) => {
    const { lifecycle, setStage } = setup();

    expect(await lifecycle.changeStage(id, stage)).toEqual({ ok: false, errors: { stage: STAGE_CHANGE_REFUSED } });
    expect(setStage).not.toHaveBeenCalled();
  });

  it.each(["gagnée", "", 3, null, ["perdu"]])("refuse l'étape inconnue %j", async (stage) => {
    const { lifecycle, setStage } = setup();

    expect(await lifecycle.changeStage("claire", stage)).toEqual({ ok: false, errors: { stage: STAGE_INVALID } });
    expect(setStage).not.toHaveBeenCalled();
  });

  it.each([undefined, 42, "inconnu"])("refuse le prospect introuvable %j", async (id) => {
    const { lifecycle, setStage } = setup();

    expect(await lifecycle.changeStage(id, "contacte")).toEqual({ ok: false, errors: { form: PROSPECT_NOT_FOUND } });
    expect(setStage).not.toHaveBeenCalled();
  });

  // Lot 5 · critère 3 : un prospect passé à « Perdu » perd son événement et sort de « À contacter ».
  it.each([
    ["zoe", "perdu"],
    ["zoe", "gagne"],
  ])("supprime le prochain contact quand %s passe à %s", async (id, stage) => {
    const { lifecycle, contactService, contacts } = setup();
    await contactService.closeExchange(id, exchange);

    await lifecycle.changeStage(id, stage);

    expect(await contacts.getPlannedContact(id)).toBeNull();
    expect(await contactService.toContact()).toEqual([]);
  });

  it("garde le prochain contact quand le prospect reste actif", async () => {
    const { lifecycle, contactService, contacts } = setup();
    await contactService.closeExchange("claire", exchange);

    await lifecycle.changeStage("claire", "contacte");

    expect(await contacts.getPlannedContact("claire")).toMatchObject({ date: "2026-12-21" });
  });
});

describe("filtre par étape", () => {
  // Lot 5 · critère 2 : filtrer sur une étape n'affiche que ses prospects.
  it.each([
    ["nouveau", ["claire"]],
    ["en-discussion", ["zoe"]],
    ["gagne", []],
  ])("n'affiche que l'étape %s", async (stage, ids) => {
    const { lifecycle } = setup();

    expect((await lifecycle.list(stage)).map((p) => p.id)).toEqual(ids);
  });

  it.each([undefined, "", "toutes", 3])("affiche tous les prospects sans filtre valide (%j)", async (stage) => {
    const { lifecycle } = setup();

    expect(await lifecycle.list(stage)).toHaveLength(4);
  });
});
