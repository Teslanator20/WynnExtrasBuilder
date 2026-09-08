# SvelteKit dedup pass (code-enhancer-svelte, Batch 4)

Ran as part of the combined svelte-ui-craft + code-enhancer-svelte pass (see
`/home/pat/.claude/plans/apply-across-the-entire-velvet-pearl.md`). Batches 1-3
(accessibility, motion/copy, gradients/`!important`) already landed. This batch
covers dedup extraction, scoped to `sveltekit/src/lib/components/**`,
`sveltekit/src/routes/**`, and the shared `lib/{utils,stores,actions}` layer.

**`sveltekit/src/lib/calc/**` is explicitly out of scope** — it's the
WynnBuilder-formula-matched engine (damage.ts, solverEngine.ts, encoding.ts,
atreeEffects.ts, gameRules.ts, comboDamage.ts, manaSimulation.ts,
wynntilsEncoding.ts). The scanner's 122/36/21/32/12/8/13/10/9/4/11-block
clusters and most of the "duplicate definitions" list concentrated there are
**reported only, per user decision** — not touched. Merging formula code that
matches a reference implementation line-for-line is a correctness risk, not a
quality win.

`dupe-scan.mjs` before/after (component/utility layer only, calc/ unchanged
either way): 29 high · 111 medium · 322 low, 287 clusters → **27 high · 111
medium · 320 low, 284 clusters**.

## Applied

| Item | What | Files |
|---|---|---|
| `timeAgo` | `BrowsePage.svelte` and `LibraryPage.svelte` had byte-identical implementations (ms-timestamp input, "just now/Xm/Xh/Xd ago"). Moved to `lib/utils/format.ts`, both call sites now import it. | `lib/utils/format.ts`, `BrowsePage.svelte`, `LibraryPage.svelte` |
| `toggleInSet` | 9 functions (`toggleExpand` ×2, `toggleFilterTag` ×2, `toggleFilterArchetype` ×2, `toggleLine` ×2, `toggleFolderCollapse`, `toggleRecipeFolderCollapse`, `toggleSelect`, `toggleGuild`, `toggleSelected`) across 7 files were the identical 5-line "toggle id membership in a `Set`, reassign" shape. New `lib/utils/set.ts` exports `toggleInSet<T>(set, item)`; all 9 call sites now one-line wrappers. | `lib/utils/set.ts` (new), `BrowsePage.svelte`, `LibraryPage.svelte`, `SpellDisplay.svelte`, `TwpPage.svelte`, `TwpHistoryChart.svelte`, `PlayerHistoryChart.svelte` |
| Modal close icon | The 18×18 close-X `<svg>` was byte-identical, duplicated twice within `Modal.svelte` itself (titled vs. untitled modal variants). Extracted to a local `{#snippet closeIcon()}`. | `lib/components/ui/Modal.svelte` |
| Navbar Discord/Download icons | Both icons were byte-identical, each duplicated twice within `Navbar.svelte` (desktop bar + mobile menu). Extracted to local `{#snippet discordIcon(size)}` / `{#snippet downloadIcon(size)}`, parameterized on size since the two call sites use different pixel sizes. | `lib/components/layout/Navbar.svelte` |
| `SectionLabel` | The `text-[10px] uppercase tracking-wider text-text-dim mb-1` eyebrow-label div appeared 11 times across the solver panels with matching markup shape (plain text, optional `title`). New `lib/components/ui/SectionLabel.svelte` (`title?` prop + children snippet). | `lib/components/ui/SectionLabel.svelte` (new), `SolverConstraints.svelte`, `SolverBoosts.svelte` |

Verified after each change: `bun run check` stayed at 0 errors / 53
pre-existing warnings (unchanged from Batches 1-3), grepped for every removed
function name to confirm zero orphan references.

## Deliberately left alone (coincidental name, real behavior difference, or below the extraction bar)

- **`resetFilters`** (`BrowsePage.svelte`, `LibraryPage.svelte`, `AtlasPage.svelte`) — same name, different filter-state shapes per page (Atlas resets ~11 item/ingredient filter fields; Browse/Library reset a 3-4-field build filter set). Coincidental naming, not duplication — left separate.
- **`normalizeRarity`** (`lib/data/parser.ts` vs `LootrunPoolView.svelte`) — `parser.ts`'s version maps a tier string to the internal lowercase `Rarity` type used by the data model; `LootrunPoolView.svelte`'s version maps a tier string to a Title-Case display label matched against `RARITY_ORDER` for sorting. Different domains (data model vs. display/sort), different output shape — left separate.
- **`formatNumber`** (`lib/utils/format.ts` vs `SolverResults.svelte`) — the shared version returns `n.toString()` below 1000 (no rounding, no separators); the solver's local version does `Math.round(n).toLocaleString()` below 1000 (comma-separated whole numbers), which matters for raw solver output. Genuine behavior difference — left separate, documented here so it doesn't look like an oversight.
- **`toggleBuildFolder`** (`LibraryPage.svelte`) — looks like the toggle family by name but operates on an array of folder ids via `favoritesStore.updateBuildMeta`, not a local `Set`. Different shape — left alone.
- **Range/drag-select helpers** (`TwpPage.svelte`'s `applyRange`/`handleRowMouseDown`, `LibraryPage.svelte`'s `deselect`/`startDragSelect`/`continueDragSelect`) — these also touch `selected`/`selectedIds` but with an explicit add/remove `mode` or bulk range, not a single-item toggle. Not the same shape as `toggleInSet` — left alone.
- **Eyebrow label class string outside solver/** — the same `text-[10px] uppercase tracking-wider text-text-dim` string appears a few more times elsewhere in the app (per the original slop-scan `allcaps-eyebrow` finding, 123 total instances of the broader all-caps-label convention), but only the solver panels had it as an *identical, markup-free* 11-occurrence cluster in one domain worth a shared component. Elsewhere the surrounding markup differs enough (icons, different tag, mixed with other labels) that forcing them through `SectionLabel` would just be indirection — left as-is.
- **`lib/calc/**` clusters** (all of them) — out of scope per user decision, see above. This includes the largest clusters the scanner found (122×~183-line, 36×~29-line, 21×~41-line, etc.) — these are shared shapes across `damage.ts`/`atreeEffects.ts`/`encoding.ts`/`solverEngine.ts` that mirror the WynnBuilder reference structure and were left untouched.
- **Hand-rolled loading/error triples in 8 components** (`ItemIcon`, `RaidPoolView`, `LootrunPoolView`, `GuildRaidLeaderboard`, `AspectsTab`, `ProfilePage`, `BrowsePage`, `gambits/+page.svelte`) — flagged by the scanner as a project-level pattern (same `loading`/`error`/`try-catch-finally` shape per call site). Not applied this pass: unifying this into a `.svelte.ts` rune-based async helper is a real, larger abstraction (would need to support both one-shot fetches and Svelte's `$effect`-driven reloads across noticeably different fetch shapes) and deserves its own reviewed pass rather than being bundled into this dedup batch. **Candidate for a follow-up.**
- **287 → 284 remaining clone clusters overall** (structurally-identical blocks with renamed identifiers, e.g. object-literal shapes, type unions, repeated markup skeletons) — the bulk of what's left is either in `calc/` (out of scope) or is "similar shape, different domain" (e.g. the ~53-line `{ value, label }` option-array literal cluster spans solver constraints, profile tabs, and atlas filters — each is a different, independently-evolving option list, not a shared abstraction candidate).

## Also noted, not part of this batch

- `nested-ternary` (54, mostly `calc/`), `boolean-param` (6), `console.log` (3, `solverEngine.ts`), `TODO` markers (2, `solverEngine.ts`), one commented-out line (`crafting.ts:338`) — all low-severity, all in or adjacent to out-of-scope `calc/` files. Left for a dedicated calc/-focused pass if the user wants one.
