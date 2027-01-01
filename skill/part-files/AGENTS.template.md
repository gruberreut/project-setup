# <Part> — AGENTS.md

<!-- Adapt the wording and examples to the part's technology, then delete the comments. Write a folder or file that doesn't exist yet without backticks, or in a code block, or check-doc-paths fails. Leave a rule out only for a reason that the setup's plan gives: the technology has nothing that it applies to, the plan decided otherwise, or it's about server data that the MVP doesn't use. That the project is still small is never a reason. -->

<What this part does, and what it leaves to other parts.> The project's rules are in the root `AGENTS.md`.

## Commands

<!-- Install, run, `check-fast.sh`, `check-all.sh`. -->

## Read first

- Before writing code: `guidelines/CONVENTIONS.md`.
- Before creating or changing a component: `guidelines/COMPONENTS.md`. <!-- Only for a part with a display -->
- Before changing a design: `ARCHITECTURE.md`, and the records in `decisions/`.

## Rules

- **`check-fast.sh` passes before work is done,** with no warnings. Fix what it reports instead of turning the rule off. If the rule doesn't fit, ask the user.
- **Business logic goes in the logic folder,** from its first file. It imports nothing that displays, stores or sends data. Other code calls it, and doesn't hold such rules itself. A new package that displays, stores or sends data goes in `packagesNotInLogic` in `eslint.config.js`, in the same change. <!-- That sentence is for a part whose linter has that list: name another linter's own, or leave it out. If the linter checks this rule, say so. If the whole part is logic, such as a library of calculations, the rule holds for all its files -->

<!-- The rest is only for a part with a display -->
- **Build one component at a time.** Ask the user to look at it in the running app, and start the next one only after they approve it. How: `guidelines/COMPONENTS.md` § Approving a component.
- **Approving a component isn't approving a commit.** The root guide's approval rules still apply to both the start of the work and the commit. One commit can hold several approved components.
