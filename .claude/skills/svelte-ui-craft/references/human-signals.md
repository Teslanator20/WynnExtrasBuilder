# Human signals

Read this when the complaint is "it looks AI-generated" rather than "this button is broken."

The tells in `slop-tells.md` are symptoms. The disease is *absence of decision*. An AI-built page is what you get when every axis is left at its default: it is coherent, competent, and indistinguishable. A handmade page has fingerprints. Places where someone chose something that a statistical average would not have produced, and committed to it.

You cannot fix this by adding polish. Polish is what slop already has.

---

## The core move: spend boldness in one place

Pick **one** element that carries the page's personality and make it genuinely distinctive. Then make everything around it quiet and disciplined.

Not: seven expressive components. Not: a bold color *and* an unusual type pairing *and* a scroll animation *and* an asymmetric grid. When everything is loud, nothing reads as a choice. It reads as a model hedging across every pattern it knows.

The signature can be almost anything, as long as it comes from the subject rather than from a catalog of nice-looking effects:

- A type treatment used only in the hero
- A single unexpected accent color, used three times on the whole site
- A layout primitive that repeats and becomes the site's shape
- One interaction that does something specific to this product
- An illustration or diagram made for this page and no other

**Derive it from the subject.** A Minecraft mod site, a Swiss legal-tech tool, and a recipe app should not converge. Their materials, vocabulary, and artifacts differ, and that difference is where distinctiveness is free. If the signature would work equally well on a different product, it isn't a signature.

Chanel's rule adapts directly: before shipping, look at the page and remove one thing.

---

## Copy is half of it

Text gives a page away as fast as CSS, and it is the cheaper thing to fix. This has its own reference: `copy-and-voice.md`. Read it before writing any user-visible string.

The one-line version: specific beats clever, always. "Loads in under 200ms" beats "blazingly fast" because it requires knowing something, and knowing something is exactly what a model averaging the internet cannot fake.

## Deliberate variation

Machine output is uniform because uniformity is the safe average. Human output varies because different content has different needs.

- **Sections don't all get the same padding.** The dense one is dense because it's dense.
- **Cards aren't all the same height.** Forced equal heights create dead space; that dead space is a tell.
- **Not every list is a grid.** Some things are a table. Some are prose. Some are one sentence.
- **Not every heading needs an eyebrow, an icon, and a subhead.**

The rule: **variation must track meaning.** Random asymmetry is noise, and reads as broken rather than designed. If a section is wider, it should be wider *because its content needs the room*.

---

## Earned imperfection

Handmade things have small irregularities that come from care, not carelessness:

- A hand-nudged optical alignment that the math didn't produce
- A one-off spacing value with a comment explaining what it fixes
- A component that breaks the pattern because its content genuinely doesn't fit
- A joke in an empty state that only makes sense in this product

Each of these is evidence that someone looked. That's the whole signal.

Do **not** manufacture this. Deliberately introducing sloppiness to look human produces something worse than slop: it produces sloppiness. The irregularities that read as human are the ones that solve a real problem.

---

## Palette and type, when you actually get to choose

Only applies when creating something new. **If the project has a palette and type system, that is the contract. Follow it.**

Where you do choose: the current AI default cluster is (1) warm cream near `#F4F1EA` with a high-contrast serif and a terracotta accent near `#D97757`, (2) near-black with a single acid-green or vermilion accent, (3) dark mode with lavender-purple. All three are legitimate for some brief. None of them is a choice, because they show up regardless of subject.

For type, the default is Inter, or Inter plus a serif italic on one hero word. Anything deliberate beats it. And pairing a display face with a *different* body face wakes a page up more than either choice alone.

---

## The self-check

Before shipping, ask honestly:

1. **Could this be another product's site with the logo swapped?** If yes, there's no point of view yet.
2. **What is the one thing someone would remember tomorrow?** If nothing, add a signature. If several things, remove some.
3. **Does the copy contain a fact only someone who built this would know?** If not, it was written by pattern-matching.
4. **Where did I make a choice a model wouldn't have made by default?** There should be at least one, and you should be able to defend it.
5. **Did I remove one accessory?**

Ship ugly-on-purpose over slop-by-accident. An opinionated page that some people dislike is more memorable than a competent page nobody registers at all.
