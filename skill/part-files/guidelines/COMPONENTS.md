# Components

Read this before creating or changing a component. Which layer owns which logic is in `CONVENTIONS.md` § Layers.

<!-- Adapt the wording and examples to the framework, then delete the comments. Write a folder or file that doesn't exist yet without backticks, or in a code block, or check-doc-paths fails. Leave a rule out only for a reason that the setup's plan gives: the technology has nothing that it applies to, the plan decided otherwise, or it's about server data that the MVP doesn't use. That the project is still small is never a reason. -->

## Two kinds of component

| | Presentational | Page or container |
|---|---|---|
| **Name** | Says what it shows, with no suffix | Ends in `Page` or `Container` |
| **Gets** | Only props | Props, and data from outside the display |
| **Gives** | Callbacks | Calls to the logic, or callbacks |
| **State** | Only what's about the display, such as open or closed | What the page needs, such as form fields |

- A component is one kind, never both. Make it presentational unless it needs state or data that its parent has no use for.
- A page owns one screen. A container is a smaller piece that has to own state. Use few of them.

## Props and state

- Props go in, and callbacks named `on<Event>` come out. A component never changes its props.
- Pass the data that a component shows, not an ID to look it up with.
- A visual variant is one prop with named values and a default, not a boolean for each look.
- With more than about five props, check whether the component does more than one job. If it does, split it. If it doesn't, many props are fine.
- State holds only what can't be calculated from props or other state. It's never a copy of a prop.

## When to extract a component

Tell the user when a block is ready to be a component of its own. One of these is enough:

- It has its own clear set of props.
- The same pattern is in more than one component.
- It hides the structure of the component around it.

## Folders

```
src/
  components/        generic, and knows nothing about the app's data
  entities/          shows one of the app's own things, and is used by several features
  features/<name>/   used by one feature only
  logic/             the app's rules and calculations
  styles/            design tokens
```

- Features may use entities, components and logic. Entities may use components and logic. Components use neither features nor entities. Logic uses none of the others.
- Each component has a folder named after it, with its styles and tests.
- A feature's component that a second feature needs moves to entities, or to components if it knows nothing about the app's data. Propose the move before writing the second use.
- What's only about the display stays with the component that uses it. If several use it, it goes in a file next to them.

## Styles and design tokens

- The main screen size is the narrow one. Base styles are for it, and other sizes add to them. A design that decides on another main size gets a decision record, and its PR changes this line.
- No fixed values in inline styles. A value that's calculated while the app runs is fine.
- Colors, spacing, sizes and other values are tokens, named by what they mean, not by how they look. Components never use a raw value.
- Tokens have three layers: raw values, roles that say what a value is for, and each component's own. A component's styles use its own tokens, those point to roles, and only roles point to raw values.
- Light and dark mode differ only in the roles.
- A component never uses another component's tokens. When two need the same new value, make it a role.
- When building from a design mock, use the tokens the app already has. If the mock differs from them, tell the user instead of adding a value.

## Accessibility

- Everything people can use has an accessible name: a visible label that's linked to it, or a hidden one.
- Keyboard focus is always visible.
- Color is never the only sign of a difference. Add text, an icon or a shape.
- Anything people tap is at least 44 by 44 pixels, or is inside something that is.
- Fix an accessibility problem in the same change, not later.

## Tests

- Find an element as a user would: by its role and name first, then by its label or text. Avoid test IDs and class names.
- Interact as a user would: click, type, press a key.

## Approving a component

Before asking for approval:

1. Use the app that's running. If none is, start it in the background. A component that no page uses yet goes on a temporary page, which is deleted before the commit.
2. Look at the component in every state, with empty, long and error content too, at the narrow width, and in light and dark if the app has both. Check that new parts match the existing ones. If you can't open a browser, say so.
3. Tell the user where to see it and what to look at. Wait for a clear yes.

A change to an approved component needs a new look at it. Stop an app that you started once the branch is finished.

## Code splitting

- Load routes and heavy features when they're needed, with a loading state.
- Split a dialog only if it brings a heavy dependency, and never a small component or an icon: the extra request costs more than it saves.

<!-- Only if the MVP uses server data. Otherwise it goes in the task that introduces it. -->
## Server data

- Server data has one home outside the components, which loads, caches and changes it. Only pages and containers use that home, and only it calls the server.
- Never copy server data, or the state of a request, into a component's own state.
- For each kind of data, decide when it's out of date, and what people see while it's refreshed.
- After a change, take the server's answer as the truth, and refresh only what the change affects.
- An error that people can fix is shown where they acted. Any other error is handled in one shared place, which offers to load the data again.
- Show a loading state only when there's nothing to show yet.
