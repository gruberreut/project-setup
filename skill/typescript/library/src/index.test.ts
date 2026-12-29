import { expect, test } from "vitest";
import { isBlank } from "./index.ts";

test("a text with only spaces is blank", () => {
  expect(isBlank("  ")).toBe(true);
  expect(isBlank(" a ")).toBe(false);
});
