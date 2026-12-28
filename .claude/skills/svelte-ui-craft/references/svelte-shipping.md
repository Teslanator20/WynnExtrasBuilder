# Shipping a SvelteKit app

The gap between "works on my machine" and "shippable" is almost entirely states nobody built, failures nobody handled, and users nobody accounted for.

**Check the Svelte version first** (`package.json`). Svelte 5 uses runes (`$state`, `$derived`, `$props`, `onclick`); Svelte 4 uses stores and `on:click`. Match the file you're editing. Never mix idioms in one component, and never migrate a file to runes as a side effect of a UI fix.

## Contents
- [The four states](#the-four-states)
- [Forms](#forms)
- [Errors](#errors)
- [Navigation and focus](#navigation-and-focus)
- [Accessibility](#accessibility)
- [Performance and layout stability](#performance-and-layout-stability)
- [Metadata](#metadata)
- [Pre-ship checklist](#pre-ship-checklist)

---

## The four states

Every surface that touches data needs all four designed. Most AI-built apps ship one.

**Loading.** Skeletons that match the real content's shape, not a spinner in the middle of an empty page. Skeletons preserve layout, so nothing jumps when data lands. Below ~300ms, show nothing at all. A flash of skeleton is worse than a brief pause.

**Empty.** The most-skipped and highest-value state. Say what belongs here and give one action to create it. This is your best onboarding surface and it's usually a grey "No data."

**Error.** What failed, whether it's the user's fault, and what to do now. Distinguish network failures (retry) from validation failures (fix input) from server failures (try later, and it's not your fault).

**Partial.** Real apps load some things before others. Decide what renders early rather than blocking the whole page on the slowest query. SvelteKit streams promises from `load` for exactly this.

```svelte
{#await data.items}
  <ItemSkeleton count={3} />
{:then items}
  {#if items.length === 0}
    <EmptyState
      title="No projects yet"
      body="Projects hold your builds and their settings."
      action="Create project"
    />
  {:else}
    {#each items as item (item.id)}<ItemRow {item} />{/each}
  {/if}
{:catch error}
  <ErrorState message={error.message} onRetry={() => invalidate('items')} />
{/await}
```

Always key `{#each}` blocks. Unkeyed lists reuse DOM nodes wrongly on reorder and cause bugs that look like rendering glitches.

---

## Forms

**Use form actions with `use:enhance`.** You get working forms without JavaScript, and progressive enhancement on top, for almost no extra code. Client-only `fetch` handlers throw that away.

```svelte
<script lang="ts">
  import { enhance } from '$app/forms';
  let submitting = $state(false);
  let { form } = $props();
</script>

<form
  method="POST"
  use:enhance={() => {
    submitting = true;
    return async ({ update }) => { await update(); submitting = false; };
  }}
>
  <label for="name">Project name</label>
  <input id="name" name="name" value={form?.values?.name ?? ''}
         aria-invalid={form?.errors?.name ? 'true' : undefined}
         aria-describedby={form?.errors?.name ? 'name-error' : undefined} />
  {#if form?.errors?.name}
    <p id="name-error" role="alert">{form.errors.name}</p>
  {/if}

  <button disabled={submitting}>
    {submitting ? 'Creating…' : 'Create project'}
  </button>
</form>
```

The details that matter:

- **Every input has a real `<label>`** with `for`. Placeholder-as-label fails the moment someone types.
- **Preserve values on failed submit.** Losing a filled form is the worst thing a form can do.
- **Validate on blur, not on keystroke.** Errors appearing while someone is mid-word is hostile.
- **Disable the submit *and* change its label.** Disabled alone looks broken.
- **Errors go next to the field**, with `aria-describedby` and `role="alert"`.
- **Correct `type` and `autocomplete`**: this is most of mobile usability.

---

## Errors

- **`src/routes/+error.svelte`**: required. The default SvelteKit error page is developer-facing.
- **Per-section error boundaries** so one failed widget doesn't blank the page.
- **`handleError` in `hooks.client.ts` / `hooks.server.ts`** to log and to return a message safe to show.
- **Never leak stack traces or internal messages to the user.** Log the detail, show the recovery.

---

## Navigation and focus

Client-side routing breaks two things browsers normally handle. Both are invisible to sighted mouse users and severe for everyone else.

**Focus on navigation.** After a route change, focus moves nowhere. Keyboard users are stranded and screen readers announce nothing.

```svelte
<!-- +layout.svelte -->
<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  let main: HTMLElement;
  afterNavigate(() => main?.focus());
</script>

<a href="#main" class="skip-link">Skip to content</a>
<main id="main" bind:this={main} tabindex="-1">
  <slot />
</main>
```

**Announce the route.** A visually-hidden live region announcing the new page title.

**Scroll position.** SvelteKit restores it by default; verify it's right for modals and tab panels, where restoring is often wrong.

---

## Accessibility

Not a compliance chore. It's most of what "user friendly" concretely means.

- **Semantic elements.** `<button>` for actions, `<a>` for navigation. `<div on:click>` is not reachable by keyboard and not announced.
- **One `<h1>` per page**, no skipped levels. Headings are how screen reader users navigate.
- **`:focus-visible` on everything interactive.** Never remove an outline without replacing it.
- **Icon-only buttons need `aria-label`.**
- **`alt` on every image**: empty `alt=""` for decorative, which is a decision, not an omission.
- **Contrast: 4.5:1 body, 3:1 large text and UI boundaries.** Measure it. Generated dark themes routinely ship mid-grey body text that fails.
- **Never color alone.** Error states need an icon or text too.
- **Modals**: focus trapped, `Escape` closes, focus returns to the trigger.
- **`prefers-reduced-motion` respected** across the whole app.
- **Run `svelte-check`**: Svelte's compiler catches a genuinely useful subset of a11y problems at build time. Don't suppress its warnings to get a clean build.

---

## Performance and layout stability

- **`width` and `height` on every image**, or it reflows on load. Layout shift is the most-felt performance problem and the easiest to fix.
- **Reserve space for anything async**: that's what skeletons are for.
- **Self-host fonts** with `font-display: swap` and preload the ones used above the fold.
- **`loading="lazy"`** below the fold, never above it.
- **Prefer CSS over JS animation**, and animate only `transform` and `opacity`.
- **Check the bundle** before shipping. One carelessly imported icon library or date utility can dominate it.

---

## Metadata

Cheap, and consistently missing from generated sites:

- `<title>` unique per route, and a meta description
- Open Graph + Twitter card tags with a real OG image
- `lang` on `<html>`
- `theme-color`
- Favicon at multiple sizes
- Canonical URLs
- `robots.txt` and a sitemap

Put the shared ones in `+layout.svelte` and override per route with `<svelte:head>`.

---

## Pre-ship checklist

```
□ svelte-check clean, no suppressed a11y warnings
□ Build succeeds; bundle size checked
□ Every data surface: loading, empty, error, partial
□ Forms work with JS disabled
□ Full keyboard pass: everything reachable, focus always visible
□ Contrast measured on the real palette, both themes if applicable
□ 320px wide and 2560px wide, no overflow or overlap
□ prefers-reduced-motion respected
□ +error.svelte exists and is written for users
□ Meta tags and OG image on every route
□ No console errors or warnings on any main route
□ Throttled network: nothing looks broken while loading
```
