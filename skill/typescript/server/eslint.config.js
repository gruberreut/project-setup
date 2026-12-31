import { defineConfig } from "eslint/config";
import { createBaseConfig } from "../../eslint.config.base.js";
import { createRuleFileChecks } from "../../eslint.rule-files.js";

export default defineConfig([
  createBaseConfig(import.meta.dirname),
  createRuleFileChecks(import.meta.dirname, {
    // Packages that store or send data, such as a database client.
    packagesNotInLogic: [],
  }),
]);
