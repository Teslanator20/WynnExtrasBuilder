# Craft details

Great interfaces rarely come from one big move. They come from a stack of small decisions that each go unnoticed alone and compound into "this feels good". A reaction most people can't source to anything specific.

Apply these in the project's existing styling system. Tailwind project → Tailwind. Scoped `<style>` project → scoped `<style>`. Never introduce a second styling approach to implement a detail from this file.

## Contents
- [Radius](#radius)
- [Alignment](#alignment)
- [Depth](#depth)
- [Typography](#typography)
- [Motion](#motion)
- [Interactive states](#interactive-states)
- [Icons](#icons)
- [Spacing](#spacing)

---

## Radius

**Concentric radii.** Nested rounded elements need related radii, or the gap between them visibly tapers. This is the most common single cause of "something feels off but I can't say what."

```
outer radius = inner radius + padding
```

```svelte
<!-- container: 12px padding, 16px radius → inner should be 4px -->
<div class="rounded-2xl p-3">
  <img class="rounded" />   <!-- 4px, not 8px, not 16px -->
</div>
```

**Radius scales with size.** A 24px chip and a 400px modal should not share a radius. Small elements need small radii to avoid looking like pills; large surfaces need larger radii to avoid looking sharp.

**Pick two or three radii for the whole project** and put them in the contract. More than four distinct values is drift.

---

## Alignment

**Optical over geometric.** Perfect mathematical centering sometimes looks wrong, and when it does, the eye is right and the math is wrong.

The usual cases:
- **Icon + text in a button.** Reduce padding on the icon side by 1–2px. The icon's bounding box includes whitespace the text's doesn't.
- **Asymmetric icons.** A play triangle centered in a circle looks left-heavy. Nudge it right ~1px.
- **Text next to an avatar.** Cap-height alignment reads better than box alignment.

Fix inside the SVG when you can, so no consumer needs a compensating margin.

**Optical text alignment.** A large quotation mark or bullet at the start of a line should hang slightly into the margin so the *text* aligns with the column, not the punctuation.

---

## Depth

**Layer transparent shadows.** One shadow reads flat. Real depth comes from stacking, with tight shadows for contact and wide ones for ambient occlusion:

```css
box-shadow:
  0 1px 2px rgb(0 0 0 / 0.04),
  0 2px 8px rgb(0 0 0 / 0.06),
  0 8px 24px rgb(0 0 0 / 0.04);
```

Transparent shadows adapt to whatever is behind them. Solid borders don't. A `border: 1px solid #e5e5e5` that looks right on white looks like a drawn line on grey.

**Shadow instead of border** for raised surfaces. Borders sit *on* the element; shadows sit *under* it. Keep borders for things that genuinely divide, like table rules and section separators.

**Inset highlight** on raised surfaces catches light from above and is most of what makes a button look pressable:

```css
box-shadow:
  inset 0 1px 0 rgb(255 255 255 / 0.08),
  0 1px 2px rgb(0 0 0 / 0.1);
```

**Image outlines.** Photos on a light background need a hairline or their edges dissolve. Especially white-background product shots:

```css
outline: 1px solid rgb(0 0 0 / 0.08);
outline-offset: -1px;
```

`outline` rather than `border` keeps it out of the box model, so nothing shifts.

---

## Typography

**Balance headlines, pretty paragraphs.**

```css
h1, h2, h3 { text-wrap: balance; }  /* even line lengths, no orphan word */
p          { text-wrap: pretty; }   /* prevents single-word last lines */
```

`balance` is expensive on long text. Headings and short blocks only.

**Tabular numbers for anything that changes.** Timers, counters, prices, live stats. Without it every digit change nudges the layout:

```css
font-variant-numeric: tabular-nums;
```

**Negative tracking on large type.** Type set at display sizes looks loose at its default spacing. Roughly `-0.02em` at 48px+, more as it grows. Body text stays at default.

**Line height moves inversely to size.** ~1.6 for body, ~1.2 for headlines. A headline at 1.6 looks disconnected.

**Cap measure at 65–75 characters.** `max-w-prose` or an explicit `ch` width. Full-width paragraphs on a wide monitor are genuinely hard to read.

**Font smoothing**: only if the project already opts in; it's a per-project taste call, not a universal improvement.

---

## Motion

**Transitions for state, keyframes for sequences.** CSS transitions are interruptible; a hover that reverses mid-animation feels responsive. Keyframes run to completion and feel stuck when the user changes their mind. Use transitions for anything the user drives.

**Name the properties.** `transition-all` animates things you didn't intend. Including layout properties, which cause jank:

```css
/* no */  transition: all 200ms;
/* yes */ transition: opacity 150ms ease, transform 150ms ease;
```

**Duration by distance.** 100–150ms for small state changes (hover, focus), 200–300ms for elements entering or moving, 300–400ms for full-surface transitions. Anything above 400ms feels slow no matter how nice the easing.

**Ease out for entrances, ease in for exits.** Things arriving decelerate; things leaving accelerate away. `cubic-bezier(0.16, 1, 0.3, 1)` is a good general entrance curve.

**Stagger lists, don't animate them as a block.** ~30–50ms between items. More than about six items and the tail feels laggy. Animate the first few and let the rest appear.

**Exits are smaller and faster than entrances.** An element entering can travel 8px; leaving, 4px, in about two-thirds the time. Nobody wants to wait for something they dismissed.

**Never animate on high-frequency interactions.** A flourish on a button pressed forty times an hour becomes friction. The attention cost repeats.

**Motion is never the only signal.** Every animated state change also needs a static cue (color, icon, label) or it's invisible to anyone with reduced motion enabled.

**Always:**

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

## Interactive states

Every interactive element needs all five: rest, hover, focus-visible, active, disabled. Missing states are the fastest way an interface feels unfinished.

```svelte
<button
  class="rounded-lg px-4 py-2 transition-colors duration-150
         bg-accent text-on-accent
         hover:bg-accent-hover
         focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent
         active:scale-[0.98]
         disabled:opacity-50 disabled:cursor-not-allowed"
>
```

- `:focus-visible`, not `:focus`: keyboard users get the ring, mouse users don't.
- **Never `outline: none`** without a replacement. It is the single most damaging one-line accessibility regression.
- **Active state should be felt, not watched.** `scale(0.98)` at 50ms.
- **Disabled needs a reason.** Opacity says "no"; a tooltip or inline note says why.
- **Hit targets ≥44×44px**, even when the visual is smaller. Pad the element or use a pseudo-element.

---

## Icons

- **One set, one stroke weight, per surface.** Mixing Lucide and Heroicons on one page is visible even to people who couldn't name why.
- **Stroke weight tracks the text it sits beside.** ~1.5px next to regular (400), ~2px next to semibold (600).
- **`currentColor`, always.** Icons inherit state from CSS color and opacity, never from swapped assets.
- **Outline is the default; filled marks the active state.** A consistent convention people learn in seconds.
- **Optically size to the text**, not mathematically. A 16px icon next to 16px text usually looks small; 18–20px often reads as matched.

---

## Spacing

**Proximity encodes relationship.** Space between related items must be visibly smaller than space between groups. When those are equal, the eye has to parse structure it should have absorbed. This is the highest-leverage spacing rule and the most frequently violated.

**One scale, used consistently.** 4px-based is standard. Arbitrary values (`mt-[13px]`) are drift unless there's an optical reason worth writing in a comment.

**Vertical rhythm follows the type scale.** Space below a heading should relate to its size, not be a fixed value used everywhere.

**Density is a decision.** Marketing pages breathe; dashboards pack. Pick per surface and hold it. A dashboard with landing-page padding wastes the screen and forces scrolling for data meant to be seen at once.
