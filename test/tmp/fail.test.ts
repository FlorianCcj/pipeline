import { expect, it } from "vitest";

// Temporary: makes the CI fail to check that the cleanup step still runs (D-33).
it("échoue exprès", () => {
  expect(1).toBe(2);
});
