import { describe, expect, it } from "vitest";

import type { ExampleRepository } from "@/data";

import { createExampleService } from "./example-service";

describe("createExampleService", () => {
  it("returns the items provided by the repository", async () => {
    const repository: ExampleRepository = {
      list: async () => [{ id: "1", label: "Example" }],
    };

    const service = createExampleService(repository);

    expect(await service.list()).toEqual([{ id: "1", label: "Example" }]);
  });
});
