// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ExampleList } from "./example-list";

afterEach(cleanup);

describe("ExampleList", () => {
  it("shows an empty state when there is no item", () => {
    render(<ExampleList items={[]} />);

    expect(screen.getByText("Aucun élément")).toBeDefined();
  });
});
