# Extraction playbook

How to actually merge N copies into one shared thing without breaking anything or creating a worse abstraction.

## Contents
- [Before you extract](#before-you-extract)
- [The procedure](#the-procedure)
- [Designing the props](#designing-the-props)
- [Naming](#naming)
- [Where it goes](#where-it-goes)
- [Migrating call sites](#migrating-call-sites)
- [When to stop and back out](#when-to-stop-and-back-out)
- [Worked example](#worked-example)

---

## Before you extract

Five questions. A no on any of them means stop and reconsider.

1. **Does it already exist?** Search `lib` properly, by behavior and not just by name. Extracting a seventh `formatDate` is a real outcome and an embarrassing one.
2. **Are these the same thing, or do they look alike?** Two things are the same when a requirement change hits both. A user card and an invoice row may be pixel-identical today and share nothing tomorrow. Ask: if the design of one changed, would you want the other to change too? No means leave them apart.
3. **Are there three?** Two is a coincidence. Exceptions for two large exact copies, or two copies that a known upcoming change will hit.
4. **Can it be named without a hedge word?** If the best name contains Generic, Base, Common, Shared, Wrapper, Abstract, or Helper, the abstraction has not been found yet. The name comes from what the thing *is*.
5. **Will the call sites get shorter?** Six props to replace four lines of markup is a loss. Say so and move on.

---

## The procedure

Do this per cluster, all the way through, before starting the next one. Half-finished extractions across several clusters is how a refactor becomes unreviewable.

### 1. Collect

Open every copy side by side. All of them, not two of the five. The fifth copy is where the surprise lives.

### 2. Diff explicitly

Write out every difference. Not "they are basically the same" — an actual list. For each one, classify per binding rule 3:

- **Accidental divergence.** Nobody meant these to differ. Unify to the better one and say which you picked.
- **Genuine variant.** A real difference the shared version must support. Becomes a prop or a snippet.
- **Bug in one copy.** A missing null check, a missing `aria-label`, a stale value. Fix it, and report it as a bug fix separately from the refactor. Do not let it hide in the diff.
- **Deal breaker.** Different enough in the middle that no clean parameterization exists. Abort this cluster and record why.

This step is the whole job. Everything after it is mechanics.

### 3. Design the interface

From the variant list, write the prop signature *before* writing any code. If the signature is ugly on paper, it will be ugly in the codebase, and now is the cheap moment to notice.

### 4. Build it

Write the shared thing. Start from the **most complete** copy, not the shortest, so no edge-case handling is lost. Type it properly. No `any`, no `@ts-ignore` to make it typecheck.

### 5. Migrate one call site

The most representative one. Render it, compare against the original, check states and edge cases. Fix the interface now if it fights you. Interface problems are cheap to fix at one call site and expensive at nine.

### 6. Migrate the rest, one at a time

Verify after each. When one call site needs a new prop, stop and think: is it a real variant, or is that call site not actually part of this cluster? Prop creep during migration is the leading indicator of a bad merge.

### 7. Delete the originals

Grep for every old name. Zero references. Remove now-unused imports, now-empty files, and stale barrel exports.

### 8. Verify

`svelte-check`, lint, build, tests. Then read the diff as if you were reviewing someone else's.

---

## Designing the props

**Three props is the soft ceiling** for an extracted component, excluding data and children. Past that, ask whether it is one component or two wearing a trench coat.

**Prefer a closed variant union to booleans.**

```ts
// no
interface Props { isPrimary?: boolean; isDanger?: boolean; isGhost?: boolean }

// yes
interface Props { variant?: 'primary' | 'danger' | 'ghost' }
```

Booleans allow impossible combinations and multiply with each other. A union makes the valid set explicit and the component's job legible.

**Mutually exclusive props are a smell.** If `showHeader` and `headerSnippet` cannot both be set, the type should say so, or the component should not have both.

**Never pass a caller identity.** `<Card context="dashboard">` and `if (page === 'settings')` mean the component knows who is using it. Pass the *behavior* the caller wants, not the caller's name. This is the single fastest way an abstraction rots.

**Content goes through snippets, not strings.** A `title: string` prop that three call sites want to put a badge inside becomes `{#snippet title()}`. Snippets keep composition at the call site where it belongs.

**Data in, events out.** The component receives what to render and emits what happened. It does not fetch, and it does not know what happens next.

**Sensible defaults so the common call site is short.** If seven of nine call sites pass the same value, that is the default.

**Type the props properly.** Derive from shared types rather than restating shapes.

---

## Naming

The name is the abstraction. A thing that is hard to name is usually a thing that should not exist yet.

- **What it is, not where it is used.** `StatusBadge`, not `ProjectPageBadge`.
- **No hedge words.** Generic, Base, Common, Shared, Wrapper, Abstract, Util, Helper, Manager. Each one is an admission that the concept is not clear.
- **Match the project's conventions.** PascalCase components, camelCase functions, whatever the folder layout already does.
- **Domain language over technical language.** `Invoice`, not `DataRow`, if it is always an invoice.
- **Prop names match the concept, not the implementation.** `tone`, not `colorClass`.

---

## Where it goes

Follow the project's existing layout. If it does not have one, the conventional SvelteKit shape:

```
src/lib/
  components/     shared UI, reusable across routes
    ui/           primitives (Button, Badge, Field)
  utils/          pure functions
  stores/         or *.svelte.ts rune modules
  types/          shared types
  api/            data access
```

**Feature-local shared things stay feature-local.** Something used by three components inside one route folder belongs in that folder, not in the global `lib/components`. Promote it later if a second feature needs it. Premature promotion to global is how `lib/components` becomes a junk drawer of things with one caller.

**Do not create a new top-level folder** for one extraction. If nothing fits, that is worth raising, not deciding unilaterally.

---

## Migrating call sites

- **One at a time, verify between.** Not a find-and-replace across nine files.
- **Keep the diff at each call site small.** If replacing the markup with the component also rewrites the surrounding block, split it.
- **Watch for the odd one out.** If call site seven needs something none of the others do, seriously consider leaving call site seven alone. Six clean call sites plus one honest duplicate is a better codebase than seven call sites contorted around a prop that exists for one of them.
- **Preserve behavior exactly**, including behavior you think is wrong. Report it, do not fix it inside the refactor.
- **Update tests to import the new thing**, but do not weaken an assertion to make it pass. A test that had to change its expectations is a behavior change.

---

## When to stop and back out

Stop signals, mid-extraction:

- The prop count passed four and is still growing.
- A prop appeared whose only job is to switch off part of the component.
- The shared version needs to know which route it is on.
- Merging requires changing behavior at one call site "slightly".
- The shared version is longer than the sum of what it replaced.
- You cannot explain in one sentence what the component is.

Backing out is cheap if you are working one cluster at a time and free if you have not started. Record the attempt and the reason in `REFACTOR-PLAN.md`; it is genuinely useful information, and it stops the next person (or the next session) from trying the same merge.

---

## Worked example

Five files render a status pill. Scanner flags the cluster.

**Collect.** `ProjectRow.svelte:34`, `TaskCard.svelte:21`, `InvoiceTable.svelte:78`, `ArchiveList.svelte:19`, `DashboardTile.svelte:52`.

**Diff.**

| Difference | Classification |
| --- | --- |
| Label text varies | Variant → prop |
| Four use `text-xs`, one uses `text-sm` | Accidental → unify to `text-xs`, note it |
| Color varies by status, same mapping in four, one missing `archived` | Bug in the fifth → fix, report separately |
| Two have `role="status"`, three do not | Bug in the three → add it, report separately |
| One is wrapped in a tooltip | Caller's job → stays at the call site |

Nothing here is a deal breaker, and the status→color mapping already being repeated four times is itself a finding.

**Interface.**

```ts
// src/lib/components/ui/StatusBadge.svelte
interface Props {
  status: 'draft' | 'active' | 'archived' | 'failed';
  label?: string;  // defaults to a title-cased status
}
```

One required prop. The color mapping lives inside, next to the union, so a new status is one edit. No `size`, because the `text-sm` was accidental. No `class` passthrough until something needs it.

**Build**, starting from `InvoiceTable`'s copy, which has the fullest mapping.

**Migrate** `ProjectRow` first. Render, compare, check all four statuses. Then the other four, one at a time.

**Delete.** Grep `text-xs.*rounded-full` and each old local `statusColor` helper. Zero left.

**Report.**

> Extracted `StatusBadge` from 5 copies. Net −62 lines. Two behavior fixes, listed separately: `ArchiveList` was missing the `archived` color (rendered grey, now amber); three copies were missing `role="status"`. One accidental difference unified: `DashboardTile` used `text-sm`, now `text-xs` like the other four. The tooltip in `TaskCard` stayed at the call site.
