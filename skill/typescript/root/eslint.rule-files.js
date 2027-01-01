// Checks of the rules in a part's AGENTS.md and guidelines. They hold only for a part whose own
// eslint.config.js uses them, so adding this file changes nothing for the project's other parts.
import { isBuiltin } from "node:module";
import path from "node:path";
import { defineConfig } from "eslint/config";

/** A part's own no-restricted-syntax replaces this one for its files, so it has to repeat it. */
export const NO_RE_EXPORTS = {
  // Also an export list, since one can hold an imported name.
  selector: "ExportAllDeclaration, ExportNamedDeclaration[specifiers.length>0]",
  message:
    "Export something only where it's declared, and import it from there.",
};

const isInside = (folder, file) =>
  path.relative(folder, file).split(path.sep)[0] !== "..";

/** The name in `import "name"` or `import("name")`, unless it's put together while the code runs. */
const importedName = ({ source }) => {
  if (source?.type === "TemplateLiteral" && source.expressions.length === 0)
    return source.quasis[0].value.cooked;
  return typeof source?.value === "string" ? source.value : undefined;
};

/** Checks each import of a file. ESLint's no-restricted-imports doesn't see import(), and can't tell where a path leads. */
const checkImports = (isForbidden) => ({
  meta: { type: "problem", schema: false },
  create(context) {
    const [options] = context.options;
    const check = (node) => {
      const name = importedName(node);
      if (name === undefined) return;
      const file = name.startsWith(".")
        ? path.resolve(path.dirname(context.filename), name)
        : undefined;
      if (
        isForbidden({ node, name, file, importer: context.filename }, options)
      )
        context.report({
          node,
          message: `Don't import '${name}' here. ${options.message}`,
        });
    };
    return { ImportDeclaration: check, ImportExpression: check };
  },
});

const plugin = {
  rules: {
    "no-imports-from": checkImports(
      ({ file }, { folders }) =>
        file !== undefined && folders.some((folder) => isInside(folder, file)),
    ),
    "no-imports-between": checkImports(({ file, importer }, { folder }) => {
      if (file === undefined || !isInside(folder, file)) return false;
      const ownFolder = path.relative(folder, importer).split(path.sep)[0];
      return !isInside(path.join(folder, ownFolder), file);
    }),
    "logic-imports": checkImports(
      ({ node, name, file }, { folder, packages }) => {
        // Types can come from anywhere, since `import type` is removed before the code runs.
        // `import { type A }` isn't: it still runs the file that it names.
        if (node.importKind === "type") return false;
        if (file !== undefined) return !isInside(folder, file);
        return (
          isBuiltin(name) ||
          packages.some((it) => name === it || name.startsWith(`${it}/`))
        );
      },
    ),
  },
};

/**
 * Stops files from importing anything in the given folders.
 * @param {string} partFolder the part's absolute path
 * @param {string[]} folders the folders, such as src/features
 * @param {string} message what to do instead
 */
export const noImportsFrom = (partFolder, folders, message) => ({
  plugins: { "rule-files": plugin },
  rules: {
    "rule-files/no-imports-from": [
      "error",
      {
        folders: folders.map((folder) => path.join(partFolder, folder)),
        message,
      },
    ],
  },
});

/**
 * Stops the folders inside the given one from importing each other.
 * @param {string} partFolder the part's absolute path
 * @param {string} folder the folder that holds them, such as src/features
 * @param {string} message what to do instead
 */
export const noImportsBetween = (partFolder, folder, message) => ({
  plugins: { "rule-files": plugin },
  rules: {
    "rule-files/no-imports-between": [
      "error",
      { folder: path.join(partFolder, folder), message },
    ],
  },
});

const LOGIC_MESSAGE =
  "Business logic doesn't display, store or send data. Let the code that calls it do that, and pass in what it needs. A type needs `import type`.";

/** Ways to reach the network, the page, the browser's storage or Node, also through the global object. */
const GLOBALS_NOT_IN_LOGIC = [
  ...["fetch", "XMLHttpRequest", "WebSocket", "EventSource"],
  ...["window", "document", "navigator", "location", "history"],
  ...["localStorage", "sessionStorage", "indexedDB", "caches"],
  ...["process", "globalThis", "global", "self"],
];

/**
 * The checks that every part shares.
 * @param {string} partFolder the part's absolute path
 * @param {{ packagesNotInLogic?: string[] }} options packagesNotInLogic: the packages that display,
 *   store or send data, such as a database client. src/logic/ can't import them.
 */
export const createRuleFileChecks = (
  partFolder,
  { packagesNotInLogic = [] } = {},
) =>
  defineConfig([
    {
      files: ["src/**/*.{ts,tsx,mts,cts}"],
      rules: { "no-restricted-syntax": ["error", NO_RE_EXPORTS] },
    },
    {
      files: ["src/logic/**/*.{ts,tsx,mts,cts}"],
      ignores: ["**/*.{test,spec}.*"],
      plugins: { "rule-files": plugin },
      rules: {
        "rule-files/logic-imports": [
          "error",
          {
            folder: path.join(partFolder, "src/logic"),
            packages: packagesNotInLogic,
            message: LOGIC_MESSAGE,
          },
        ],
        "no-restricted-globals": [
          "error",
          ...GLOBALS_NOT_IN_LOGIC.map((name) => ({
            name,
            message: LOGIC_MESSAGE,
          })),
        ],
      },
    },
  ]);
