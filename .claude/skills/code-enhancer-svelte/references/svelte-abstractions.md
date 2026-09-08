# Svelte abstractions

Choosing the right mechanism for a piece of shared code. Picking wrong is how a reasonable extraction turns into an awkward one: markup shared as a component when it wanted to be a snippet, behavior shared as a component when it wanted to be an action.

**Check the Svelte version first.** `package.json` and `svelte.config.js`. Svelte 5 has runes and snippets; Svelte 4 has stores and slots. Match the file you are editing. Never convert a file's paradigm as a side effect of a dedupe pass — that is a large behavior-risk change wearing a small diff.

## Contents
- [The chooser](#the-chooser)
- [Props](#props)
- [Snippets (Svelte 5)](#snippets-svelte-5)
- [Slots (Svelte 4)](#slots-svelte-4)
- [Composition over configuration](#composition-over-configuration)
- [Rune modules (Svelte 5)](#rune-modules-svelte-5)
- [Stores (Svelte 4, and still fine in 5)](#stores-svelte-4-and-still-fine-in-5)
- [Actions](#actions)
- [Context](#context)
- [Plain modules](#plain-modules)
- [SvelteKit-level sharing](#sveltekit-level-sharing)
- [Anti-patterns](#anti-patterns)

---

## The chooser

| What is duplicated | Reach for |
| --- | --- |
| Markup + its own local state | Component |
| Markup repeated inside one file | `{#snippet}` (5) / local markup (4) |
| Markup with caller-supplied content | Children snippet (5) / `<slot>` (4) |
| Pure computation | Plain `.ts` module |
| Reactive state shared across components | `.svelte.ts` rune module (5) / store (4) |
| DOM behavior attached to an element | Action (`use:`) |
| Ambient value needed deep in a tree | Context |
| Data fetching for a route | `load` in `+page.ts` / `+layout.ts` |
| Same behavior, different look | Rune module or action + thin components |
| Same look, different behavior | One component + callback props |
| Page chrome around several routes | `+layout.svelte` |
| Server-side logic across endpoints | `lib/server/` module or a hook |

---

## Props

The default. Reach for anything else only when props are genuinely wrong.

```svelte
<!-- Svelte 5 -->
<script lang="ts">
  interface Props {
    status: 'draft' | 'active' | 'archived';
    label?: string;
    onselect?: (id: string) => void;
  }
  let { status, label, onselect }: Props = $props();
</script>
```

```svelte
<!-- Svelte 4 -->
<script lang="ts">
  export let status: 'draft' | 'active' | 'archived';
  export let label: string | undefined = undefined;
</script>
```

Rules that keep props from rotting: a closed union beats a pile of booleans; never accept a prop naming the caller; three is the soft ceiling excluding data and children; type them, do not infer from usage.

---

## Snippets (Svelte 5)

The best answer to repeated markup, and underused. A snippet is a local, parameterized chunk of markup — no new file, no import, no prop plumbing.

```svelte
{#snippet field(label: string, value: string)}
  <div class="flex justify-between py-2 text-sm">
    <dt class="text-neutral-500">{label}</dt>
    <dd>{value}</dd>
  </div>
{/snippet}

<dl>
  {@render field('Name', user.name)}
  {@render field('Email', user.email)}
  {@render field('Joined', formatDate(user.createdAt))}
</dl>
```

Use a snippet when the repetition is inside one component and nothing else needs it. Promote it to a component when a second file needs the same shape, when it grows its own state, or when it needs testing on its own.

Snippets also travel as props, which is how a shared component accepts caller-supplied content without turning content into strings:

```svelte
<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props { title: Snippet; children: Snippet; actions?: Snippet }
  let { title, children, actions }: Props = $props();
</script>

<section>
  <header class="flex items-center justify-between">
    {@render title()}
    {#if actions}{@render actions()}{/if}
  </header>
  {@render children()}
</section>
```

That signature is why `title: string` plus `titleBadge` plus `titleIcon` never needs to exist.

---

## Slots (Svelte 4)

Same job, older mechanism. `<slot />`, named slots, `<slot name="actions" />`, and `let:` for passing data back out. Do not migrate a Svelte 4 project to snippets as part of a dedupe pass.

---

## Composition over configuration

When a component's props are growing, the fix is usually to split it into pieces the caller assembles.

```svelte
<!-- configuration: every new need is a new prop -->
<DataTable {rows} showHeader showFooter sortable filterable
           emptyMessage="No invoices" onRowClick={go} density="compact" />

<!-- composition: the caller assembles -->
<Table>
  <TableHead>...</TableHead>
  <TableBody>
    {#each rows as row (row.id)}
      <TableRow onclick={() => go(row)}>...</TableRow>
    {/each}
  </TableBody>
</Table>
```

Composition costs a few more lines at the call site and buys back the ability to handle the tenth case without touching the shared component. When an extracted component's prop list keeps growing, this is the pressure valve.

The counterweight: if every call site assembles the same six pieces in the same order, that assembly is itself the duplication. Composition can be over-applied. The test is whether call sites actually differ.

---

## Rune modules (Svelte 5)

Reactive state shared across components, in a `.svelte.ts` file.

```ts
// src/lib/state/filters.svelte.ts
export function createFilters(initial: string[] = []) {
  let selected = $state(initial);
  const count = $derived(selected.length);
  return {
    get selected() { return selected; },
    get count() { return count; },
    toggle(v: string) {
      selected = selected.includes(v)
        ? selected.filter((x) => x !== v)
        : [...selected, v];
    },
    clear() { selected = []; }
  };
}
```

This is the right tool for "same behavior, different presentation": the state machine lives here, and two or three thin components render it however they need to. It is also the cleanest fix for hand-rolled loading/error triples repeated across call sites.

A factory function (as above) is usually better than a module-level `$state`, because module-level state is a singleton shared by every consumer, which is a bug the moment two instances exist on one page. Reserve module-level for genuinely global things.

---

## Stores (Svelte 4, and still fine in 5)

`writable`, `readable`, `derived`. Still the right answer in a Svelte 4 codebase, and still fine in Svelte 5 code that already uses them.

The dedupe opportunity is almost always `derived`: when four components each compute the same thing from the same store, that computation belongs in one `derived` next to the store.

```ts
export const items = writable<Item[]>([]);
export const activeItems = derived(items, ($i) => $i.filter((x) => x.active));
```

---

## Actions

`use:` directives. The right home for repeated DOM behavior: click-outside, focus trap, autofocus, intersection observers, tooltips, resize observers, keyboard shortcuts.

```ts
export function clickOutside(node: HTMLElement, onOutside: () => void) {
  const handle = (e: MouseEvent) => {
    if (!node.contains(e.target as Node)) onOutside();
  };
  document.addEventListener('click', handle, true);
  return {
    destroy() { document.removeEventListener('click', handle, true); }
  };
}
```

If the same `onMount` + `addEventListener` + cleanup appears in three components, it is an action. Actions compose freely, which a wrapper component does not.

---

## Context

`setContext` / `getContext`. For values that are genuinely ambient to a subtree: theme, locale, current user, a form's shared state, a table's shared config.

Use it when the value is needed at depth, several components need it, and threading it through props means passing it through components that do not care. Do not use it just because prop drilling is tedious at two levels, and do not use it for anything a component could receive directly — context is invisible in the call site, which makes it harder to trace and much harder to test.

Type it, and export a typed accessor rather than letting call sites pass raw string keys around.

---

## Plain modules

Do not overlook the boring answer. A plain `.ts` module in `lib/utils` is the correct home for anything pure, and it is the easiest thing in the codebase to test. Most logic duplication ends here.

---

## SvelteKit-level sharing

Some duplication is not a component problem at all, and fixing it at the component level papers over the real cause.

- **`+layout.svelte`** for chrome repeated across routes. Two `+page.svelte` files with the same header and sidebar want a layout, not a `<PageShell>`.
- **`load` in `+layout.ts` / `+layout.server.ts`** for data several routes need. Also the fix for the same auth guard repeated per route.
- **Shared `load` helpers** in `lib` for the same fetch-and-shape across routes.
- **Form actions** instead of hand-rolled `fetch` POST handlers per form. Repeated submit boilerplate usually means the framework feature was not used.
- **`hooks.server.ts`** for cross-cutting request work repeated in endpoints.
- **`+error.svelte`** instead of per-page error rendering.
- **Route groups and parameters** when two routes differ only by a constant. Two near-identical `+page.svelte` files sometimes want to be one dynamic route — but only if they are genuinely the same page, not just similar-looking.

---

## Anti-patterns

**The god component.** Twelve props, half mutually exclusive, several toggling parts on and off. Split by what the call sites actually need, or accept two components.

**The caller-aware component.** `variant="dashboard"` or `if (route === '/settings')`. Pass behavior, not identity.

**The one-caller abstraction.** A component, wrapper, or util with a single call site, created "for future reuse". Inline it. The future call site will arrive with different requirements anyway.

**The pass-through wrapper.** A component whose entire body forwards props to one other component. Delete it and import the real one.

**Config objects for one value.** `<Chart options={{ color: 'blue' }} />` where `options` never holds anything else. Take the value.

**Premature genericization.** Type parameters, plugin hooks, and strategy props on something with two call sites. Solve today's two cases.

**Deep barrel files.** `index.ts` re-exporting everything, imported everywhere, so nothing can be tree-shaken and every import path lies about where the code lives. Fine in small doses, corrosive at scale.

**Paradigm mixing.** Runes in one half of a component and stores in the other. Pick per file, follow the file you are in.
