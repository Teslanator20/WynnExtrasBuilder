# The slop tells catalog

Ranked roughly by how reliably each one identifies a page as AI-generated. Sourced from Adrian Krebs' audit of 1,590 Show HN landing pages (22% triggered four or more tells, 32% triggered two or three, 46% were clean) plus Reddit-mined community reports of what people actually name when they say a site looks AI-built.

**Before applying any of this: none of these are sins in isolation.** They are defaults. The question for each is never "is this bad" but "was this chosen." A tell that appears in `DESIGN.md` as a deliberate brand decision is not a tell in this project. Flag it once, then leave it alone.

## Contents
- [Tier 1: near-certain tells](#tier-1-near-certain-tells)
- [Tier 2: strong tells](#tier-2-strong-tells)
- [Tier 3: contributing tells](#tier-3-contributing-tells)
- [Copy tells](#copy-tells)
- [Code-level tells](#code-level-tells)

---

## Tier 1: near-certain tells

### Colored left border on cards
A 3–4px colored stripe on the left or top edge of a card or callout, usually purple, blue, or a gradient. The most specific item on the list. Designers describe it as about as reliable an indicator as the em-dash is in generated text.

```svelte
<!-- tell -->
<div class="border-l-4 border-purple-500 bg-slate-800 p-4">

<!-- fix: express the category through a label, an icon, or the surface itself -->
<div class="bg-surface-raised p-4 rounded-lg">
  <span class="text-muted text-sm">Note</span>
```

### Gradient text on a heading
`bg-gradient-to-r` + `bg-clip-text` + `text-transparent`. Once ubiquitous, now purely a timestamp.

```svelte
<!-- tell -->
<h1 class="bg-gradient-to-r from-purple-400 to-pink-600 bg-clip-text text-transparent">

<!-- fix: carry emphasis with weight, size, or a solid accent already in the contract -->
<h1 class="text-5xl font-semibold tracking-tight text-fg">
```

### "VibeCode purple"
The specific lavender-violet band around `#8B5CF6` / `#A78BFA` that leaks out of nearly every text-to-UI prompt. Also `violet-500`, `indigo-500`, `fuchsia-500` used as the primary accent. If the project's accent is purple *by decision*, keep it. But check whether it was ever actually decided.

### Unprompted neon glow
Large colored `box-shadow` with no offset, used as ambient decoration:

```css
/* tell */
box-shadow: 0 0 60px rgba(139, 92, 246, 0.5);
```
Glow implies light emission. Unless something is meant to be emitting light, it's decoration pretending to be depth. Use a layered neutral shadow instead. See `craft-details.md`.

### Emoji as interface icons
🚀 ⚡ ✨ 🎯 in nav items, buttons, feature cards, or section headers. Emoji render differently per platform, don't inherit `currentColor`, can't take hover states, and read as a placeholder that never got replaced. Use a real icon set (one set, one stroke weight) or no icon.

---

## Tier 2: strong tells

### Permanent dark theme with mid-grey body text
The most common single tell at 34% of audited pages. Dark itself is fine; the specific default is `#0a0a0a`-ish background, `#a1a1aa`-ish body text, and all-caps section labels. Two problems: it appears regardless of subject, and the body contrast frequently fails WCAG AA. Measure it.

### Gradient backgrounds everywhere
27% of audited pages. Full-bleed gradient hero, gradient section dividers, gradient buttons, gradient cards. One deliberate gradient is a choice; gradients as the default surface treatment is a default.

### Icon-card feature grid
22% of audited pages. Three or four identical cards, each with an icon on top, a bold three-word heading, and two lines of body text. The most-generated component on the internet. Ask whether these items are genuinely parallel. They usually aren't, and the grid is flattening real differences to fit the shape.

### Badge above the hero H1
A small pill ("✨ Now in beta", "🚀 v2.0 is here") sitting directly above a centered headline. Structural filler.

### Centered hero in a generic sans
Centered headline, centered subhead, two centered buttons, all in Inter. Not wrong; just the shape produced when no one specified a shape. Left-aligned copy is easier to read at length and instantly less templated.

### Inter (and the usual pairings)
Inter is an excellent typeface that has become the Helvetica of the LLM era. The related tells: Space Grotesk + Instrument Serif, Geist everywhere, and serif-italic on exactly one word of an otherwise-Inter headline. **If the project already uses Inter, that is the contract. Leave it.** This tell applies when choosing type, not when auditing type that's already chosen.

### Glassmorphism
`backdrop-blur` + `bg-white/10` + `border-white/20`. Peaked in 2022, has been the model default since.

### Uniform geometry
Identical padding, identical radius, identical card heights, identical section rhythm across the entire page. Genuine design has variation that tracks meaning: a primary card is denser or roomier than a secondary one *because* it matters more.

---

## Tier 3: contributing tells

- **Numbered `01 / 02 / 03` markers** on content that isn't a sequence. Numbering is a claim that order matters. Only valid if it does.
- **Stat banner rows**: three or four big numbers with small labels. Almost always unsourced and rounded to look impressive.
- **All-caps tracked-out eyebrow labels** above every section.
- **Icons with mismatched stroke weights**, or icons from two different sets on one surface.
- **`transition-all`**: animates properties you didn't intend, including layout, and is a reliable sign nobody chose what should move.
- **Default shadcn/ui tokens, unmodified.** The library is built to be copy-pasted by agents, which is why its defaults converge everywhere. Using it is fine; using it untouched is the tell. Adjust the color tokens, radius scale, and shadow depths.
- **A `<section>` for every idea**, at identical vertical padding, scrolling forever.

---

## Copy tells

Text gives a page away as fast as CSS does, and unlike CSS, people read it consciously. The full catalog lives in `copy-and-voice.md`: em dashes in interface copy, the vocabulary blacklist, tricolons, "not just X but Y", apologetic errors, bare empty states.

The three fastest checks: search the codebase for `\u2014`, for "seamlessly", and for "Are you sure?". Each one reliably leads somewhere worth fixing.

## Code-level tells

These signal an unreviewed build, and they're also real bugs:

- `<div on:click>` instead of `<button>`: unreachable by keyboard, invisible to screen readers
- Icon-only buttons with no `aria-label`
- No `:focus-visible` styling anywhere in the codebase
- No `@media (prefers-reduced-motion: reduce)` block despite animation
- Images with no `width`/`height` and no `alt`
- Missing `+error.svelte`
- Forms that don't work without JavaScript in a framework that gives you that for free
- Every heading a `<div class="text-2xl font-bold">`
- `!important` scattered through to win specificity fights
- Hardcoded hex values inline instead of the token that already exists

---

## Using this catalog

Count the tells that fire on the target page.

- **0–1**: clean. Focus the audit on craft and shipping readiness instead.
- **2–3**: mild. Fix the tier 1 hits and move on.
- **4+**: heavy. Worth a structured pass, but still make surgical edits, not a rewrite.

Then stop counting and look at the page. The tells are proxies for a feeling, and the feeling is what actually matters to whoever visits the site.
