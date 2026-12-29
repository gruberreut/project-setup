import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

/**
 * The rules that every part shares.
 * @param {string} partFolder the part's absolute path, where its tsconfig.json is
 */
export const createBaseConfig = (partFolder) =>
  defineConfig([
    globalIgnores(["dist/", "coverage/"]),
    js.configs.recommended,
    {
      files: ["**/*.{ts,tsx,mts,cts}"],
      extends: [tseslint.configs.recommendedTypeChecked],
      languageOptions: {
        parserOptions: { projectService: true, tsconfigRootDir: partFolder },
      },
    },
  ]);
