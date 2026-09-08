# Quality review

The Phase 4 rubric. Run it on the changed code after every enhance pass, as if reviewing someone else's work for the first time.

This phase exists because **refactoring creates duplication too**. Two extractions that should have been one. A new helper that duplicates something already in `lib`. A component whose props grew during migration until it stopped making sense. A green build says none of the types broke; it says nothing about whether the code got better.

Be willing to conclude that something you just built should be reverted. That is the point of a re-audit, and it is a normal outcome, not a failure.

## Contents
- [Mechanical gates](#mechanical-gates)
- [The eleven questions](#the-eleven-questions)
- [Behavior verification](#behavior-verification)
- [Metrics worth reporting](#metrics-worth-reporting)
- [Writing the report](#writing-the-report)
- [When to loop](#when-to-loop)

---

## Mechanical gates

All of these before reading anything. A failure here means stop and fix, not note and continue.

```bash
npm run check      # or: npx svelte-check --tsconfig ./tsconfig.json
npm run lint
npm run build
npm test           # if the project has tests
node <skill-path>/scripts/dupe-scan.mjs <project-root>
```

- **Zero new type errors.** And zero new `any`, `as`, or `@ts-ignore` added to make an extraction typecheck. Grep the diff for all three.
- **Zero new lint errors.** Including unused imports and unused variables, which a dedupe pass produces constantly.
- **Build clean**, no new warnings.
- **Tests pass.** Any test that changed needs a stated reason. A test whose *expectations* changed is a behavior change until proven otherwise.
- **Scanner numbers down.** Clone clusters and total clone lines both lower than the baseline. If a number went up, find out why before doing anything else.
- **No orphan references.** Grep every removed symbol and file name. Zero hits.
- **No dead files.** Files that now export nothing, barrel entries pointing at deleted modules.

---

## The eleven questions

### 1. Is there new duplication?

Run the scan and read the *new* clusters, not just the count. Specifically:

- Do two things extracted this pass overlap? A `StatusBadge` and a `Pill` created in the same session is a common and embarrassing outcome.
- Does any new helper duplicate something already in `lib`? Search by behavior, not by name.
- Did migrating call sites produce the same three-line adapter at each one? That adapter is the real shared thing.

### 2. Is every new abstraction earned?

For each thing created this pass:

- **Call sites.** One means inline it back. This is the most common finding in this phase.
- **Prop count.** More than three (excluding data and children) is a warning. Any two props that cannot both be set is a sign it is two components.
- **Prop usage.** Does every prop have at least one call site that passes a non-default? An unused prop is speculative.
- **Does it know its callers?** Any prop or branch keyed on route, page, or feature name fails.
- **Is the name honest?** Hedge words mean the concept is not found.

### 3. Did anything get harder to read?

Indirection has a cost and it is easy to under-price. Pick two call sites and ask what someone unfamiliar needs to open to understand what renders. If it went from one file to three, the extraction must be paying for that with real reuse or real risk reduction. Sometimes it is not, and the honest answer is to revert.

### 4. Do the names hold up?

Read every new name cold: files, components, props, functions, types. Would someone who has not seen the diff guess what each one is? Do the props read naturally at the call site? Is the vocabulary consistent with the rest of the project (not `user` here and `member` there)?

### 5. Did the differences survive?

Go back to the difference list from each extraction. For each one, confirm it is either represented in the shared version, deliberately unified with that noted, or fixed as a bug and reported. Nothing silently gone. **This is the check most likely to catch a real regression.**

### 6. Is the shared layer coherent?

Zoom out from individual extractions. Is `lib/components` a system or a pile? Do things sit at the right level — feature-local things local, global things global? Is there a clear place for the next person to add the next shared thing? A dedupe pass that produces fourteen unrelated components in one folder has moved the mess rather than removed it.

### 7. Is anything still duplicated?

List what was deliberately left, with the reason. "Only two occurrences", "different domains", "would need five props". This list is a deliverable, not an admission — it tells the user what you considered and prevents the next session from re-litigating it.

### 8. Is anything still simplifiable?

One more pass with `simplification.md`: nesting, dead branches, unused props exposed by the migration, indirection that no longer earns its place. Refactoring reveals simplifications that were invisible before.

### 9. Is the diff reviewable?

Read it end to end as a reviewer. Is each change explainable in one line? Any reformatting, renaming, or unrelated fixes mixed in? Anything outside the scope you were given? If a reviewer would ask "why is this file in the diff", answer it now.

### 10. Did behavior survive?

See below. The most important question and the one a build cannot answer.

### 11. Would you defend this diff?

Straight question. If you would hedge in review, say so in the report instead. An honest "I extracted this and I am not sure it was worth it" is more useful than a confident summary.

---

## Behavior verification

Types and tests do not cover rendering. Walk the affected surfaces.

- **Every changed component, rendered.** Compare against the original visually where possible. Screenshot before and after if a browser tool is available.
- **Every state.** Loading, empty, error, partial, and the full data case. An extraction that only handles the happy path is a common regression, because the copy you started from may have been the one without an empty state.
- **Every variant.** Each value of each union prop, actually rendered.
- **Edge cases from the original copies.** Long strings, zero counts, missing optional fields, null, unusual locales. The originals may have had ad-hoc handling that the merge dropped.
- **Interactions.** Clicks, keyboard, focus order, form submits. Callbacks fire with the same payload as before.
- **Accessibility parity.** Roles, labels, and ARIA attributes at least as good as the best original copy — not the worst.
- **Responsive.** Changed surfaces at 320px and at the widest breakpoint.
- **Console clean.** No new warnings, especially Svelte's unkeyed-each and a11y warnings.

---

## Metrics worth reporting

Concrete numbers, honestly derived:

- **Net lines.** Added, removed, net. A dedupe pass that added lines needs a specific reason.
- **Duplicate clusters.** Before and after, from the scanner.
- **Files touched**, and files deleted.
- **Shared things created**, each with its call-site count.
- **Largest file** before and after, if size was part of the problem.
- **Type coverage direction.** `any` count, `@ts-ignore` count.

Do not inflate. Lines removed by deleting dead code is a different achievement from lines removed by merging duplicates, and both are different from lines removed by deleting a feature nobody noticed was live. Say which is which.

---

## Writing the report

Structure that respects the reader:

1. **What changed**, one line per cluster. What was merged, into what, from how many places.
2. **Behavior changes**, separately and prominently. Bug fixes found during merging, accidental differences unified, anything now rendering differently. **If this section is empty, say so explicitly** — a reader needs to know it was checked, not just omitted.
3. **What was left alone**, with reasons.
4. **What needs a decision**, if anything crossed a boundary or would need a behavior change.
5. **Metrics.**
6. **Residual risk.** Where you are least confident, and what would raise confidence (a test, a review, a manual check).

Do not claim "clean" unless questions 1 through 11 all passed. If three passed and eight were skipped, say that.

---

## When to loop

Go back to Phase 2 and run another cycle when:

- The scan shows new clusters created this pass.
- Question 2 found abstractions with one call site.
- Question 5 found a difference that went missing.
- Question 8 found simplifications the extraction exposed.

Stop looping when a full pass produces no new findings, or when the remaining findings all need a user decision. Two or three cycles is normal on a codebase with real duplication. More than that usually means the plan was too ambitious for one pass — say so, ship what is verified, and list the rest.
