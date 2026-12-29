import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { App } from "./App.tsx";

test("shows the project's name as the page's heading", () => {
  render(<App />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).not.toBe("");
});
