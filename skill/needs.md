# What every part needs

For each new part, propose one tool per need, or say why the need doesn't apply. One tool can meet several.

| Need | A good choice |
|---|---|
| **Formatting** | Has a mode that only checks and fails, and needs little or no configuration |
| **Linting** | Finds likely bugs, not only style. Its recommended rules are on, and a warning fails the check |
| **Type or static checks** | Covers the tests too, in the strictest mode that's practical for new code |
| **Tests** | One command runs them once and exits. Works for what the part stores or connects to, without real accounts or shared data |
| **Build** | Makes what will be run or published, and fails on an error. Doesn't apply if the part runs from its source |
| **Pinned dependency versions** | A lock file in git, and an install command that fails when it's out of date. The version of the language is fixed too |
| **A way to run it locally** | One command, with its other needs, such as a database, described or started by it |
| **A CI job** | Named after the part. Installs what the part needs, then runs exactly its `check-all.sh` |
| **Its own documents** | Its rule files, adapted from `<skill>/part-files/`: `AGENTS.md`, `guidelines/CONVENTIONS.md` and, if people see an interface that it draws, `guidelines/COMPONENTS.md`. Also a `CLAUDE.md` that imports `AGENTS.md`; `ARCHITECTURE.md`; and `decisions/`, whose first record is on the choice of stack |

The tools are called through the part's two commands, which work from any folder:

- `check-fast.sh`: formatting, linting and type checks. It runs at every commit, so it must be quick.
- `check-all.sh`: `check-fast.sh`, then the tests and the build.

## Checks of the rule files

For every part, on any stack, go through the rules in `<skill>/part-files/`. Where the part's own linter can check one without another dependency, the part gets that check. Look in the linter's current documentation, for example for a rule about which folder or module may import which. The TypeScript preset below brings its checks.

## Choosing

- **Check the tool's current documentation and latest release,** not your memory. Check that the chosen versions support each other.
- **Prefer the stable, mature tool:** long in use, actively maintained, and working with the other tools. A newer tool or major version must meet the same test.
- **Choose for what the part may grow into,** not only for the MVP, but add nothing that only a later feature needs.
- **Prefer what the stack already includes,** and fewer tools over more.
- **In CI, use only GitHub's own actions** (`actions/*`), at a major version. Install any other tool at a fixed version and verify its checksum, as `<skill>/project-files/scripts/install-gitleaks-for-ci.sh` does. Such a script goes in the project's `scripts/`.
- **List every need that no tool meets well,** with the reason. Never leave one out silently.

## TypeScript

The preset in `<skill>/typescript/` already meets these needs for a React web part built with Vite, a server and a library. Take the tools from its files, with these reasons:

- **ESLint with `typescript-eslint`, Prettier and Vitest:** mature, widely used, and they work together.
- **Build:** Vite for the web part. A server or library runs from source with `tsx`, so it needs no build yet.
- **Type checks of a library:** they reject the features of Node and of the browser, so the library works in both. If every part that uses it runs in Node, or every one in a browser, its `tsconfig.src.json` says what to set.
- **Checks of the rule files, in every TypeScript part:** what the logic folder imports and uses, and re-exports. In the React part also: which component folder may import which, one feature importing another, fixed values in inline styles, raw colors in CSS, and the raw layer of the design tokens. No other rule has a check.
- **Unmet need for a web part:** accessibility linting. `eslint-plugin-jsx-a11y` doesn't declare support for the preset's version of ESLint.

For another kind of TypeScript part or another framework, only the preset's shared files are copied. Choose the rest from the framework's current documentation. The checks of the rule files in `<skill>/typescript/react-vite/` are the model for its own.
