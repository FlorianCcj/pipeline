import "server-only";

import type { Example, ExampleRepository } from "@/data";

export interface ExampleService {
  list(): Promise<Example[]>;
}

export function createExampleService(
  repository: ExampleRepository,
): ExampleService {
  return {
    list: () => repository.list(),
  };
}
