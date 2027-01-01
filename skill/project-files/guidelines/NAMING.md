# Naming

The rules for names, with examples. `AGENTS.md` § Names in code has the short version.

- **A function or constant is named for what it does or is for:** `recordOrderMerge(cache, fromId, toId)`, not `mergesFor(cache)`, which reads as "merge the cache"; `STABLE_EMPTY_ORDERS_WHILE_LOADING`, not `NO_ORDERS`.
- **A result or status names what happened, from the caller's side:** `{ status: "not_created", reason: "list_not_loaded" }`, not `"not_ready"`, which doesn't say whether the call succeeded, failed or is still pending.
- **A boolean names the condition it checks:** `isLoaded` (the list is in the cache), not a nearby state that only sometimes matches it.
- **A word that fits anything needs a qualifier:** `data`, `info`, `handle`, `process`, `ready` and `state` don't say which one.
- **An entity has one name in every part and layer:** storage, server, client and types. An `order` in one part isn't a `purchase` in another. Text users see can differ from the code name. Renaming an entity is one coordinated pass, not a gradual drift.
- **A clear name beats a comment explaining an unclear one:** when a name, a type or an extracted function can say what a comment says, change the code and drop the comment. Comments are for what code can't say, such as why a choice was made.
