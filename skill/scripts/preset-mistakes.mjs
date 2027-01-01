// The mistakes that the checks of the TypeScript preset have to catch. try-mistakes.mjs makes
// them in a copy of a project.
import "../project-files/scripts/require-node-version.mjs";

const TEST_IMPORT = 'import { expect, test } from "vitest";\n\n';
/** Each is caught by one tool only, so a tool that stopped working can't hide behind another. */
const MISTAKES_IN_ANY_PART = [
  { what: "formatting", file: "src/mistake.ts", text: "export const a  = 1;\n", caughtBy: /\[warn\] \S*src\/mistake\.ts/ },
  { what: "a lint rule", file: "src/mistake.ts", text: "export const a = 1;\ndebugger;\n", caughtBy: /no-debugger/ },
  { what: "a type-aware lint rule", file: "src/mistake.mts", text: "export function start() {\n  Promise.resolve();\n}\n", caughtBy: /no-floating-promises/ },
  { what: "a lint warning", file: "src/mistake.ts", text: "// eslint-disable-next-line no-debugger\nexport const a = 1;\n", caughtBy: /Unused eslint-disable directive/ },
  { what: "a type", file: "src/mistake.ts", text: 'export const a: number = "1";\n', caughtBy: /src\/mistake\.ts.*TS2322/ },
  { what: "a type in a test", file: "src/mistake.test.ts", text: `${TEST_IMPORT}const a: number = "1";\ntest("a", () => expect(a).toBe("1"));\n`, caughtBy: /src\/mistake\.test\.ts.*TS2322/ },
  { what: "a failing test", file: "src/mistake.spec.ts", text: `${TEST_IMPORT}test("adds", () => expect(1 + 1).toBe(3));\n`, caughtBy: /FAIL +src\/mistake\.spec\.ts/, command: "check-all.sh" },
];
/**
 * Mistakes that the checks of the rule files find. Each is in a file of its own, and the linters
 * report by file, so one run of check-fast.sh shows them all.
 */
const RULE_FILE_MISTAKES = [
  { file: "src/logic/usesNode.ts", text: 'import { hostname } from "node:os";\n\nexport const name = () => hostname();\n', caughtBy: /Don't import 'node:os' here/ },
  { file: "src/logic/usesNodeWithoutPrefix.ts", text: 'import { hostname } from "os";\n\nexport const name = () => hostname();\n', caughtBy: /Don't import 'os' here/ },
  { file: "src/logic/leavesFolder.ts", text: 'import { a } from "../other.ts";\n\nexport const b = a;\n', caughtBy: /Don't import '\.\.\/other\.ts' here/ },
  { file: "src/logic/tax/leavesFolder.ts", text: 'import { a } from "../../other.ts";\n\nexport const b = a;\n', caughtBy: /Don't import '\.\.\/\.\.\/other\.ts' here/ },
  { file: "src/logic/tax/rates/leavesFolder.ts", text: 'import { a } from "../../../other.ts";\n\nexport const b = a;\n', caughtBy: /Don't import '\.\.\/\.\.\/\.\.\/other\.ts' here/ },
  { file: "src/logic/loadsFromOutside.ts", text: 'export const load = () => import("../other.ts");\n', caughtBy: /Don't import '\.\.\/other\.ts' here/ },
  { file: "src/logic/loadsNode.ts", text: "export const load = () => import(`node:os`);\n", caughtBy: /Don't import 'node:os' here/ },
  { file: "src/logic/sendsData.ts", text: 'export const load = () => fetch("/orders");\n', caughtBy: /no-restricted-globals/ },
  { file: "src/logic/runsFileForType.ts", text: 'import { type Currency } from "../other.ts";\n\nexport const show = (currency: Currency) => currency;\n', caughtBy: /Don't import '\.\.\/other\.ts' here/ },
  { file: "src/logic/sendsThroughGlobal.ts", text: 'export const load = () => globalThis.fetch("/orders");\n', caughtBy: /'globalThis'.*no-restricted-globals/ },
  { file: "src/logic/sendsRequest.ts", text: "export const load = () => new XMLHttpRequest();\n", caughtBy: /'XMLHttpRequest'.*no-restricted-globals/ },
  { file: "src/logic/opensDatabase.ts", text: 'export const load = () => indexedDB.open("orders");\n', caughtBy: /'indexedDB'.*no-restricted-globals/ },
  { file: "src/reExports.ts", text: 'export { a } from "./other.ts";\n', caughtBy: /no-restricted-syntax/ },
  { file: "src/reExportsAll.ts", text: 'export * from "./other.ts";\n', caughtBy: /no-restricted-syntax/ },
  { file: "src/exportsImportedName.ts", text: 'import { a } from "./other.ts";\n\nexport { a };\n', caughtBy: /no-restricted-syntax/ },
];
const RULE_FILE_MISTAKES_IN_REACT = [
  { file: "src/logic/usesReact.ts", text: 'import { createElement } from "react";\n\nexport const title = () => createElement("h1");\n', caughtBy: /Don't import 'react' here/ },
  { file: "src/components/UsesFeature.tsx", text: 'import { Cart } from "../features/cart/Cart.tsx";\n\nexport function UsesFeature() {\n  return <Cart />;\n}\n', caughtBy: /Don't import '\S*Cart\.tsx' here/ },
  { file: "src/components/UsesEntity.tsx", text: 'import { Order } from "../entities/Order.tsx";\n\nexport function UsesEntity() {\n  return <Order />;\n}\n', caughtBy: /Don't import '\S*Order\.tsx' here/ },
  {
    file: "src/components/LoadsFeature.tsx",
    text: 'import { lazy } from "react";\n\nconst Cart = lazy(async () => ({\n  default: (await import("../features/cart/Cart.tsx")).Cart,\n}));\n\nexport function LoadsFeature() {\n  return <Cart />;\n}\n',
    caughtBy: /Don't import '\S*Cart\.tsx' here/,
  },
  { file: "src/entities/UsesFeature.tsx", text: 'import { Cart } from "../features/cart/Cart.tsx";\n\nexport function UsesFeature() {\n  return <Cart />;\n}\n', caughtBy: /Don't import '\S*Cart\.tsx' here/ },
  { file: "src/features/orders/UsesCart.tsx", text: 'import { Cart } from "../cart/Cart.tsx";\n\nexport function UsesCart() {\n  return <Cart />;\n}\n', caughtBy: /Don't import '\S*Cart\.tsx' here/ },
  { file: "src/ComponentReExport.tsx", text: 'export { App } from "./App.tsx";\n', caughtBy: /no-restricted-syntax/ },
  { file: "src/InlineStyle.tsx", text: "export function InlineStyle() {\n  return <p style={{ margin: 0 }}>Hello</p>;\n}\n", caughtBy: /no-restricted-syntax/ },
  { file: "src/NegativeStyle.tsx", text: "export function NegativeStyle() {\n  return <p style={{ margin: -4 }}>Hello</p>;\n}\n", caughtBy: /no-restricted-syntax/ },
  { file: "src/TemplateStyle.tsx", text: "export function TemplateStyle() {\n  return <p style={{ margin: `4px` }}>Hello</p>;\n}\n", caughtBy: /no-restricted-syntax/ },
  {
    file: "src/CastStyle.tsx",
    text: 'import type { CSSProperties } from "react";\n\nexport function CastStyle() {\n  return <p style={{ "--gap": 4 } as CSSProperties}>Hello</p>;\n}\n',
    caughtBy: /no-restricted-syntax/,
  },
  { file: "src/hexColor.css", text: "a {\n  color: #123456;\n}\n", caughtBy: /color-no-hex/ },
  { file: "src/namedColor.css", text: "a {\n  color: red;\n}\n", caughtBy: /color-named/ },
  { file: "src/colorFunction.css", text: "a {\n  color: rgb(0 0 0);\n}\n", caughtBy: /function-disallowed-list/ },
  { file: "src/rawToken.css", text: "a {\n  color: var(--raw-white);\n}\n", caughtBy: /declaration-property-value-disallowed-list/ },
];
const MISTAKES_IN_A_REACT_PART = [
  {
    what: "a React hook",
    file: "src/Mistake.tsx",
    text: 'import { useState } from "react";\n\nexport function Mistake({ on }: { on: boolean }) {\n  if (on) useState(1);\n  return null;\n}\n',
    caughtBy: /react-hooks\/rules-of-hooks/,
  },
  { what: "a file that can't be refreshed", file: "src/Mistake.tsx", text: "export const limit = () => 1;\n\nexport function Mistake() {\n  return <p>{limit()}</p>;\n}\n", caughtBy: /react-refresh\/only-export-components/ },
  { what: "browser code that uses Node", file: "src/mistake.ts", text: "export const platform = process.platform;\n", caughtBy: /src\/mistake\.ts.*TS2591/ },
  { what: "the Vite configuration", file: "vite.config.ts", text: 'export const port: number = "1";\n', caughtBy: /vite\.config\.ts.*TS2322/ },
  { what: "CSS", file: "src/mistake.css", text: "a {\n  colr: red;\n}\n", caughtBy: /property-no-unknown/ },
  { what: "the build", file: "index.html", text: '<script type="module" src="/src/gone.tsx"></script>\n', caughtBy: /gone\.tsx/, command: "check-all.sh" },
];
/** What a library's check-fast.sh adds when the type check of its code fails. */
export const LIBRARY_ADVICE = /If TypeScript can't find a name.*tsconfig\.src\.json/;
const SETTINGS = "tsconfig.src.json";
const withoutComments = (text) => text.replace(/^\s*\/\*[^]*?\*\//gm, "").replace(/(^|[\s,{[\]])\/\/.*$/gm, "$1");
/** What a library can allow on purpose, as the comment in its tsconfig.src.json says. */
const ALLOWS_NODE = { file: SETTINGS, isIn: (text) => /"types":\s*\[[^\]]*"node"/i.test(withoutComments(text)), reason: `its ${SETTINGS} allows Node's features` };
const ALLOWS_BROWSER = { file: SETTINGS, isIn: (text) => /"lib":\s*\[[^\]]*"dom"/i.test(withoutComments(text)), reason: `its ${SETTINGS} allows the browser's features` };
const MISTAKES_IN_A_LIBRARY = [
  { what: "a global that Node and browsers share", file: "src/mistake.ts", text: 'console.log("hello");\n', caughtBy: /src\/mistake\.ts.*TS2584.*'console'/, unless: [ALLOWS_NODE, ALLOWS_BROWSER] },
  { what: "a Node global", file: "src/mistake.ts", text: "export const platform = process.platform;\n", caughtBy: /src\/mistake\.ts.*TS2591.*'process'/, unless: [ALLOWS_NODE] },
  { what: "a Node import", file: "src/mistake.ts", text: 'export { readFileSync } from "node:fs";\n', caughtBy: /src\/mistake\.ts.*TS2591.*'node:fs'/, unless: [ALLOWS_NODE] },
  { what: "a Node import without its prefix", file: "src/mistake.ts", text: 'export { readFileSync } from "fs";\n', caughtBy: /src\/mistake\.ts.*TS2591.*'fs'/, unless: [ALLOWS_NODE] },
  { what: "a browser global", file: "src/mistake.ts", text: "export const title = () => document.title;\n", caughtBy: /src\/mistake\.ts.*TS2584.*'document'/, unless: [ALLOWS_BROWSER] },
].map((mistake) => ({ ...mistake, advice: LIBRARY_ADVICE }));

/**
 * @param kind a folder of the TypeScript preset, such as "react-vite"
 * @returns { oneAtATime, together }: mistakes as { what, file, text, caughtBy }, with the file
 * inside the part's folder. Some have `command`, if check-fast.sh isn't the one that finds
 * them, `advice`, which the output must hold too, and `unless`, the settings that allow them.
 */
export function listPresetMistakes(kind) {
  const isReact = kind === "react-vite";
  return {
    oneAtATime: [...MISTAKES_IN_ANY_PART, ...(isReact ? MISTAKES_IN_A_REACT_PART : []), ...(kind === "library" ? MISTAKES_IN_A_LIBRARY : [])],
    together: [...RULE_FILE_MISTAKES, ...(isReact ? RULE_FILE_MISTAKES_IN_REACT : [])].map((mistake) => ({ what: "a rule of the rule files", ...mistake })),
  };
}
