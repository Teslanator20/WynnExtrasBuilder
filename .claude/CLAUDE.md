# WynnPalace - Developer Guide

Modern Wynncraft character builder. Fully client-side React app with PurpleUI design language.

## Stack

| Tech | Version | Purpose |
|------|---------|---------|
| React | 19 | UI framework |
| TypeScript | 5.9 | Type safety (`erasableSyntaxOnly` - no enums/decorators) |
| Vite | 7 | Build tool, dev server |
| Tailwind CSS | v4 | Utility styling (via `@tailwindcss/vite` plugin) |
| Zustand | 5 | State management (2 stores) |
| Framer Motion | 12 | Animations |
| idb | 8 | IndexedDB caching (1hr TTL) |
| react-router-dom | 7 | Client routing |

## Commands

```bash
npm run dev      # Dev server on port 5957
npm run build    # tsc -b && vite build
npm run lint     # eslint
npm run preview  # Preview production build
```

## Architecture

### Routes

| Path | Component | Purpose |
|------|-----------|---------|
| `/` | `LandingPage` | Hero + features + stats |
| `/builder` | `BuilderPage` | Main character builder |
| `/library` | `LibraryPage` | User's saved builds, items, recipes |
| `/browse` | `BrowsePage` | Browse published community builds |
| `/crafter` | `CraftingPage` | Crafting simulator (ingredients + tiers) |
| `/atlas` | `AtlasPage` | Full item database with filters |
| `/custom` | `CustomPage` | Custom item creator |
| `/profile` | `ProfilePage` | Player profile lookup (Wynncraft API) |
| `/lootpool` | `LootPoolPage` | Weekly raid aspect + lootrun item pools |
| `/gambits` | `GambitsPage` | Active gambits from WynnExtras API |
| `/login` | `LoginPage` | Google OAuth sign-in (Supabase) |

### State Management

**`buildStore.ts`** - Current character build:
- `level` (1-106, default 106), `classType`, `equipment` (9 slots), `powders`, `skillPoints` (5 elements, 0-150 each), `tomes` (14 slots)
- `aspects: (string | null)[]`, `aspectTiers: number[]` — up to 5 per class, tier 0-3
- `activeAbilityNodes: number[]`, `atreeToggles: Record<string, boolean>`, `atreeSliders: Record<string, number>` — ability tree state fed into damage calc
- `craftedSources: Partial<Record<EquipmentSlot, CraftedSourceData>>` — for WB binary re-encoding of crafted items
- `savedCraftedItems: Item[]`, `favoritedCraftedItemNames: string[]` — persisted crafted items
- Buff toggles: `radianceEnabled`, `divineHonorEnabled`, `warScreamEnabled`, `emboldCryEnabled`, `vengefulSpiritEnabled`, `fortitudeEnabled`, `eldritchCallEnabled` — Major IDs + party buffs
- `buildName: string`, `customBuildName: string | null`, `isFavorited: boolean`
- Key helpers: `classToWeaponType()`, `slotToItemType()`, `getEquippedItems()`, `getTotalSkillReqs()`, `resetBuild()`

**`dataStore.ts`** - Loaded game data:
- `items` (+ indexed by name/id/type), `tomes`, `aspects`, `atreeData`
- Queries: `searchItems(query, type?)` (max 100), `searchTomes()`, `getAspectsForClass()`
- **Known bug:** `sets` field referenced by `ItemSetBonuses.tsx` but not in store or loaded by `useLoadData`

**`profileStore.ts`** - Auth + user profile (persists to localStorage `wynnextras-profile`):
- `userId`, `username`, `avatarUrl`, `isLoggedIn`, `minecraftUsername`, `libraryPublic`, `shareAspects`
- `setFromSession(session)` — populates from Supabase session + fetches profiles row; creates row if missing
- `syncMinecraftUsername(mc)` — writes to localStorage and `profiles` table
- `setLibraryPublic(v)`, `setShareAspects(v)` — sync to Supabase

**`favoritesStore.ts`** - Saved builds/items/recipes (persists to localStorage `wynnextras-favorites`):
- `builds: FavoritedBuild[]`, `items: FavoritedItem[]`, `recipes: FavoritedRecipe[]`, `recentBuilds: RecentBuild[]` (max 15)
- `syncing: boolean`
- Build ops: `addBuild()`, `removeBuild()`, `renameBuild()`, `updateBuildMeta()`, `hasBuild()`
- Item ops: `toggleItem()`, `removeItem()`, `renameItem()`, `hasItem()`
- Recipe ops: `toggleRecipe()`, `renameRecipe()`, `hasRecipe()`
- `syncFromSupabase(userId)` — fetches all 3 tables, merges with local (union, no deletions of local-only data)
- Write-through to Supabase on every add/remove when `isLoggedIn`

### Data Flow

```
public/data/*.json → fetchData() (IDB cache) → parser.ts → Zustand stores
                     src/data/loader.ts          src/data/parser.ts
```

`useLoadData.ts` hook loads items, tomes, aspects, and atree in parallel on app startup. Tomes/aspects/atree failures are silently caught.

### Calc Engine

| File | Purpose |
|------|---------|
| `calc/damage.ts` | Melee + spell damage (exact WynnBuilder port). `skillPointsToPercentage(skp)` with r=0.9908. Attack speed multipliers: [0.51, 0.83, 1.5, 2.05, 2.5, 3.1, 4.3] |
| `calc/stats.ts` | `mergeEquipmentStats()` - health, defense, IDs, powder bonuses. `getBaseHealth(level)` formula |
| `calc/encoding.ts` | Own Base64 format + WynnBuilder import (v3-v12+ binary & legacy) |
| `calc/skillpoints.ts` | Greedy skillpoint optimizer + requirement validator |
| `calc/atreeEffects.ts` | `applyAtreeEffects(classType, activeNodes, preScaleStats, toggles, sliders)` → `{ damMult, defMult, extraIdentifications }`. Integrates ability tree nodes into damage/defense/stat calc. |
| `calc/aspectScoring.ts` | Aspect tier scoring — `calculateAspectScore(rarity, amount)`, `calculatePoolScore(aspects, playerAspects)`, `getTierInfo(rarity, amount)`, `getNextWeeklyResetMs()`, `formatCountdown(ms)` |
| `calc/crafting.ts` | Crafting simulation — ingredient selection, tier math, stat calculation |

**WynnBuilder Base64 alphabet:** `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-`
**Our Base64 alphabet:** `ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_`

### PurpleUI Design

- Dark background: `#0A0A0F` (bg-base), `#12081F` (bg-deep)
- Glow colors: purple `#B026FF`, magenta `#FF00FF`, pink `#FFA8FD`
- Glass effects: `.glass` (5% white bg + 20px blur), `.glass-light`, `.glass-strong`
- Animations: `animate-pulse-glow` (box-shadow pulse), `animate-float` (vertical float)
- All cards use `GlassCard` component

### Rarity Colors

| Rarity | Color | Hex |
|--------|-------|-----|
| Mythic | Purple | `#AA00AA` |
| Fabled | Red | `#FF5555` |
| Legendary | Cyan | `#55FFFF` |
| Rare | Pink | `#FF55FF` |
| Unique | Yellow | `#FFFF55` |
| Set | Green | `#55FF55` |
| Normal | White | `#FFFFFF` |
| Crafted | Gray | `#AAAAAA` |

## File Reference

### Components

```
src/components/
├── builder/           # 13 files - main builder UI
│   ├── BuilderPage.tsx       # Layout: class selector, 3-col grid, ability tree
│   ├── EquipmentGrid.tsx     # 9 equipment slots layout
│   ├── EquipmentSlot.tsx     # Individual slot card with rarity border
│   ├── ItemSearch.tsx        # Dropdown search, type-filtered, 100 max results
│   ├── SkillPointPanel.tsx   # 5 skill bars with slider + auto-assign
│   ├── StatDisplay.tsx       # HP, defenses, merged identifications
│   ├── SpellDisplay.tsx      # Melee + 4 class spells with damage breakdown
│   ├── PowderSelector.tsx    # Per-slot powder UI (element picker, tier 6 only)
│   ├── TomePanel.tsx         # 14 tome slots (weapon/armor/guild)
│   ├── AspectPanel.tsx       # 3 class-specific aspect slots
│   ├── ItemSetBonuses.tsx    # Active set bonus display
│   ├── BuildShareBar.tsx     # URL encode/decode + WynnBuilder import
│   └── AbilityTree.tsx       # Canvas-rendered tree with sprite atlas
│   ├── BuffsPanel.tsx        # Major ID + party buff toggles (Radiance, Divine Honor, War Scream, etc.)
│   ├── PowderSpecialsDisplay.tsx  # Active powder specials with damage calc
│   └── ItemTooltip.tsx       # Rich Minecraft-style item tooltip
├── ui/                # 10 reusable components
│   ├── GlassCard.tsx         # Glass container with optional glow
│   ├── PillButton.tsx        # primary/secondary/ghost variants
│   ├── Modal.tsx             # AnimatePresence overlay
│   ├── Badge.tsx             # Rarity-colored pill badges
│   ├── Dropdown.tsx          # Animated dropdown list
│   ├── GlowInput.tsx         # Purple-glow text input
│   ├── ProgressBar.tsx       # Glowing fill bar
│   ├── Tooltip.tsx           # Portal tooltip with directional arrow
│   ├── ClassIcon.tsx         # Class icon image (size prop in px, default 20). Images at /media/classes/
│   └── DarkSelect.tsx        # Custom dark-themed select dropdown
├── landing/LandingPage.tsx   # Hero, features, stats sections
├── layout/                   # Navbar.tsx, PageLayout.tsx (dark bg + glow arcs)
├── settings/SettingsModal.tsx  # Google account info, Minecraft linking, logout
├── library/
│   ├── LibraryPage.tsx       # User's saved builds/items/recipes
│   └── BrowsePage.tsx        # Community published builds browser
├── lootpool/
│   ├── LootPoolPage.tsx      # Tab container (raids / lootruns), linked player
│   ├── RaidPoolView.tsx      # Raid aspect pool with tier progress + scoring
│   └── LootrunPoolView.tsx   # Lootrun item pool by region
└── auth/LoginPage.tsx        # Google OAuth sign-in via Supabase
```

### Data

```
src/data/
├── items.ts          # Types: Item, Rarity, ClassType, Element, AttackSpeed, etc.
├── parser.ts         # parseItemsData(), parseTomesData(), parseAspectsData()
├── loader.ts         # fetchData() with IDB caching, clearCache()
├── useLoadData.ts    # React hook - loads all data on startup
├── powders.ts        # POWDER_DATA (5 elements x 6 tiers), POWDER_SPECIALS
├── tomes.ts          # TomeType (6), TomeSlot (14), TOME_SLOTS
├── aspects.ts        # Aspect types, ASPECT_SLOTS_PER_CLASS = 3
├── atree.ts          # AbilityNode interface
└── sets.ts           # SetBonus, ItemSet, getActiveSetBonuses()

public/data/
├── items.json        # 4231 items (main database)
├── tomes.json        # Tomes
├── aspects.json      # Aspects by class
├── atree.json        # Ability trees by class
├── sets.json         # Item sets (NOT loaded yet - bug)
├── ingreds.json      # Crafting ingredients (not integrated)
├── recipes.json      # Crafting recipes (not integrated)
├── clean.json        # Clean item data (not integrated)
├── dps_data.json     # DPS reference data (not integrated)
├── encoding_consts.json  # Encoding constants (not integrated)
└── majid.json        # Major IDs (not integrated)
```

### Theme

```
src/theme/
├── colors.ts    # RARITY_COLORS, element colors, bg/glow/text/border colors
├── glass.ts     # Tailwind class strings: panel, light, strong, nav
└── glow.ts      # CSS box-shadow values + Tailwind glow classes
```

### Utils

```
src/utils/
├── colors.ts    # getRarityColor(), getRarityBgClass(), getElementColor/Symbol()
└── format.ts    # formatNumber(), formatStat(), formatPercent(), formatRange()
```

### Hooks

```
src/hooks/
├── useTheme.ts          # { theme, toggle } — 'dark'|'light', persists to localStorage
└── useLinkedPlayer.ts   # { linked, link(name), unlink() } — Minecraft username linked for loot pool
                         # Stored in localStorage key 'wynnextras_linked_player'
```

### API Layer

```
src/api/
├── wynnApi.ts        # Wynncraft API. fetchPlayer(usernameOrUuid) → WynnPlayer
│                     # Interfaces: WynnCharacter, WynnRaids, WynnDungeons, WynnGuild, etc.
│                     # Dev: /wynncraft/v3 → proxy to api.wynncraft.com
│                     # Prod: /api/wynncraft/v3 → Vercel rewrite
└── wynnExtrasApi.ts  # WynnExtras API. Module-level cache (Map, survives remount).
                      # fetchGambits() | fetchRaidPool(raidType) | fetchLootrunPool(lootrunType)
                      # fetchPlayerAspects(uuid)
                      # Dev: /wynnextras → proxy to wynnextras.com
                      # Prod: /api/wynnextras → Vercel rewrite
```

### Supabase (`src/lib/supabase.ts`)

Auth: Google OAuth only. `supabase.auth.signInWithOAuth({ provider: 'google' })`.

**Tables:** `profiles`, `saved_builds`, `saved_items`, `saved_recipes`, `published_builds`. All have RLS.

**Helper functions:**
- `fetchProfile(userId)` / `upsertProfile(userId, patch)` → profiles row
- `fetchBuilds/Items/Recipes(userId)` / `upsertBuild/Item/Recipe(userId, data)` / `deleteBuild/Item/Recipe(...)`
- `fetchFavorites(userId)` — parallel fetch of all 3 tables
- `fetchPublishedBuilds(filter?)` → `PublishedBuild[]` (max 200, public read)
- `publishBuild(userId, authorName, build)` / `unpublishBuild(userId, buildId)`

**`PublishedBuild`** fields: `id`, `authorId`, `authorName`, `name`, `hash`, `classType`, `level`, `tags[]`, `description`, `archetypes`, `weaponName`, `upvotes`, `publishedAt`

### Deployment

**Vercel** (`vercel.json`):
- Build: `npm run build` → `dist/`
- API rewrites (production): `/api/wynncraft/:path*` → `https://api.wynncraft.com/:path*`, `/api/wynnextras/:path*` → `https://wynnextras.com/:path*`
- SPA fallback: `(.*)` → `/index.html`

**Vite** (`vite.config.ts`):
- Port: 5957
- Dev proxies: `/wynnextras` → `https://wynnextras.com`, `/wynncraft` → `https://api.wynncraft.com`
- Path alias: `@` → `/src`

## Key Patterns

### Equipment Slots
`helmet`, `chestplate`, `leggings`, `boots`, `weapon`, `ring1`, `ring2`, `bracelet`, `necklace`

### Weapon-Class Mapping
`spear`→warrior, `bow`→archer, `wand`→mage, `dagger`→assassin, `relik`→shaman

### Spell Definitions
5 classes x 4 spells each defined in `CLASS_SPELLS` (damage.ts):
- Warrior: Bash, Charge, Uppercut, War Scream
- Archer: Arrow Storm, Escape, Arrow Bomb, Arrow Shield
- Mage: Heal, Teleport, Meteor, Ice Snake
- Assassin: Spin Attack, Vanish, Multihit, Smoke Bomb
- Shaman: Totem, Haul, Aura, Uproot

### Item Search
Always use `dataStore.searchItems(query, type?)` - returns max 100 results, prefix-sorted by level. Don't filter the items array directly.

### Sending Data to Stores
```ts
// Build store
useBuildStore.getState().setEquipment('helmet', item)
useBuildStore.getState().setSkillPoint('strength', 50)

// Data store
useDataStore.getState().setItems(parsedItems)
```

## Workflows

### Adding a New Builder Feature
1. Check WynnBuilder's implementation for reference data format
2. Add types in `src/data/` if new data structures needed
3. Add parsing in `src/data/parser.ts` if new data source
4. Add store actions in `src/store/buildStore.ts`
5. Create component in `src/components/builder/`
6. Wire into `BuilderPage.tsx`

### Fixing Damage Calculations
1. Compare against WynnBuilder's `damage_calc.js` (reference: wynnbuilder.github.io repo)
2. Our port is in `src/calc/damage.ts`
3. Key formula: `skillPointsToPercentage(skp)` with r=0.9908
4. Attack speed multipliers: `[0.51, 0.83, 1.5, 2.05, 2.5, 3.1, 4.3]`
5. Element-to-skill mapping: earth→STR, thunder→DEX, water→INT, fire→DEF, air→AGI

### Adding WynnBuilder Data Support
1. JSON files already downloaded in `public/data/` (ingreds, recipes, clean, dps_data, encoding_consts, majid)
2. Add parser in `src/data/parser.ts`
3. Add types in `src/data/`
4. Load in `src/data/useLoadData.ts` via `fetchData()`
5. Index in `src/store/dataStore.ts`

### Updating UI Components
1. Follow PurpleUI: dark bg, `GlassCard` containers, purple glows
2. Reuse components from `src/components/ui/`
3. Colors from `src/theme/colors.ts`, glass from `glass.ts`, glow from `glow.ts`
4. Element colors defined in `index.css` `@theme` block and `src/theme/colors.ts`

## Known Bugs

1. **`sets` not in dataStore** - `ItemSetBonuses.tsx` reads `useDataStore(s => s.sets)` but `sets` is not in `DataState` interface, not loaded by `useLoadData`, and `sets.json` is never fetched
2. **Aspects not in buildStore** - `AspectPanel.tsx` uses local `useState`, so selected aspects aren't persisted to share URLs
3. **Powder always tier 6** - `PowderSelector.tsx` hardcodes `tier: 6` with no tier selection UI
4. **`loader.ts` `loadAllGameData()` unused** - exists but `useLoadData` calls `fetchData` directly

## Skills

Use these project skills whenever the task matches. Invoke with `/skill-name` or let Claude auto-select.

| Skill | When to Use |
|-------|-------------|
| `frontend-designer` | Any UI work: new components, styling, layout changes, design tweaks. Enforces PurpleUI design system |
| `damage-calc` | Modifying `src/calc/damage.ts`, `stats.ts`, spell costs, EHP, or any formula work |
| `data-pipeline` | Adding new JSON data sources, fixing parsers, modifying stores, integrating unused `public/data/` files |
| `wynnbuilder-reference` | Porting features from WynnBuilder, verifying calculation accuracy, encoding/decoding |

**Always use the relevant skill when working in its domain.** Multiple skills can apply to one task (e.g., adding a new stat display = `frontend-designer` + `damage-calc`).

## Agent & Parallelism Policy

- **Always use parallel subagents** when tasks are independent (e.g., researching multiple files, exploring different parts of the codebase simultaneously)
- **For multi-file changes**, research all affected files in parallel before making edits
- **For feature implementation**, explore existing patterns + reference code in parallel, then implement sequentially
- **Use the Explore agent** for broad codebase questions, use direct Glob/Grep for targeted lookups
- **Prefer parallel tool calls** whenever multiple reads, searches, or fetches don't depend on each other

## Rules

### DO
- Use `GlassCard` for all card containers
- Use Zustand stores for shared state (`buildStore` / `dataStore`)
- Search items via `dataStore.searchItems()`, not direct array filtering
- Keep damage calc in sync with WynnBuilder's formulas
- Match existing PurpleUI style (dark bg, glass, purple glows)
- Reuse existing UI components from `src/components/ui/`
- Use existing utils from `src/utils/` (formatNumber, getRarityColor, etc.)
- Use skills whenever the task falls in a skill's domain
- Parallelize independent research and file reads with subagents

### DON'T
- Don't mix in other design systems (Material, shadcn, etc.)
- Don't add Redux, Context, or other state management alongside Zustand
- Don't add server-side code - this is fully client-side
- Don't push to GitHub without asking
- Don't add dependencies without asking
- Don't add "Co-Authored-By" lines to git commits
- Don't claim features that don't exist (e.g. CR-hash export to in-game, direct WynnExtras mod integration from builder)

---

## Session Findings (2026-02-23)

### Supabase / Google Auth

- **`@supabase/supabase-js`** is installed. Client is at `src/lib/supabase.ts`.
- **Auth listener must live in `App.tsx` `useEffect`**, not at module level. Module-level `onAuthStateChange` fires before React mounts in production builds and misses the `INITIAL_SESSION` event.
- Handle all three events: `SIGNED_IN`, `TOKEN_REFRESHED`, `INITIAL_SESSION`. Also call `supabase.auth.getSession()` as a fallback on mount.
- **`INITIAL_SESSION`** fires when a listener is first registered and carries the current session (e.g. after OAuth redirect). Missing it = user appears logged in to Supabase but not to the UI.
- Navbar logged-in condition: check `isLoggedIn` alone, NOT `isLoggedIn && username`. Google OAuth sometimes doesn't return `full_name`, leaving `username` null. Always provide fallback: `username ?? 'Account'`.
- `profileStore.ts` has `setFromSession(session)`, `userId`, `avatarUrl`, `isLoggedIn`, `minecraftUsername`.
- OAuth redirect goes to `window.location.origin`. Hash `#access_token=...` is detected automatically by Supabase's `detectSessionInUrl`.

### Loot Pool — Performance & UX

- **Always mount both views** (`RaidPoolView`, `LootrunPoolView`) in `LootPoolPage.tsx`, toggled with `display: none/block`. Conditional rendering causes a loading flash every tab switch because component state is lost on unmount.
- **API cache** in `src/api/wynnExtrasApi.ts`: module-level `Map<string, Promise<unknown>>` caches the Promise itself (not just resolved value). Deduplicates in-flight requests; each endpoint fetched once per page session. On error the key is deleted so retries work.
  - Keys: `'gambits'`, `'raid-{raidType}'`, `'lootrun-{lootrunType}'`
- **No list item animations** — `motion.div` / `AnimatePresence` / staggered delays on loot/aspect lists make tab switching feel slow. Use plain `div` with a container-level opacity fade instead.

### Navbar — Download Button

- Always-rendered `motion.a` next to the WynnExtras logo (left side). Uses `animate={{ opacity, y, pointerEvents }}` — never unmounts, so no layout shift when it appears/hides.
- `IntersectionObserver` on `.hero-dl-badge` (class on the hero section badge element) drives visibility:
  - Non-landing pages: `showNavDownload = true` always
  - Landing page: hidden while badge on-screen, shown when scrolled off
  - `rootMargin: '-75px 0px 0px 0px'` triggers ~75px before badge exits viewport top
- Float-up animation: `y: 10 → 0`, ease `[0.22, 1, 0.36, 1]`, duration 0.3s.

### Hero Video — Text Readability

- Two videos (dark + light) fade on theme switch. Bright video frames make white subtitle text hard to read.
- `.hero-subtitle` in `src/index.css` uses a zero-offset text-shadow halo (not directional):
  - Dark mode: `0 0 30px rgba(0,0,0,1), 0 0 12px rgba(0,0,0,1), 0 2px 4px rgba(0,0,0,0.9)`
  - Light mode: same with `rgba(255,250,225,1)` warm-white
- `.hero-headline` has `text-shadow: none` — large bold text is readable without it; shadows look heavy at that scale.
- `hero-gradient-v` dark mode center opacity: `0.42` at 45% (was 0.18) to dim bright video frames.

### Landing Page — Copy & Layout Rules

- Keep descriptions short and factual. No "engineered for serious play", "precision-level control", etc.
- Do not claim: CR-hash export to mod, loading builds into WynnExtras in-game, loot tracker.
- `FEATURE_SECTIONS` alternates `reverse: false/true`. Current order: Builder(F), Crafter(T), Library(F), Profile(T), Loot Pool(F), Atlas(T). When reordering, update `reverse` to maintain the pattern.

### ClassIcon

- `src/components/ui/ClassIcon.tsx` — `size` prop in pixels.
- Builder class selector: `size={43}` (30% larger than original 33).
- Library build cards: `size={38}`. Filter chips: `size={13}`.

### Routes

- `/browse` added to navLinks — community build browser (`BrowsePage.tsx` in `src/components/library/`).

---

# Gap Analysis: WynnPalace vs WynnBuilder

## What We Have (Working)

| Feature | Status | Notes |
|---------|--------|-------|
| Equipment slots (9) | Done | All slots with type-filtered search |
| Item search + filtering | Done | By type, name, class-filtered weapons |
| Skill points (5) | Done | Typeable slider + auto-assign optimizer |
| Powder system | Done | Element-only, hardcoded tier 6 |
| Damage calc (melee) | Done | Exact WynnBuilder port |
| Damage calc (spells) | Done | All 5 classes, 4 spells each |
| Stat merging | Done | Health, defense, identifications |
| Ability tree | Done | Interactive canvas, sprite icons, archetype tracking |
| Tomes (14 slots) | Done | Search + select by type |
| Aspects (3 per class) | Done | Class-specific (local state only) |
| Set bonuses | Partial | UI exists but `sets` data not loaded (bug) |
| Build sharing (own format) | Done | Custom Base64 URL encoding |
| WynnBuilder import | Done | v3-v12+ binary + legacy format |
| Rarity colors | Done | Correct Minecraft/Wynncraft colors |
| PurpleUI design | Done | Landing page + builder |
| Login page (mock) | Done | UI only, non-functional |

## What's Missing

### HIGH PRIORITY - Core Builder Gaps

**1. EHP (Effective HP) Calculation**
- WynnBuilder shows effective HP accounting for defense % per element
- We only show raw health + defense values
- Files: `src/calc/stats.ts`, `src/components/builder/StatDisplay.tsx`

**2. Spell Cost Calculation**
- WynnBuilder shows modified mana cost per spell
- We don't calculate spell costs at all
- Files: `src/calc/damage.ts`, `src/components/builder/SpellDisplay.tsx`

**3. Powder Tier Selection (1-6)**
- WynnBuilder supports tiers 1-6 per powder slot
- We hardcode tier 6 always
- Files: `src/components/builder/PowderSelector.tsx`

**4. Powder Special Effects**
- WynnBuilder shows powder specials (Quake, Chain Lightning, Curse, Courage, Wind Prison)
- Data exists in `src/data/powders.ts` but not displayed or calculated
- Files: `src/data/powders.ts`, new component or add to StatDisplay

**5. Rich Item Tooltips**
- WynnBuilder has rich tooltips matching in-game format with Minecraft color codes
- We show basic name + level + rarity
- Files: create `src/components/builder/ItemTooltip.tsx`

**6. Build Export to WynnBuilder Format**
- We can import WynnBuilder URLs but can't export to their format
- Files: `src/calc/encoding.ts`

**7. Identification Roll Display (min/max/stars)**
- WynnBuilder shows min/max rolls per identification with star ratings
- We show max values only
- Files: `src/components/builder/StatDisplay.tsx`

**8. Skillpoint Optimization Improvements**
- WynnBuilder computes optimal equip order to minimize required skill points
- Our `calc/skillpoints.ts` has a basic greedy approach
- Files: `src/calc/skillpoints.ts`

### MEDIUM PRIORITY - Major Features

**9. Item Atlas / Database Page**
- Full item search/filter page with advanced query, sort by any stat
- New route: `/atlas`

**10. Crafting Calculator**
- Recipe selection, ingredient picker, material tiers (8 professions, 15 recipe types)
- Data already downloaded: `public/data/recipes.json`, `public/data/ingreds.json`
- New route: `/crafter`

**11. Custom Item Creator**
- Create items with custom stats for theorycrafting
- New route: `/custom`

**12. Ability Tree Effects on Build Stats**
- Selected ability nodes should modify damage calculations and spell conversions
- Files: `src/calc/damage.ts`, `src/components/builder/AbilityTree.tsx`

**13. Crafted Item Support in Builder**
- WynnBuilder lets you equip crafted items alongside normal items
- Files: `src/store/buildStore.ts`, `src/data/parser.ts`

### LOW PRIORITY - Polish

**14. DPS Visualization** - Charts/graphs for damage output comparison
**15. Advanced Search Expressions** - Complex filters like `sdPct > 50 && level < 80`
**16. Set Bonus Details in Tooltip** - Which set, which bonuses at each piece count
**17. Corkian Amplifier Support** - Levels I-III, modifies damage calc
**18. Multi-Version Encoding** - WynnBuilder tracks 24+ Wynncraft versions
**19. Responsive Mobile Layout** - Desktop-optimized, needs mobile breakpoints
**20. Build Comparison** - Side-by-side two builds with stat diffs
**21. Emerald Cost Calculator** - ID reroll costs, emerald storage

## Recommended Implementation Order

### Sprint 1: Core Builder Polish
- [ ] Fix `sets` data loading bug
- [ ] EHP calculation
- [ ] Spell cost display
- [ ] Rich item tooltips (Minecraft-style)
- [ ] ID roll ranges (min/max/stars)

### Sprint 2: Damage Accuracy
- [ ] Ability tree effects on damage
- [ ] Powder tier selection (1-6)
- [ ] Powder special effects display
- [ ] Corkian Amplifier

### Sprint 3: Interop
- [ ] WynnBuilder export format
- [ ] Crafted item support
- [ ] Skillpoint optimization improvements
- [ ] Persist aspects in buildStore + share URLs

### Sprint 4: New Pages
- [ ] Item Atlas with advanced filters
- [ ] Crafting Calculator
- [ ] Custom Item Creator

### Sprint 5: Polish
- [ ] Responsive mobile layout
- [ ] Build comparison
- [ ] DPS visualization
- [ ] Emerald cost calculator
