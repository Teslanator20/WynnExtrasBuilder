---
name: svelte-ui-craft
description: Improve the UX, UI, and ship-readiness of a Svelte/SvelteKit + TypeScript site while preserving its existing design language, and strip the visual and copy tells that make an interface read as AI-generated "slop". Use this whenever the user asks to improve, polish, refine, clean up, tighten, or "make nicer" any Svelte or SvelteKit interface, and also when they say a page feels off, generic, unfinished, templated, clunky, confusing, "vibe coded", or "like AI made it", when they want a site more user-friendly, more accessible, or more shippable, when they want interface copy rewritten or em dashes and AI-sounding text removed, or when building any new component or route inside an existing Svelte project. Trigger even when the request sounds small ("just fix this card") or when the user only describes a feeling rather than naming a concrete change.
---

# Svelte UI Craft

Make a Svelte/SvelteKit site easier to use and less generic, without redesigning it.

Three failure modes to prevent, in order of how much damage they do:

1. **Erasure.** The model quietly replaces the project's real design with the statistical average of every landing page it has seen.
2. **Over-editing.** Three files rewritten to fix one button.
3. **Polish without UX.** The page gets prettier and the user's path to the thing they came for gets no shorter. This is the most common outcome of "make it look better" requests and the least useful.

Two modes. Pick based on what was asked:

- **Audit.** The user wants to know what is wrong. Report findings, change nothing.
- **Improve.** The user wants it fixed. Audit first anyway, then apply surgical edits.

When it is ambiguous, audit and present findings, then ask which to apply. Showing the list first is almost always faster than a large diff the user has to unpick.

## Register for everything this skill writes

Any copy this skill produces or rewrites follows `references/copy-and-voice.md`. The short version, because it applies to the whole session and not just to the copy pass:

- **No em dashes in interface copy.** Reaching for one means the sentence carries two clauses, and a button label or error message should not. Split it or cut it. In long-form prose they are legitimate, but watch density.
- No "seamlessly", "effortlessly", "leverage", "unlock", "elevate", "robust", "simply", "delve".
- No tricolons ("Fast. Simple. Powerful."), no "not just X, but Y", no rhetorical question openers.
- Sentence case, active voice, specific over clever.

---

## Phase 0: derive the design contract (never skip)

Before looking for a single flaw, learn what the project already decided. Every later judgment depends on it. A gradient is a tell in a project that has no gradients and a house style in a project built on them.

Read, in this order:

1. `src/app.css`, `src/app.postcss`, `src/lib/styles/**`, `tailwind.config.*`, `uno.config.*`, `src/app.html`
2. `src/routes/+layout.svelte` and any `+layout.svelte` below it
3. Three to five of the most-used components in `src/lib/components/**`

Extract and write down:

| Axis | What to capture |
| --- | --- |
| Color | Every token actually in use, with its hex/oklch and its job (surface, raised surface, border, body text, muted text, accent, destructive) |
| Type | Font families, the real size steps in use, weights, line heights, letter-spacing |
| Space | The spacing scale (4px-based? 8px? irregular?) |
| Radius | Every distinct border-radius in the codebase |
| Elevation | How depth is expressed today: borders, shadows, or background shifts |
| Motion | Durations and easings already present |
| Density | Roomy marketing page, or dense app surface? |
| Voice | How the existing copy sounds, and whether it is consistent |

Write it to `DESIGN.md` at the repo root, or update it if it exists. This is the most valuable artifact the skill produces: it survives the session, anchors every future edit, and lets the user correct the contract directly instead of correcting your diffs.

**The binding rule, which overrides everything else in this skill:**

> Do not introduce a color, font, radius, shadow, or spacing value that is not already in the contract. If a fix seems to require a new token, that is a finding to raise with the user, not a change to make. Adding one "small" new accent is exactly how a design gets replaced one commit at a time.

Improvements come from applying existing tokens more consistently and more deliberately, not from new ones. This is nearly always enough. A site with three greys used consistently reads as designed. A site with eleven greys reads as generated.

---

## Phase 1: audit

### Run the scanner

```bash
node <skill-path>/scripts/slop-scan.mjs <project-root>
```

Dependency-free, reads `src/**`, exits non-zero on any high-severity finding so it can gate CI. It flags the mechanical tells: gradient text, glow shadows, colored left borders, emoji as icons, em dashes and blacklisted vocabulary in copy, `<div on:click>`, `transition-all`, missing reduced-motion handling, and more, each as `file:line` with the matched source.

The scanner is a starting point, not a verdict. Regex cannot distinguish a brand decision from a default, and it cannot see a flow at all. Read every hit in context against `DESIGN.md` before believing it.

### Trace the flows

This is the part that matters most and the part a component-by-component review never does. Pick the two or three things people actually come to this site to do, and write out each one as a numbered sequence of what the user must click, type, read, decide, and wait for.

Then count the steps and ask which exist because someone needs them and which exist because they were easy to build. Full method in `references/ux-improvements.md`.

### Then read with your eyes

- **Hierarchy.** On each screen, what should the eye hit first? Does it? Logo, heading, and image all competing at the same weight is a reliable sign of an unreviewed page.
- **States.** For every data surface: are loading, empty, and error designed, or default? Missing empty states are the biggest single gap between "demo" and "shipped".
- **Copy.** Read it aloud. See `references/copy-and-voice.md`.
- **Rhythm.** Identical padding, identical radius, identical card heights everywhere is the machine signature.
- **Mobile.** Check real breakpoints down to 320px. Overflow at sizes nobody prompted for is a classic generated-code failure.

Consult `references/slop-tells.md` for the ranked catalog and what each tell means.

### Report

Group by severity. For each finding: **what**, **where** (`file:line`), **why it matters**, **the fix**. Order by impact per unit of effort, not by file. Keep it scannable enough that the user can say "do 1, 3, and 7."

Put anything needing a new token in its own "needs your call" section.

---

## Phase 2: improve

Work in this order. It is descending impact per line changed, and it deliberately puts UX ahead of appearance, because polishing a flow that should not exist is wasted work.

### 1. Flows and friction
Remove steps, fix defaults, prevent errors instead of reporting them, prefer undo over confirm, preserve state across navigation. See `references/ux-improvements.md`. Structural fixes change what needs polishing, so they come first.

### 2. Structure and hierarchy
Fix what the eye does before fixing how things look. One clear focal point per screen, built from the type scale that already exists. Most hierarchy problems are solved by removing emphasis from three things, not adding it to one.

### 3. States and feedback
Loading, empty, error, and partial on every async surface. Inline validation on every form. See `references/svelte-shipping.md`.

### 4. Copy
Rewrite interface copy per `references/copy-and-voice.md`. Cheapest real improvement available, and it removes the loudest tells at the same time.

### 5. Accessibility
Not a separate virtue. It is most of what "user friendly" concretely means. Keyboard reachable, visible `:focus-visible`, semantic elements, labelled controls, 44px minimum targets, contrast measured rather than eyeballed.

### 6. Craft details
Concentric radii, optical alignment, layered shadows, tabular numbers, balanced text wrap, interruptible transitions. See `references/craft-details.md`. Individually invisible, collectively the whole difference between "fine" and "made by someone who cared".

### 7. Motion
Only where it communicates state. Decoration is a tell. Always gate on `prefers-reduced-motion`.

### How to edit

- **Smallest diff that fixes the finding.** No reformatting, no reorganising imports, no improving while you are in there. Unrequested rewrites are the fastest way AI assistance loses a developer's trust.
- **Match the surrounding code.** The project's styling approach, its Svelte version's syntax (runes vs stores, check `package.json` and follow the file you are in), its naming, its conventions.
- **Preserve behavior.** UI and copy work must not change what anything does.
- **Batch by concern, not by file**, so each change is reviewable alone.
- **Say what you changed and why**, one line each. Say what you skipped too.

---

## Phase 3: verify

1. `npm run check` (or `svelte-check`) plus the project's lint and build, clean.
2. Re-run the scanner. Score should drop. Explain any hit you deliberately kept.
3. Tab through every changed surface. Focus visible, order sane, nothing reachable that should not be.
4. Walk the traced flows again and confirm the step count actually went down.
5. Check 320px and the widest breakpoint on changed pages.
6. Re-read `DESIGN.md` against the diff. Did a new token sneak in?
7. Grep the diff for `—`. Zero in interface copy.

If a browser tool is available, screenshot before and after. A picture catches what reading a diff will not.

---

## Reference files

Read the one you need when you need it. Do not load them all upfront.

- **`references/ux-improvements.md`.** Flow-level work: friction, steps, defaults, error prevention, undo, perceived speed, progressive disclosure, mobile ergonomics. Read during Phase 1 flow tracing and Phase 2 step 1.
- **`references/copy-and-voice.md`.** Em dash rule, vocabulary blacklist, sentence shapes to delete, microcopy per surface. Read whenever writing or rewriting any user-visible text.
- **`references/slop-tells.md`.** Ranked catalog of AI design tells, the Svelte/Tailwind form each takes, and the fix. Read during audit.
- **`references/craft-details.md`.** Specific polish techniques with code. Read during Phase 2 step 6.
- **`references/human-signals.md`.** What makes an interface read as made by a person: the signature element, deliberate variation, earned imperfection. Read when the complaint is "it feels like AI made it".
- **`references/svelte-shipping.md`.** SvelteKit production readiness: the four states, form actions, error boundaries, focus on navigation, SEO, performance. Read during Phase 2 step 3.

---

## Things worth remembering

**"Looks AI-generated" is a sameness complaint, not a quality complaint.** These pages are coherent and polished. That is the problem. The fix is a point of view, not more polish.

**Slop and friction have the same root cause and different fixes.** Both come from absence of decision. But removing a gradient does not shorten anyone's path to what they came for, so do the flow work too or the site is just a better-looking version of the same experience.

**One strong primitive, repeated, beats seven treatments.** Clean sites pick a single layout primitive and repeat it until it becomes the signature. Multiple card styles plus stat banners plus step sequences on one page is a model hedging across every pattern it knows.

**Spend boldness in one place.** Let one element carry the personality and keep everything around it quiet. If everything is expressive, nothing reads as a choice.

**The user's existing design wins every argument with this skill.** If `DESIGN.md` says the brand accent is a violet gradient, violet gradients are not a tell here. Flag the tension once, then follow the contract.
