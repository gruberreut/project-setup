# Conventions

<!-- Adapt the wording and examples to the part's technology, then delete the comments. Write a folder or file that doesn't exist yet without backticks, or in a code block, or check-doc-paths fails. Leave a rule out only for a reason that the setup's plan gives: the technology has nothing that it applies to, the plan decided otherwise, or it's about server data that the MVP doesn't use. That the project is still small is never a reason. Add the few conventions of the stack that its tools don't check. -->

## Layers

Each piece of logic is in the layer that owns it:

- **Edges** turn what comes in and goes out, such as requests, stored rows and files, into the app's own types. They decide nothing else.
- **Logic** holds the rules that are true however the data is stored or shown, such as validation and calculations. It has no input or output, so it can be tested alone.
- **Display** holds what's only about showing data, such as formatting, sorting for one view or picking a color. <!-- Only for a part with a display -->

When a rule could be in two layers, ask whether it would still be true with another display and another database. If so, it's logic.

## Types

- A type that several layers use is declared once, in one place, and every layer imports it from there.
- A type that belongs to one file, such as a component's props, stays in that file.
- Import from the file that declares something. Nothing is re-exported. <!-- Except a library's public entry file. If the linter checks this, say so. -->

## Files

- A folder is created with its first file.
- <How files are named.>

## Tests

- A test is next to the file it tests, named `<name>.test.<extension>`.
- It checks what the code does for its caller, not how it works inside.
