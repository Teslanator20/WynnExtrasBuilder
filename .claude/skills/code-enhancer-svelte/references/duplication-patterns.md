# Duplication patterns

The six kinds of duplication that show up in Svelte codebases, what each looks like in practice, and what to do about it. Ordered by cost: component duplication is worth more than style duplication by roughly an order of magnitude.

## Contents
- [Why generated code duplicates](#why-generated-code-duplicates)
- [1. Component duplication](#1-component-duplication)
- [2. Logic duplication](#2-logic-duplication)
- [3. State duplication](#3-state-duplication)
- [4. Markup fragment duplication](#4-markup-fragment-duplication)
- [5. Style duplication](#5-style-duplication)
- [6. Type duplication](#6-type-duplication)
- [The decision table](#the-decision-table)
- [How to spot it without the scanner](#how-to-spot-it-without-the-scanner)

---

## Why generated code duplicates

Worth understanding, because it tells you where to look.

A model writing a file has that file's context and not much else. It does not know `formatCurrency` already exists in `lib/utils/money.ts`, so it writes one. It cannot see that `ProjectCard.svelte` renders the same shape it is now producing for `ArchiveCard.svelte`, so it writes a second one. Each file is locally reasonable, and the codebase as a whole has no shared vocabulary.

The predictable consequences:

- **Utilities get reimplemented per feature**, usually with small differences in edge-case handling. One of them handles null, two do not.
- **Components get copied and tweaked** rather than parameterized, so a design change requires finding all of them.
- **Types get redeclared inline** instead of imported, so they drift.
- **The same async pattern gets hand-rolled per call site**, with slightly different loading and error handling each time.
- **Duplicates cluster by feature folder**, because that is the unit the model worked in. Compare across feature folders first.

This also means the duplicates are usually *near*-identical, not identical. The differences are the interesting part.

---

## 1. Component duplication

The most valuable to fix. Two or more components rendering substantially the same markup.

**Exact copies.** `UserCard.svelte` and `MemberCard.svelte`, identical but for the file name. Rare but it happens. Delete one, redirect imports.

**Near-identical, cosmetic differences.** Same structure, different label text, icon, or accent class. This is the classic. Almost always one component with two or three props.

```svelte
<!-- ProjectCard.svelte -->
<article class="rounded-lg border border-neutral-200 p-4">
  <h3 class="text-sm font-medium">{project.name}</h3>
  <p class="mt-1 text-sm text-neutral-500">{project.description}</p>
  <span class="mt-3 inline-block text-xs text-blue-600">{project.status}</span>
</article>

<!-- ArchiveCard.svelte -->
<article class="rounded-lg border border-neutral-200 p-4">
  <h3 class="text-sm font-medium">{item.title}</h3>
  <p class="mt-1 text-sm text-neutral-500">{item.summary}</p>
  <span class="mt-3 inline-block text-xs text-neutral-500">{item.archivedAt}</span>
</article>
```

Same component. The differences are field names (caller's job to map) and one accent class (a `tone` prop, drawn from existing tokens). What you should *not* do is add `isArchive` and branch inside.

**Same structure, different data shape.** Harder. The markup is shared, the inputs are not. Either normalize at the call site (usually right) or accept a mapper prop (occasionally right). Do not put both shapes inside the component and branch on which fields exist.

**Same behavior, different presentation.** A dropdown and a modal picker that share all their selection, keyboard, and filtering logic and none of their markup. Do not merge the components. Extract the shared behavior into a `.svelte.ts` rune module or an action, and keep two thin presentational components. See `svelte-abstractions.md`.

**Route-level duplication.** Two `+page.svelte` files with the same load-and-render shape. Often the fix is a shared layout, a shared `load` helper, or a route parameter, not a component.

### The differences checklist

Before merging any two components, list every difference and classify it:

| Difference | Usually means |
| --- | --- |
| Text, labels, field names | Props, or map at the call site |
| One color, size, or spacing value | A variant prop with a small closed set of values |
| An extra element in one copy | A snippet, or an optional prop |
| Different event handler | A callback prop |
| Different data source | Caller fetches, component receives |
| Different accessibility attributes | **Usually a bug in one copy.** Fix it, report it separately |
| Null or edge-case handling in one copy only | **Usually a bug in the other copy.** Same treatment |
| Genuinely different logic in the middle | Probably not the same component. Stop |

The last three are why this checklist exists. Merging without doing it is how a refactor silently deletes a bug fix.

---

## 2. Logic duplication

Frequently the biggest line-count win, and the easiest to get right, because pure functions have no render behavior to break.

**Reimplemented utilities.** Date formatting, currency, slugs, truncation, debounce, throttle, deep clone, `classNames`-style joins. Search for these by behavior, not by name, since the copies rarely share a name. Grep for `toLocaleDateString`, `Intl.`, `.replace(/`, `setTimeout` inside a function, `JSON.parse(JSON.stringify`.

When you find three implementations, one of them is usually the good one. Pick the most correct (not the newest, not the longest), move it to `lib/utils`, and note any behavior differences the other call sites are about to inherit. Those differences matter: if two copies formatted dates differently and you unify them, output changed. That is a behavior change and it needs to be flagged, not slipped in.

**Repeated fetch and transform.** The same endpoint called from four components, each mapping the response its own way. Extract one data function; the call sites keep their own rendering.

**Repeated validation.** The same email or password rules inline in three forms. Extract to one validator, ideally next to the schema if the project has one.

**Copy-pasted event handling.** The same escape-key or click-outside handler in five components. This is what Svelte actions are for.

**Repeated guards.** The same auth or permission check at the top of many load functions. Extract to a helper, or move it up to a layout `load` if the route tree allows.

---

## 3. State duplication

Subtler and often more expensive than it looks, because it produces bugs, not just bloat: two copies of the same derived value get out of sync.

**Recomputed derivations.** The same filter-and-sort computed in four components from the same source. Derive once, in the store or rune module, and consume it.

**Hand-rolled async triples.** `let loading = false; let error = null; let data = null;` plus the same try/catch/finally, repeated per call site.

```svelte
<script lang="ts">
  let loading = $state(false);
  let error: string | null = $state(null);
  let data: Item[] = $state([]);

  async function load() {
    loading = true;
    error = null;
    try {
      data = await fetchItems();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Something went wrong';
    } finally {
      loading = false;
    }
  }
</script>
```

Written once, fine. Written nine times with three slightly different error messages, it is a pattern begging for one helper. Note that SvelteKit's `load` plus `await` blocks already solve this for route data; the hand-rolled version often exists because nobody reached for the framework feature.

**Duplicated store subscriptions.** The same store read and reshaped identically in several components. Reshape once at the source.

**Prop drilling that should be context.** The same value threaded through four levels. Be careful here: context is harder to trace than props, so only convert when the depth is real and the value is genuinely ambient (theme, locale, current user), not just because the drilling is tedious.

**Local state that should be URL state.** Filters and tabs held in component state, duplicated per route, and lost on navigation. Often the real fix is `$page.url.searchParams`, which removes both the duplication and a UX bug.

---

## 4. Markup fragment duplication

Not a whole component: a repeated chunk inside one or several.

**Repeated inside one component.** The same field row rendered five times with different labels. This is what `{#snippet}` is for in Svelte 5 (a local `<svelte:fragment>`-style helper in Svelte 4). Keeps it local, no new file, no import.

**Repeated across components.** The same section header, the same empty state, the same skeleton. If it appears in three or more files it earns a real component. Two files, leave it unless it is large.

**Repeated conditional wrappers.** `{#if}` blocks that wrap different content in the same chrome. A snippet or a component with a children snippet.

**Repeated list-plus-empty-state.** The same `{#if items.length}{#each}{:else}` shape everywhere. A `<List>` component taking a snippet per item is often the right answer, but check it does not need six props to be useful.

The bar for a fragment is lower than for a component but not zero. A three-line snippet used twice is not worth the indirection.

---

## 5. Style duplication

Low value per instance, high volume, easy to fix, easy to over-fix.

**Repeated Tailwind class strings.** The same 14-class string in nine places. In order of preference:

1. It is a component already. The classes go inside it, and the duplication disappears as a side effect of fixing #1. **Check this first** — most class duplication is component duplication wearing a hat.
2. A shared constant or a `cva`-style variant map, if the project already uses one.
3. An `@apply` class in the global stylesheet, if the project already uses `@apply`.

Do not introduce a class-variance library, a `cn()` helper, or an `@apply` convention that the project does not already have. That is a new dependency and a new pattern, which is rule 4.

**Copied CSS blocks between `<style>` sections.** Move to the shared stylesheet, or to the component that should own it. Watch for the same rule with one differing value; that is a CSS custom property, not two rules.

**Near-identical class strings.** Nine places with the same classes plus one differing padding value is more interesting than nine identical ones. It usually means someone copied and nudged, and the nudge may not have been deliberate. Ask whether the difference is intentional before unifying.

**What not to do:** do not extract a class string used twice into a constant. `const CARD = 'rounded-lg border p-4'` scattered through a file makes the markup harder to read for no gain.

---

## 6. Type duplication

Cheap to fix, and it prevents future duplication because shared types make shared functions obvious.

**Inline shapes redeclared.** `{ id: string; name: string }` written inline in five files. One exported interface.

**Types that should be derived.** A hand-written type that mirrors an API response, a schema, or a database row, and has already drifted from it. Derive it: `z.infer`, `Awaited<ReturnType<typeof load>>`, generated DB types, SvelteKit's `PageData`.

**`any` where a type exists.** Often the reason duplicate code was not caught: two functions with the same shape look different when one is untyped.

**Duplicated prop interfaces.** Several components declaring the same `Props`. If the props are the same, the components probably are too. Check #1.

**Enums and string unions redeclared.** `'draft' | 'published' | 'archived'` in six files. One exported union, referenced everywhere.

---

## The decision table

| Found | Occurrences | Usually extract to |
| --- | --- | --- |
| Identical component | 2+ | Delete duplicates, one canonical component |
| Near-identical component | 3+ | One component, 1 to 3 props |
| Near-identical component | 2 | Leave it unless large and exact; note in the plan |
| Same behavior, different markup | 2+ | `.svelte.ts` rune module or action, keep both views |
| Pure function | 2+ | `lib/utils` |
| Fetch or data access | 2+ | `lib/api` or a `load` function |
| Derived state | 2+ | Derive once at the source |
| Async loading triple | 3+ | One helper, or use the framework's `load` |
| Markup fragment, one file | 3+ | `{#snippet}` |
| Markup fragment, many files | 3+ | Component |
| Class string | 3+ | The component that should own it, first |
| Type shape | 2+ | Exported type in `lib/types` |
| Constant or magic value | 2+ | Named export |

Occurrence counts are a floor, not a trigger. Size, volatility, and whether the copies actually change together all matter more than the raw count.

---

## How to spot it without the scanner

The scanner finds token-level clones. These reading habits find the rest.

- **Compare across feature folders, not within them.** Duplication clusters at folder boundaries, because that is where the model's context ended.
- **Read the file list before the files.** `UserCard`, `MemberCard`, `PersonTile` in three folders is visible from `ls` alone.
- **Grep the shared layer for near-misses.** `format`, `parse`, `validate`, `slug`, `debounce`, `truncate`, `clamp`, `sleep`, `classNames`.
- **Sort files by length.** The longest `.svelte` files usually contain several components that have not been separated yet.
- **Trace one change end to end.** Pick something plausible ("the empty state copy changes") and count the files. More than two is a duplication finding.
- **Read the imports.** A file importing nothing from `lib` is either genuinely standalone or reimplementing the shared layer.
- **Look at git history if available.** Files that always change together are candidates for merging. Files that were added in the same commit are candidates for being copies of each other.
