import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { createBaseConfig } from "../../eslint.config.base.js";
import {
  createRuleFileChecks,
  NO_RE_EXPORTS,
  noImportsBetween,
  noImportsFrom,
} from "../../eslint.rule-files.js";

const STYLE = 'JSXAttribute[name.name="style"] > JSXExpressionContainer';
// Only the object's own values: a calculated one can have a fixed value inside it.
const STYLE_VALUE = `:matches(${STYLE}, ${STYLE} > TSAsExpression) > ObjectExpression > Property`;
const FIXED_VALUE =
  ':matches(Literal, UnaryExpression[argument.type="Literal"], TemplateLiteral[expressions.length=0]).value';

export default defineConfig([
  createBaseConfig(import.meta.dirname),
  createRuleFileChecks(import.meta.dirname, {
    // Packages that display, store or send data.
    packagesNotInLogic: ["react", "react-dom"],
  }),
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    rules: {
      "no-restricted-syntax": [
        "error",
        NO_RE_EXPORTS,
        {
          selector: `${STYLE_VALUE} > ${FIXED_VALUE}`,
          message:
            "Put a fixed value in the component's CSS. An inline style is only for a value that's calculated while the app runs.",
        },
      ],
    },
  },
  {
    files: ["src/components/**/*.{ts,tsx}"],
    ...noImportsFrom(
      import.meta.dirname,
      ["src/entities", "src/features"],
      "A generic component knows nothing about the app's data. Move this one to entities or to its feature, or pass in what it shows.",
    ),
  },
  {
    files: ["src/entities/**/*.{ts,tsx}"],
    ...noImportsFrom(
      import.meta.dirname,
      ["src/features"],
      "Several features use what's in entities, so it can't depend on one. Move what they share to entities.",
    ),
  },
  {
    files: ["src/features/**/*.{ts,tsx}"],
    ...noImportsBetween(
      import.meta.dirname,
      "src/features",
      "Only one feature uses what's in its folder. Move what several share to entities, or to components if it knows nothing about the app's data.",
    ),
  },
]);
