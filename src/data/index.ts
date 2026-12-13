import "server-only";

import { createInMemoryExampleRepository } from "./example-repository";

// Composition root of the data layer: the only place that picks an implementation.
export const exampleRepository = createInMemoryExampleRepository();

export type { Example, ExampleRepository } from "./example-repository";
