# Ralph Sweep Changelog

Summary of all fixes and improvements made during the comprehensive site audit.

## Bug Fixes

### Skill Point Export to WynnBuilder (Critical)
- **File:** `src/calc/encoding.ts`
- Removed `Math.max(0, sp)` clamping in both binary (v12+) and legacy (v0-11) WynnBuilder hash decoders
- Previously, negative skill point values were silently clamped to 0 during decode, causing imported builds to lose negative SP data
- WynnBuilder reference allows the full signed range [-2048, 2047] — our decoder now matches

### Tooltip Transparency / See-Through Issue
- **Files:** `src/index.css`, `src/components/ui/Tooltip.tsx`, `src/components/crafter/CraftingPage.tsx`
- Made tooltip backgrounds fully opaque (was using `rgba(..., 0.95)` with `backdrop-filter: blur()` causing see-through appearance)
- Removed `backdrop-filter: blur(24px)` from Tooltip.tsx since tooltips are now fully opaque
- Dark mode: `--tooltip-bg: #080512`, `--color-tooltip-bg: #100020`
- Light mode: `--tooltip-bg: #FFFDF5`, `--color-tooltip-bg: #F5EDDA`
- Fixed CraftingPage ingredient tooltip to use opaque tooltip background instead of `glass-strong` class

### clearEquipment() Not Clearing Crafted Sources
- **File:** `src/store/buildStore.ts`
- `clearEquipment(slot)` was leaving orphaned crafted source data in state when clearing a slot
- Could cause incorrect hash encoding when sharing builds (stale crafted item data for empty slots)
- Now properly deletes `craftedSources[slot]` on clear, matching `setEquipment()` behavior

### clearAllEquipment() Not Resetting Ability Tree State
- **File:** `src/store/buildStore.ts`
- `clearAllEquipment()` was not resetting `activeAbilityNodes`, `atreeToggles`, `atreeSliders`, or `craftedSources`
- This caused stale ability tree toggles/sliders to persist after clearing all equipment, leading to incorrect damage calculations
- Now resets all associated state, matching `setClass()` behavior

### WPB Hash Aspect Tiers Not Padded
- **File:** `src/calc/encoding.ts`
- WPB format decoder was not padding `aspects` and `aspectTiers` arrays to length 5
- Could cause out-of-bounds access when accessing `aspectTiers[i]` for slots beyond the decoded array length
- Also truncates oversized arrays from malformed hashes to prevent downstream index errors

### Legacy Powder Tier Ignoring Beta T7
- **File:** `src/calc/encoding.ts`
- Legacy format (v0-11) powder decoder used hardcoded `pid % 6` for tier calculation
- This ignores T7 powders that exist in beta data, causing incorrect element/tier mapping for beta legacy hashes
- Now uses `isBeta ? 7 : 6` tiers per element, matching the binary format behavior

### Async Error Handling in SeqPage
- **File:** `src/components/seq/SeqPage.tsx`
- `handleSaveThread()` and `handleDelete()` had no try-catch around async Supabase calls
- If the API call failed, the modal could remain in a broken state with no error feedback
- Now wrapped in try-catch to prevent unhandled promise rejections

### Async Error Handling in SettingsModal
- **File:** `src/components/settings/SettingsModal.tsx`
- `handleLinkMinecraft()` had no try-catch around `syncMinecraftUsername()`
- If the API call failed, the input wouldn't clear but the user would get no error feedback
- Now wrapped in try-catch

### Async Error Handling in BrowsePage
- **File:** `src/components/library/BrowsePage.tsx`
- `handleDelist()` had no try-catch around `unpublishBuild()`
- Network failure could leave unhandled promise rejection and stale UI
- Now wrapped in try-catch

### MiscTab killedMobs Treats 0 as Falsy
- **File:** `src/components/profile/tabs/MiscTab.tsx`
- `g.killedMobs || sum` used `||` which treats `0` as falsy
- A brand-new player with 0 kills would unnecessarily sum from character data
- Changed to `??` (nullish coalescing) to only fall back when the value is missing

### GuildRaidLeaderboard Stale Closure in Guild Filter
- **File:** `src/components/leaderboard/GuildRaidLeaderboard.tsx`
- `handleFilterGuild` read stale `search` value from closure instead of using functional setter
- Rapid double-click on guild badge could fail to toggle correctly
- Changed to `setSearch(prev => prev === prefix ? '' : prefix)`

### Imported Build Skill Points Discarded (Critical)
- **Files:** `src/components/builder/BuildShareBar.tsx`, `src/components/builder/SkillPointPanel.tsx`
- Both `applyWBResult()` and `applyWPBResult()` ignored decoded skill points from the hash
- Instead of using the stored SP values, they always recalculated with `optimizeSkillPoints()`
- This meant importing a build with custom SP allocation (e.g., extra STR for damage) would lose those values and reset to minimum required
- Additionally, the auto-assign `useEffect` would overwrite imported SP on every equipment change — even during the import itself
- **Fix 1:** Import now preserves stored SP values when they exist; only falls back to optimizer when hash had all-zero SP
- **Fix 2:** Auto-assign now checks if current SP already meet minimum requirements — only recalculates when SP are insufficient, preserving manual edits and imported values
- Directly addresses the user-reported issues: "skill point assigner not working right" and "exporting to wynnbuilder especially with skill points"

### Equipment Slot Tooltip Clipping Off Viewport
- **File:** `src/components/builder/EquipmentSlot.tsx`
- Tooltip positioned at `rect.right + 10` with no viewport boundary check
- On narrow viewports, right-side equipment slots (ring, bracelet, necklace) would render the tooltip off-screen
- Now flips tooltip to left side of the slot when it would clip the right edge, and clamps vertically

### Compare Page Party Buffs Completely Non-Functional (Critical)
- **File:** `src/components/compare/ComparePage.tsx`
- Party buff toggles (Embold Cry, Vengeful Spirit, Fortitude, Eldritch Call, War Scream) used invented key names (`'EmboldCry'`, `'VengefulSpirit'`, etc.) instead of the WB canonical keys (`'Strength'`, `'Potion'`, `'Vulnerability'`)
- The damage calc engine only reads the canonical keys, so enabling any party buff on Compare page had **zero effect** on computed damage
- Additionally, Fortitude/VengefulSpirit used additive `+` instead of `Math.max()` semantics
- Now mirrors `SpellDisplay.tsx` logic exactly with correct key names and MAX semantics

### SpellDisplay Stats Stale After Data Source Toggle
- **File:** `src/components/builder/SpellDisplay.tsx`
- `mergeEquipmentStats` useMemo was missing `source` in its dependency array
- Switching between production and beta data sources would not recompute stats until another dependency changed
- Added `source` to the dependency array

### ItemSearch Timer Not Cleared on Unmount
- **File:** `src/components/builder/ItemSearch.tsx`
- `hideTimerRef` setTimeout (80ms) had no cleanup on component unmount
- Added useEffect cleanup to clear pending timer

### Equipped Slot Missing Keyboard Accessibility
- **File:** `src/components/builder/EquipmentSlot.tsx`
- Empty slots had `role="button"`, `tabIndex={0}`, and `onKeyDown` for keyboard access
- Equipped item slots had none — keyboard users could not interact with filled equipment slots
- Added `role="button"`, `tabIndex={0}`, and Enter key handler to equipped slot

### handleUnsave Missing Error Handling
- **File:** `src/components/library/BrowsePage.tsx`
- `handleUnsave()` had no try-catch around `decrementBuildSaves()` async call
- Network failure could leave unhandled promise rejection
- Now wrapped in try-catch (local unsave still succeeds even if server decrement fails)

### handleSave Missing Error Handling
- **File:** `src/components/library/BrowsePage.tsx`
- `handleSave()` had no try-catch around `incrementBuildSaves()` async call
- Network failure could leave unhandled promise rejection and prevent optimistic UI update
- Now wrapped in try-catch (local save still succeeds even if server increment fails)

### TomePanel useMemo Defeated by Array Reference
- **File:** `src/components/builder/TomePanel.tsx`
- `slotToTomeTypes(slot)` returns a new array each render, used directly in useMemo deps
- The useMemo for search results was effectively never caching — recomputed every render
- Wrapped `validTypes` in its own `useMemo(() => slotToTomeTypes(slot), [slot])`

### Loot Pool Race Conditions (Raid + Lootrun)
- **Files:** `src/components/lootpool/RaidPoolView.tsx`, `src/components/lootpool/LootrunPoolView.tsx`
- Rapid tab switching between raids/regions could display stale data from a slower earlier fetch
- Both used `useCallback` + `useEffect` with no cancellation mechanism
- Replaced with a single `useEffect` using `cancelled` flag pattern (matching `LootPoolPage.tsx`)
- Removed now-unused `useCallback` imports

### Ability Tree Nodes Missing Keyboard Accessibility
- **File:** `src/components/builder/AbilityTree.tsx`
- Tree node hitboxes had no `role`, `tabIndex`, or keyboard event handlers
- Keyboard users could not interact with the ability tree at all
- Added `role="button"`, `tabIndex`, `aria-label`, and Enter/Space key handlers

### Set Skill Bonuses Silently Dropped from Calculations (Critical)
- **File:** `src/calc/stats.ts`
- Set bonuses with skill-point keys (`strength`, `dexterity`, `intelligence`, `defense`, `agility`) were stored in `stats.identifications` but never applied to `stats.skillBonuses`
- This meant skill bonuses from **all sets** (Black, Morph, Tribal, Relic, Cosmic Foundations, Conquered Skies, etc.) were silently ignored in stat calculations
- The UI displayed these bonuses in `ItemSetBonuses.tsx`, but they had zero functional effect
- Now routes skill-type set bonuses to `stats.skillBonuses` where they are properly counted

### PowderSelector Tier Not Clamped on Source Change
- **File:** `src/components/builder/PowderSelector.tsx`
- `selectedTier` was initialized from `maxTiers` but never updated when `maxTiers` changed
- Switching from beta (7 tiers) to production (6 tiers) could leave an invisible tier 7 selected
- Added `useEffect` to clamp `selectedTier` when `maxTiers` decreases

### Custom Item Creator 0-Value Bug
- **File:** `src/components/custom/CustomPage.tsx`
- Identification min/max parsing used `parseInt(x) || fallback` which treats 0 as falsy
- A custom item with stats like min=5, max=0 would produce max=5 instead of max=0
- Now uses `isNaN()` check for proper 0 handling

### Binary Powder Decoder Infinite Loop on Truncated Hash (Critical)
- **File:** `src/calc/encoding.ts`
- `decodePowdersBinary()` used `while (true)` with the only exit being a `NEW_ITEM` terminator bit pattern
- If a binary hash was truncated mid-powder data (no terminator), `BitCursor.read()` silently returns 0 for out-of-bounds bits
- The 0-values cause the loop to repeatedly take the REPEAT branch, infinitely pushing powder copies — **hanging the browser tab**
- Added `cursor.remaining > 0` guard to the while loop, and an early return if insufficient bits for the first powder

### Crafted Armor Health Using Low-Effectiveness Roll
- **File:** `src/calc/crafting.ts`
- `craftedResultToItem()` set armor `health` to `result.hpLow` (minimum effectiveness roll) instead of `result.hp` (maximum effectiveness)
- Weapons correctly used `result.nDam` (high effectiveness) for damage values, but armor was inconsistently using the low roll
- This caused crafted armor pieces to show lower HP and EHP than they should in the builder
- Changed to `result.hp` for consistency with weapon handling

### Compare Page Input/URL Desync
- **File:** `src/components/compare/ComparePage.tsx`
- Input fields were initialized from URL params but not synced on browser back/forward navigation
- Using back button would show stale input values while the URL had different hashes
- Added useEffect sync to keep inputs in sync with URL search params

### Ability Tree Connector Highlights Lagging One Toggle Behind
- **File:** `src/components/builder/AbilityTree.tsx`
- `computeHighlights()` mutated the memoized connector Map inside a `useEffect` (runs after render)
- Since the mutation didn't trigger a re-render, the DOM showed highlight data from the *previous* toggle — highlights were always one step behind
- Moved `computeHighlights()` into the `useMemo` that builds the connector map, computing highlights synchronously during render
- Added `activeIds` to the useMemo dependency array

### AspectPanel Search Focus Timer Not Cleaned Up
- **File:** `src/components/builder/AspectPanel.tsx`
- `setTimeout` for auto-focusing the search input had no cleanup on unmount
- If the component unmounted within 50ms of opening search, the callback would fire on a detached ref
- Added cleanup return to clear the timeout

### Favorites Sync Can Exceed 200-Build Limit
- **File:** `src/store/favoritesStore.ts`
- `syncFromSupabase()` merged local and remote builds with no cap: `[...local, ...remote.filter(notLocal)]`
- If local had 180 builds and remote had 180 different builds, the merged state would contain 360 builds — exceeding the 200 limit
- The `addBuild()` action enforced 200, but the sync path bypassed it entirely
- Added `.slice(0, 200)` to the merged builds array to enforce the limit during sync

### LandingPage Video Crossfade Timer Not Cleaned Up
- **File:** `src/components/landing/LandingPage.tsx`
- `SeamlessLoopVideo` component's crossfade `setTimeout` was not cleared on effect cleanup
- Navigating away from the landing page during a crossfade could fire state updates on an unmounted component
- Also, if the effect re-ran before the timer fired, the stale timer could cause a double state flip
- Now stores the timer ID and clears it in the cleanup return

### CraftingPage Level Range Not Resetting on Beta Toggle
- **File:** `src/components/crafter/CraftingPage.tsx`
- `craftMinLevel`/`craftMaxLevel` were initialized via `useState(isBeta ? 117 : 103)` — only runs once at mount
- Toggling beta mode after page load left the level range at production values (103–105), but beta recipes start at 113+
- Recipe picker would show "No recipes at this level" for all types after toggling to beta
- Added `useEffect` to reset level range when `isBeta` changes

## Visual / Theme Fixes

### Hardcoded Colors Replaced with Theme Variables
Multiple components had hardcoded gray colors (`#444`, `#555`, `#666`, `#777`, `#888`, `#888888`) that would break in light mode. Replaced with CSS variable references:

- **`src/components/builder/BuffsPanel.tsx`** — Disabled toggle text: `#666`/`#444` → `var(--color-text-muted)`/`var(--color-text-dim)`
- **`src/components/builder/AspectPanel.tsx`** — Unselected tier button text: `#555` → `var(--color-text-dim)`
- **`src/components/builder/ItemTooltip.tsx`** — Neutral spell cost delta: `#888888` → `var(--color-text-muted)`
- **`src/components/compare/ComparePage.tsx`** — Zero-diff comparison values: `#888888` → `var(--color-text-muted)`
- **`src/components/custom/CustomPage.tsx`** — Disabled element label: `#555` → `var(--color-text-dim)`
- **`src/components/profile/tabs/ProfsTab.tsx`** — Subtitle text: `#555555` → `text-text-dim` Tailwind class
- **`src/components/library/LibraryPage.tsx`** — Inactive archetype buttons: `#777` → `var(--color-text-dim)`, inactive folder buttons: `#777` → `var(--color-text-dim)`, publish archetype buttons: `#888` → `var(--color-text-dim)`

### Light Mode Color Overrides
Added 25+ light mode CSS overrides for Tailwind color classes used throughout the app. Previously many status/warning colors were invisible in light mode:

- **Amber:** `text-amber-300/90`, `text-amber-400`, `text-amber-400/60`, `text-amber-500`, `text-amber-500/50`, `bg-amber-500/10`, `bg-amber-500/15`, `bg-amber-500/20`, `border-amber-500/20`, `border-amber-500/30`, `border-amber-500/40`
- **Red:** `text-red-400/70`, `bg-red-500/10`, `bg-red-500/20`, `border-red-500/20`, `border-red-500/25`, `border-red-500/30`, `border-red-500/40`
- **Yellow:** `bg-yellow-500/10`, `bg-yellow-500/15`, `border-yellow-500/50`
- **Green:** `bg-green-500/10`, `border-green-500/20`
- **Blue:** `text-blue-400`
- **White borders:** `hover:border-white/[0.14]`

This fixes visibility of: WIP banner, Beta badge, skill point overflow warnings, import error messages, delete confirmation buttons, and status indicators in light mode.

## Resilience

### Error Boundary Added
- **Files:** `src/components/ui/ErrorBoundary.tsx` (new), `src/App.tsx`
- Added React error boundary wrapping all routes to prevent full-page white-screen crashes
- Shows a friendly "Something went wrong" message with a reload button
- Clears the URL hash on reload to prevent crash loops from malformed build hashes

## Audits Completed

### Damage Calculation Verification
- Compared all formulas in `src/calc/damage.ts` against WynnBuilder reference (`js/damage_calc.js`)
- **All formulas match exactly:** attack speed multipliers, skill point scaling, spell cost reduction, melee/spell damage pipelines, critical damage, powder specials, element conversions

### Skill Point Assigner
- Algorithm correctly handles crafted vs non-crafted item bonuses with self-boost exclusion
- Equip-order simulation with circular dependency detection works correctly
- `_maxPoints` unused is intentional (matches WB behavior: shows warning, doesn't force scaling)

### Security
- All `dangerouslySetInnerHTML` uses sanitized via DOMPurify (AbilityTree, RaidPoolView, AspectsTab)
- No raw HTML injection vectors — React auto-escapes JSX text nodes
- Supabase queries use parameterized inputs
- Hash decoder handles malformed input gracefully

### Store State Management
- Audited all Zustand stores (buildStore, dataStore, favoritesStore)
- Fixed 2 state cleanup bugs in buildStore (clearEquipment, clearAllEquipment)
- Verified favorites sync, 200-build limit enforcement, and data source switching

## Files Changed

| File | Changes |
|------|---------|
| `src/calc/encoding.ts` | Remove SP clamping, pad WPB aspects/tiers, fix legacy beta powder tiers, truncate oversized arrays, fix powder decoder infinite loop on truncated hashes |
| `src/index.css` | Opaque tooltip backgrounds + 25+ light mode color overrides |
| `src/components/ui/Tooltip.tsx` | Remove backdrop-filter blur |
| `src/components/ui/ErrorBoundary.tsx` | New: React error boundary component |
| `src/App.tsx` | Wrap routes in ErrorBoundary |
| `src/store/buildStore.ts` | Fix clearEquipment/clearAllEquipment state cleanup |
| `src/components/crafter/CraftingPage.tsx` | Opaque ingredient tooltip, fix level range not resetting on beta toggle |
| `src/components/builder/BuffsPanel.tsx` | Theme-aware disabled toggle colors |
| `src/components/builder/ItemTooltip.tsx` | Theme-aware neutral delta color |
| `src/components/compare/ComparePage.tsx` | Theme-aware zero-diff color, sync inputs with URL on back/forward, fix party buff key names (were non-functional) |
| `src/components/custom/CustomPage.tsx` | Theme-aware disabled element color, fix 0-value identification parsing |
| `src/components/profile/tabs/ProfsTab.tsx` | Theme-aware subtitle text |
| `src/components/library/LibraryPage.tsx` | Theme-aware archetype/folder button colors |
| `src/components/seq/SeqPage.tsx` | Add try-catch to async handlers |
| `src/components/settings/SettingsModal.tsx` | Add try-catch to handleLinkMinecraft |
| `src/components/library/BrowsePage.tsx` | Add try-catch to handleDelist and handleUnsave |
| `src/components/profile/tabs/MiscTab.tsx` | Fix killedMobs `\|\|` → `??` for 0-safety |
| `src/components/leaderboard/GuildRaidLeaderboard.tsx` | Fix stale closure in handleFilterGuild |
| `src/components/builder/BuildShareBar.tsx` | Preserve imported skill points instead of recalculating |
| `src/components/builder/SkillPointPanel.tsx` | Smart auto-assign: only recalculate when current SP are insufficient |
| `src/components/builder/EquipmentSlot.tsx` | Fix tooltip clipping off viewport on right-side slots, add keyboard accessibility to equipped slots |
| `src/components/builder/SpellDisplay.tsx` | Add missing `source` dependency to stats useMemo |
| `src/components/builder/ItemSearch.tsx` | Add timer cleanup on unmount |
| `src/components/builder/TomePanel.tsx` | Fix useMemo cache defeat from new array reference |
| `src/calc/stats.ts` | Fix set skill bonuses being silently dropped from calculations |
| `src/components/builder/PowderSelector.tsx` | Clamp selectedTier when maxTiers changes |
| `src/components/builder/AbilityTree.tsx` | Add keyboard accessibility to tree nodes, fix connector highlights lagging one toggle behind |
| `src/components/builder/AspectPanel.tsx` | Theme-aware tier button color, add search focus timer cleanup |
| `src/components/lootpool/RaidPoolView.tsx` | Fix race condition on raid tab switch |
| `src/components/lootpool/LootrunPoolView.tsx` | Fix race condition on region tab switch |
| `src/calc/crafting.ts` | Fix crafted armor health using low-effectiveness roll instead of high |
| `src/store/favoritesStore.ts` | Cap merged builds at 200 during Supabase sync |
| `src/components/landing/LandingPage.tsx` | Fix video crossfade timer not cleaned up on unmount |
