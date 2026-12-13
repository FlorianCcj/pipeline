import { describe, expect, it } from "vitest";

import { createInMemoryExampleRepository } from "./example-repository";

describe("createInMemoryExampleRepository", () => {
  it("returns an empty list by default", async () => {
    const repository = createInMemoryExampleRepository();

    expect(await repository.list()).toEqual([]);
  });
});
