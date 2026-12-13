import "server-only";

export type Example = {
  id: string;
  label: string;
};

export interface ExampleRepository {
  list(): Promise<Example[]>;
}

export function createInMemoryExampleRepository(
  initial: Example[] = [],
): ExampleRepository {
  const items = [...initial];
  return {
    async list() {
      return [...items];
    },
  };
}
