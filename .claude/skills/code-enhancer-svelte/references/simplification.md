# Simplification

The non-duplication half of code quality. Dedupe removes repeated code; this removes code that should not exist at all, and untangles what is left.

Do this **after** extraction, not before. Extraction changes what remains, and simplifying code that is about to be deleted is wasted work.

The through-line: **the best change is a deletion.** Deleted code has no bugs, needs no tests, and costs nothing to read. Every entry below is some version of that.

## Contents
- [Dead code](#dead-code)
- [Over-engineering](#over-engineering)
- [Complexity](#complexity)
- [Svelte-specific simplifications](#svelte-specific-simplifications)
- [Naming](#naming)
- [Inconsistency](#inconsistency)
- [Types](#types)
- [What not to touch](#what-not-to-touch)

---

## Dead code

Delete it. Do not comment it out, do not leave a note. Version control is the archive.

- **Unused exports.** A generated codebase is full of exports nobody imports. Grep each one. Careful with library entry points, SvelteKit's magic filenames (`+page`, `+layout`, `+server`, `load`, `actions`), and anything referenced dynamically or from a template string.
- **Unused imports.** The linter usually catches these; check that the rule is on.
- **Unused props.** A prop no call site passes and no default relies on. Remove it and the branches that read it.
- **Unreachable branches.** `if (false)`, conditions on constants, `{#if}` on a value that is always set, catch blocks for errors that cannot happen.
- **Orphan files.** Components nothing imports. Verify by grep, then delete.
- **Commented-out code.** Always.
- **`console.log` left behind.** Distinguish from deliberate logging.
- **Unused CSS.** Svelte warns about unused selectors in component `<style>` blocks; global stylesheets need a manual pass.
- **Stale feature flags.** A flag that has been permanently on for months is a branch, not a flag. Raise it rather than deleting unilaterally.
- **Empty handlers and no-op functions.** `onclick={() => {}}` is either dead or a missing feature. Find out which.

---

## Over-engineering

Generated code hedges: it builds for requirements nobody stated. Each of these is a deletion that makes the codebase smaller and clearer.

- **The one-caller abstraction.** Inline it back.
- **The pass-through wrapper.** A component or function that only forwards to another. Delete, import the real thing.
- **Configuration for one value.** An options object with a single field. Take the field.
- **Premature generics.** Type parameters on something with one concrete usage.
- **Speculative props.** Props nothing passes, defaults nothing overrides, variants nothing selects.
- **Layered indirection.** Component → wrapper → base → primitive, where each layer adds nothing. Collapse.
- **Defensive code for impossible states.** A null check on a required prop that is always passed, a try/catch around code that cannot throw. It reads as uncertainty and hides the real error paths.
- **Manual reimplementations of platform features.** Hand-rolled deep clone (`structuredClone`), hand-rolled debounce that could be an action, hand-rolled routing on top of SvelteKit's, hand-rolled `fetch` POST where a form action belongs.
- **Abstractions with one implementation.** An interface with one implementer, a strategy pattern with one strategy, a factory that makes one thing.

The test for all of these: delete it and see what breaks. If nothing does, it was not carrying weight.

---

## Complexity

- **Deep nesting.** More than three levels of `{#if}` / `{#each}` / `if` is hard to follow. Early return, guard clause, extract, or invert.
- **Long functions.** Past roughly 50 lines, a function is usually several functions. Split at the seams the comments already mark.
- **Long components.** Past roughly 250 lines, a `.svelte` file is usually several components. Split by what changes together.
- **Nested ternaries.** One is fine. Two nested is a lookup table or an `{#if}` chain.
- **Boolean parameters.** `render(true, false)` is unreadable at the call site. Take an options object, a union, or split the function.
- **Long parameter lists.** Past three or four, group into a typed object.
- **Clever one-liners.** A chained `reduce` doing three things is not better than a `for` loop. Optimize for the reader.
- **Repeated conditions.** The same check in five places is a named predicate: `canEdit`, `isExpired`.
- **Magic values.** Unexplained numbers and strings. Name them, especially when they appear more than once.
- **Comments explaining what.** If a comment explains what the code does, rename things until it does not need one. Comments explaining *why* are valuable — keep those, and do not delete them during a refactor.

---

## Svelte-specific simplifications

**Svelte 5**

- `$derived` instead of `$effect` that only assigns to state. An effect writing one value is a derivation wearing the wrong hat, and it costs an extra render pass.
- `$effect` only for genuine side effects: DOM APIs, subscriptions, logging, timers. If it does not touch the outside world, it should not be an effect.
- `$derived.by` for multi-step derivations instead of chaining several `$derived`.
- Snippets instead of tiny single-use components.
- `$props()` destructuring with defaults instead of `if (x === undefined)` inside the body.
- `$bindable` instead of a value prop plus a change callback, where two-way binding is actually what is meant.

**Svelte 4**

- `$:` for derivations; the same rule about side effects applies.
- Watch for `$:` blocks with hidden dependencies — reactive statements that re-run more or less than intended are a common source of bugs during refactors.

**Both**

- **Key every `{#each}`** over anything that reorders or gets removed. Unkeyed each is a bug generator that presents as visual glitches.
- **`{#await}`** instead of hand-rolled loading state, where the promise is right there.
- **Class directives** (`class:active={isActive}`) instead of string concatenation.
- **`{@const}`** instead of recomputing the same expression several times inside an `{#each}`.
- **Delete pointless wrapper `<div>`s.** Svelte does not need a single root element.
- **Event handler syntax:** Svelte 5 uses `onclick`, Svelte 4 uses `on:click`. Match the file; do not migrate as a side effect.
- **`bind:` instead of an event handler that only mirrors a value into state.**

---

## Naming

Renaming is a real improvement and a real risk, because it produces large diffs with no functional change. Rename when the name is actively misleading; leave merely mediocre names alone unless the user asked for a naming pass.

- Names say what a thing is or does. `formatInvoiceDate`, not `helper2`.
- Booleans read as predicates: `isLoading`, `hasAccess`, `canEdit`.
- Functions start with verbs; values do not.
- No abbreviations beyond the project's established ones.
- Consistent vocabulary: pick `user` or `member` and use it everywhere. Two words for one concept is a real cost.
- Ditch hedge words: `data`, `info`, `item`, `handler`, `manager`, `util`, `temp`, `value2`.

---

## Inconsistency

Doing the same job three different ways is a quality problem even when no single instance is wrong: every reader has to learn all three.

Look for: mixed event patterns (callback props here, `createEventDispatcher` there), mixed data fetching (`load` here, `onMount` fetch there), mixed error handling, mixed styling approaches, mixed file naming, mixed import styles (barrel here, direct there), mixed async style (`await` here, `.then` there).

Pick whichever the project uses most, or the one the framework favors. Converting all of it is usually a separate pass with its own approval — flag it, scope it, and do not slip it into a dedupe diff.

---

## Types

- **Delete `any`.** Each one is a hole. If the real type is hard, `unknown` plus a narrow is honest; `any` is not.
- **Delete `@ts-ignore`.** Fix the error, or leave a comment saying exactly why it cannot be fixed.
- **Delete unnecessary assertions.** `as X` that only silences the compiler is a bug waiting to land.
- **Derive rather than restate.** `z.infer`, `ReturnType`, `Awaited`, SvelteKit's generated `./$types`.
- **Union types over loose strings.** `'draft' | 'active'` beats `string`, and it makes exhaustiveness checkable.
- **Delete types that only restate a value's shape** when inference already gets it right.

---

## What not to touch

Simplification has a failure mode: rewriting things that were fine, and burying the real changes in noise.

- **Working code that is merely unfashionable.** Old syntax that works is not a defect.
- **Deliberate complexity.** A comment explaining why something is odd usually means it is load-bearing. Believe it.
- **Performance code.** A memo, a manual loop, a cached computation may exist for a measured reason. Ask before removing.
- **Anything outside the requested scope.** Note it, do not do it.
- **Formatting.** The formatter owns that. Reformatting inside a refactor makes the diff unreadable and is the fastest way for a good change to get rejected.
- **Generated files.** `./$types`, build output, generated clients.
- **Vendored code.** Fix upstream or leave it.
