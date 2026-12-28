---
name: code-enhancer-svelte
description: Find and eliminate duplication in a Svelte/SvelteKit + TypeScript codebase by merging repeated and near-identical code into shared components, utilities, and types, then simplify what remains and re-audit the result until it holds up. Use whenever the user asks to clean up, refactor, deduplicate, DRY out, simplify, consolidate, restructure, or "improve the quality of" Svelte code, when they say the codebase feels repetitive, bloated, copy-pasted, messy, over-engineered, hard to maintain, or "written by AI", when they ask what could be extracted into shared or reusable components, when a component or route file has grown too large, before or after a feature merge, or when reviewing a diff for repetition. Trigger even when the request sounds small ("these two cards look the same") or when the user only names a feeling rather than a concrete change.
---

# Code Enhancer (Svelte)

Remove duplication, extract the shared thing, simplify what is left, then prove it.

Generated code duplicates. Not because the model is careless but because it writes each file in isolation: it cannot see that the card it is producing for `/projects` is the same card that already exists in `/archive`, so it writes a second one. Do that forty times and the codebase has forty near-identical things, no shared vocabulary, and a change that should touch one file touching nine.

That is the problem this skill exists to fix. The output is fewer lines doing the same work, a real shared layer other code can build on, and behavior that did not change.

Three failure modes to prevent, in order of how much damage they do:

1. **Wrong abstraction.** Two things that merely look alike get merged, and the shared component grows a `variant` prop, then a `mode` prop, then five booleans that no caller can reason about. This is worse than the duplication it replaced, and it is much harder to undo. **Duplication is cheaper than the wrong abstraction.**
2. **Behavior drift.** Two copies were 95% identical and the 5% was a real bug fix, an edge case, or a deliberate difference. Merging silently deletes it.
3. **Refactor sprawl.** The user asked about two cards and forty files come back changed. Nobody can review that, so nobody does.

## Two modes. Pick based on what was asked

- **Audit.** Report the duplication clusters and extraction candidates, ranked. Change nothing.
- **Enhance.** Audit first anyway, present the plan, apply what the user approves.

Default posture is **propose then apply**: even in enhance mode, show the ranked plan before touching files. A dedupe diff is much harder to review than a feature diff, because reviewers cannot tell from the diff alone whether two merged things were actually the same. The plan is what makes the diff reviewable.

The one exception, safe to apply without a round trip: **byte-identical duplicates within one file** (the same helper defined twice, a dead copy of a block). Mention them in the summary rather than the plan.

---

## The binding rules

These override anything else in this skill.

> **1. Behavior is frozen.** A refactor that changes what the app does is a bug, regardless of how much nicer the code reads. Rendered output, event payloads, network calls, prop contracts, URL shapes, and timing all stay the same. If a behavior change looks necessary, that is a finding to raise, not a change to make.

> **2. Three strikes before extracting.** Two similar things are a coincidence. Three are a pattern. Extract on the third occurrence unless the first two are large, exact, and load-bearing. This one rule prevents most bad abstractions.

> **3. Differences are evidence, not noise.** When merging near-identical code, list every difference explicitly and decide what each one is: an accidental divergence (unify), a genuine variant (becomes a prop), or a bug in one copy (fix, and say so separately). Never let a difference disappear silently.

> **4. Do not invent a design.** Reuse the project's existing patterns, naming, folder layout, and Svelte idioms. If a `DESIGN.md` exists, it binds visual decisions here too. Extraction must not introduce new tokens, new dependencies, or a new state-management approach.

> **5. Stop at the boundary you were given.** "Clean up this route" means that route and what it directly touches. Anything larger gets proposed, not done.

---

## Phase 0: map the codebase (never skip)

You cannot find duplication by reading files one at a time. Build the picture first.

```bash
node <skill-path>/scripts/dupe-scan.mjs <project-root>
```

Dependency-free. Reads `src/**` and reports: normalized-token clone clusters across and within files, repeated markup shapes, repeated class strings, duplicate function and type shapes, near-duplicate filenames, oversized files, deep nesting, and prop-count outliers. `--json` for machine output, `--min-lines N` to tune clone sensitivity. Exits non-zero when a high-severity cluster exists, so it can gate CI.

The scanner finds candidates. It cannot tell a real duplicate from two things that merely rhyme, so every cluster gets read in context before it enters the plan.

Alongside the scan, establish:

| Axis | What to capture |
| --- | --- |
| Svelte version | Runes or stores? Check `package.json` and `svelte.config.js`. Match the file you are editing, never convert as a side effect |
| Shared layer | What already exists in `src/lib/components`, `src/lib/utils`, `src/lib/stores`, `src/lib/types`. **Extraction targets go here, and often the thing already exists** |
| Conventions | Naming, file layout, barrel files or direct imports, prop naming, event vs callback style |
| Styling | Tailwind, scoped styles, CSS modules, a mix. Determines how class duplication gets merged |
| Type layer | Where types live, whether they are shared or redeclared per file |
| Test coverage | What is tested. Determines how much safety net a refactor has, and where to be careful |

Write this to `REFACTOR-PLAN.md` at the repo root along with the findings. It survives the session, lets the user correct the plan instead of correcting your diffs, and makes the eventual diff reviewable.

---

## Phase 1: find the duplication

Six kinds, in descending order of how much they cost. Full catalog with Svelte-specific examples in `references/duplication-patterns.md`.

1. **Component duplication.** Two or more components rendering substantially the same markup. The most valuable and most common. Includes the near-miss case: same shape, different labels or colors.
2. **Logic duplication.** The same fetch-and-map, the same formatter, the same validation, the same debounce, written repeatedly. Often across `.svelte` and `.ts` files, which is why component-only review misses it.
3. **State duplication.** The same derived value recomputed in five places, the same loading/error triple hand-rolled per call site, the same store subscribed and reshaped identically.
4. **Markup fragment duplication.** Not a whole component: a repeated header block, a repeated empty state, a repeated field row. Frequently better solved with a snippet than a component.
5. **Style duplication.** The same 14-class Tailwind string in nine places, or the same CSS block copied between `<style>` blocks.
6. **Type duplication.** The same object shape declared inline in four files, `any` used where a shared type exists, types redeclared instead of derived.

For each cluster found, record: every location, the exact differences, the size, how many call sites, and whether an existing shared thing already covers it. `references/duplication-patterns.md` has the decision table for which extraction each kind wants.

### Also flag, while you are in there

Duplication is the headline but the same absence-of-decision produces the rest of it. Note these as separate findings, do not fix them mid-dedupe: dead code and unused exports, props that are never passed, over-engineering (an abstraction with one caller, a config object for one value), unnecessary complexity (nested ternaries, boolean-parameter functions, reactive statements that could be plain derivations), and inconsistency where the same job is done three different ways. `references/simplification.md` covers each.

---

## Phase 2: rank and plan

Not every duplicate is worth merging. Score each cluster:

**Extract when** the copies are semantically the same thing (not just visually similar), there are three or more, the shared version needs at most two or three props, the copies change together when requirements change, and a name for the shared thing exists that describes what it *is* rather than where it is used. If you cannot name it without saying "Generic", "Base", "Common", or "Wrapper", you have not found the abstraction yet.

**Leave it when** the similarity is coincidental, the copies belong to different domains that will diverge, unifying needs more than three flags, the shared version would need to know who is calling it, or the copies live behind a boundary the team keeps deliberately separate.

Then write the plan into `REFACTOR-PLAN.md`, ranked by lines removed per unit of risk. Each entry:

- **The cluster.** Every `file:line`.
- **The differences.** All of them, each classified per binding rule 3.
- **The proposed shared thing.** Its name, its home, its exact prop or parameter signature.
- **Blast radius.** Which files change, how many call sites.
- **Risk.** What could break, and what proves it did not.
- **Payoff.** Net lines removed, and what future change gets cheaper.

Put anything that would change behavior, add a dependency, or cross an architectural boundary in a separate "needs your call" section. Present the plan. Then apply what is approved.

---

## Phase 3: refactor

Work in this order. It is descending payoff and ascending risk, and it deliberately puts the shared layer before local cleanup, because extraction changes what is left to simplify.

### 1. Exact duplicates
Byte-identical or trivially different code. Delete the copies, point everything at one. Lowest risk in the codebase.

### 2. Shared utilities and types
Pure functions and type declarations first. No render behavior, easiest to test, and often the near-identical components stop looking so different once their logic is shared.

### 3. Shared components
The main event. `references/extraction-playbook.md` has the step-by-step procedure and the prop-design rules. `references/svelte-abstractions.md` covers which Svelte mechanism fits: props, snippets, slots, `{@render}`, composition, context, a `.svelte.ts` rune module, or an action.

### 4. Shared state and data access
Collapse hand-rolled loading/error triples into one pattern. Derive instead of recomputing. One place per fetch.

### 5. Style consolidation
Repeated class strings become a component, a shared constant, or a `@apply`-style class, whichever matches the project. Never a new design token.

### 6. Simplify what remains
Now that the shared layer exists, remove dead code, flatten nesting, drop unused props, collapse pointless indirection. `references/simplification.md`.

### How to edit

- **One cluster per commit or per batch.** Each change reviewable alone. Never mix an extraction with an unrelated fix.
- **Extract, then migrate call sites one at a time**, verifying after each. Not all nine at once.
- **Smallest diff that does the job.** No reformatting, no reordering imports, no renaming while you are in there, no upgrading syntax. Unrequested changes buried in a refactor diff are how AI assistance loses a developer's trust.
- **Match the file you are in.** Its Svelte syntax, its naming, its conventions.
- **Delete the old code.** A refactor that leaves the duplicate in place added a file and fixed nothing. Grep for the old name to confirm zero references remain.
- **Say what you changed and why**, one line each, plus what you deliberately skipped and why.

---

## Phase 4: re-audit (never skip)

The whole point of the skill. A refactor pass creates new duplication as often as it removes it: two extractions that should have been one, a helper that now duplicates something in `lib`, a component with a prop nobody passes. Run the full audit again on the changed code, as if seeing it for the first time.

**Mechanical checks:**

1. `npm run check` (or `svelte-check`), lint, and build, all clean. Zero new type errors, and no new `any` or `@ts-ignore` introduced to make an extraction typecheck.
2. Tests pass. If a test changed, say exactly why. A test edited to accommodate a refactor is a behavior change until proven otherwise.
3. Re-run `dupe-scan.mjs`. Clone count and cluster count both down. Explain any cluster deliberately kept.
4. Grep for every removed symbol. Zero orphan references, zero unused imports, zero files that now export nothing.
5. Net line count. A dedupe pass that added lines needs a specific justification.

**Quality checks, read with your eyes.** Full rubric in `references/quality-review.md`:

6. **Is there new duplication?** Did two extractions end up nearly the same? Does a new helper duplicate something already in `lib`?
7. **Is every abstraction earned?** Each new shared thing: how many real call sites? One caller means inline it back. Count the props: more than three, or any pair that is mutually exclusive, means the abstraction is carrying two components.
8. **Did anything get harder to read?** Indirection has a cost. If following the code now takes three file jumps where it took one, the extraction has to be paying for that.
9. **Do the names hold up?** Every new file, component, prop, and function: does the name say what it is, and would someone who has not read the diff guess right?
10. **Did behavior survive?** Walk the affected surfaces. Render output, states, events, edge cases. Diff a before/after render if a browser tool is available.
11. **Is anything still simplifiable?** One more pass for nesting, dead branches, and indirection that no longer earns its place.

Report honestly, including what is still duplicated and why it was left. "Clean" is a claim that has to survive item 6 through 11, not just a green build.

---

## Reference files

Read the one you need when you need it. Do not load them all upfront.

- **`references/duplication-patterns.md`.** Catalog of the six duplication kinds with Svelte examples, plus the decision table for which extraction each wants. Read during Phase 1.
- **`references/extraction-playbook.md`.** Step-by-step procedure for merging N copies into one shared thing, prop design rules, and the migration order. Read during Phase 3 step 3.
- **`references/svelte-abstractions.md`.** Which Svelte 4/5 mechanism fits which sharing problem: props, snippets, slots, context, `.svelte.ts` rune modules, actions, composition. Read before choosing the shape of any extraction.
- **`references/simplification.md`.** Dead code, over-engineering, complexity, inconsistency. The non-duplication half of quality. Read during Phase 3 step 6.
- **`references/quality-review.md`.** The Phase 4 rubric in full, with the questions and the pass criteria. Read during Phase 4.

---

## Things worth remembering

**Duplication is cheaper than the wrong abstraction.** The worst outcome of this skill is a shared component with nine props that three callers each use differently. When in doubt, leave the duplication and say why. It stays easy to fix later; a bad abstraction does not.

**Similar-looking is not the same as same.** A user card and an invoice row can share markup and share nothing else. They will diverge the moment either domain changes. Merge things that change together, not things that look alike.

**The best extraction usually already exists.** Before creating a shared component, search `lib` properly. Generated codebases frequently contain three implementations of the same helper, one of which is good.

**Extract the shape, parameterize the difference, and stop.** If the difference cannot be expressed as a couple of props or a snippet, it is not a variant, it is a different component.

**Count call sites before and after.** The measure of a good shared component is that call sites got shorter and clearer. If each call site now needs six props to say what four lines of markup used to say, the abstraction is not paying rent.

**A refactor nobody can review is a refactor nobody will trust.** Small batches, explicit differences, honest reporting on what was left alone.
