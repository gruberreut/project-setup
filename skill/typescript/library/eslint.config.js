import { defineConfig } from "eslint/config";
import { createBaseConfig } from "../../eslint.config.base.js";
import { createRuleFileChecks } from "../../eslint.rule-files.js";

export default defineConfig([
  createBaseConfig(import.meta.dirname),
  createRuleFileChecks(import.meta.dirname),
  {
    // What the library offers to other parts may come from its other files.
    files: ["src/index.ts"],
    rules: { "no-restricted-syntax": "off" },
  },
]);
