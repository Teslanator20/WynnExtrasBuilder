# WynnExtras Builder

Wynncraft build planner — React SPA with Supabase backend, deployed on Vercel.

## Working Style

- Enter plan mode proactively whenever a task is complex, ambiguous, or touches multiple files/systems. Don't wait to be asked.

## Quick Start

```bash
npm run dev      # Dev server on port 5957
npm run build    # TypeScript check + Vite build
npm run test     # Vitest
```

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind v4, Framer Motion, Zustand
- **Backend:** Supabase (Auth, PostgreSQL, Edge Functions)
- **Deploy:** Vercel (static SPA + rewrites)
- **Auth:** Google OAuth, Discord OAuth, Email (magic link + password)

## Project Structure

```
src/
├── api/            # External API clients (Wynncraft, WynnExtras)
├── calc/           # Damage, stats, encoding, crafting, skill points, aspects
├── components/     # Pages and UI (see Routes below)
├── data/           # Type definitions, parsers, data loaders
├── hooks/          # useTheme, useLinkedPlayer
├── lib/            # Supabase client + DB helpers
├── store/          # Zustand stores (build, data, favorites, profile)
├── theme/          # Color tokens (colors.ts, elements.ts)
└── utils/          # Formatting, colors, icons, sanitization
public/data/        # Static JSON: items, atree, sets, tomes, aspects, recipes, etc.
public/data/beta/   # Beta data source (separate item/atree JSONs)
supabase/functions/ # Edge Functions (notify-login, discord-auth)
```

## Routes

| Path | Component | Description |
|------|-----------|-------------|
| `/` | LandingPage | Homepage with hero + loot pool preview |
| `/builder` | BuilderPage | Main build planner (production data) |
| `/legacy` | LegacyBuilderPage | Legacy data-source builder |
| `/beta` | — | Redirects to `/builder` (hash preserved) |
| `/library` | LibraryPage | Personal saved builds, items, recipes (folders) |
| `/browse` | BrowsePage | Public published builds |
| `/crafter` | CraftingPage | Crafted item creator |
| `/atlas` | AtlasPage | Item database browser |
| `/custom` | CustomPage | Custom item editor |
| `/profile/:username?` | ProfilePage | Player profile (own, or public via `:username`) |
| `/lootpool` | LootPoolPage | Raid/loot pool viewer |
| `/gambits` | GambitsPage | Gambit builds |
| `/compare` | ComparePage | Side-by-side build comparison |
| `/solver` | SolverPage | Build solver |
| `/legacy/solver` | LegacySolverPage | Legacy data-source solver |
| `/beta/solver` | — | Redirects to `/solver` (hash preserved) |
| `/leaderboard` | GuildRaidLeaderboard | Guild raid leaderboards |
| `/twp` | TwpPage | TWP SR tracking |
| `/login` | LoginPage | Auth page |

All routes except `/` are lazy-loaded via `React.lazy` — see `src/App.tsx`.

## Design System („Hearth")

**Full spec: `DESIGN.md` + `PRODUCT.md` (read those first for any UI work).** Warm charcoal dark theme + paper light theme, ONE emerald accent, solid panels (no glass on work surfaces), neutral elevation instead of colored glows. Key rules:
- **Colors:** `src/theme/colors.ts` + `@theme` in `src/index.css` — dark bg `#131110`, accent emerald `#34D399` (light mode: `#047857`), tokens `accent` / `accent-deep` / `accent-soft` / `on-accent` / `gold`. Rarity/element colors are game-exact and untouchable. NO violet/purple, NO teal/cyan/blue accents, no second decorative accent, no colored glow shadows.
- **Fonts:** Instrument Sans (UI), Newsreader (`font-serif`, big landing/marketing headlines only — never in tool screens), IBM Plex Mono (all numbers/stats, `tabular-nums`).
- **Containers:** `Panel` (ex-GlassCard) renders solid `.panel` surfaces; blur only for overlays (`.panel-overlay`, tooltips, modals).
- **Buttons:** `Button` (ex-PillButton; primary = `bg-accent text-on-accent`). `Input` (ex-GlowInput) focus = `--shadow-focus` emerald ring. No `border-left` accent stripes, no gradient text (detector-enforced: `npx impeccable detect src/`).
- **Icons:** `ClassIcon` for class images, `ItemIcon` for item sprites
- **Exception:** `/profile` intentionally replicates the in-game /pv GUI (scoped `.pv-ingame`, Pixelify Sans) — do not "clean it up" to Hearth.
- External UI libraries/components (shadcn, 21st.dev, lucide, ...) are allowed (user OK, Jul 2026) — but adapt them to Hearth tokens and prefer existing components for consistency
- Prefer Tailwind classes over inline styles; use `style` only for dynamic values
- Landing hero: gameplay videos on Cloudinary are dead (401) — atmosphere is CSS glow layers; screenshots in `public/` are captured via Playwright (patterns in session scratchpad)

## Stores (Zustand)

| Store | Purpose |
|-------|---------|
| `buildStore` | Current build state (equipment, skills, class, level, aspects, tomes, atree) |
| `dataStore` | Loaded game data (items, atree, tomes, aspects, sets, recipes, ingredients) |
| `favoritesStore` | Saved builds/items/recipes with folders (persisted to Supabase + IndexedDB) |
| `profileStore` | Auth state, user profile, linked accounts |

## Calc Engine

All formulas match WynnBuilder reference (`~/claude/reference/wynnbuilder/`).

### Critical: ID Naming Consistency

The parser translates WB raw stat names to human-readable names (e.g., `eDamPct` → `earthDamage`). **All code that looks up identifications MUST use human-readable names.** Never use WB raw names for lookups.

- `RAW_STAT_TO_ID` in parser.ts handles the translation
- Element damage % uses `ELEM_DAM_PCT_NAMES[]` (human-readable)
- Element-specific Sd/Md/Raw (e.g., `eSdPct`, `eMdRaw`) pass through untranslated
- Rainbow stats: `rainbowSpellDamage`, `rainbowMainAttackDamage`, `rainbowDamage`

### Key Calc Files

| File | Purpose |
|------|---------|
| `calc/damage.ts` | Melee + spell damage (per-hit with elements, crits, attack speed) |
| `calc/stats.ts` | Stat merging, EHP, HPR, defense |
| `calc/encoding.ts` | WB hash encode/decode (legacy v0-11, binary v12+, WPB format) |
| `calc/crafting.ts` | Crafted item reconstruction from recipes + ingredients |
| `calc/skillpoints.ts` | Skill point optimization (minimum assignment) |
| `calc/atreeEffects.ts` | Ability tree stat effects and spell modifications |
| `calc/aspectScoring.ts` | Aspect tier calculation |

### Hash Encoding

Three formats supported:
1. **WB Legacy (v0-11):** Base64 string with `_` separator for version, items by WB ID
2. **WB Binary (v12+):** BitVector-based, items as 13-bit IDs, supports crafted items and custom items
3. **WPB (WPB1:...):** Our native format with build name, aspects, tomes

The WB Base64 alphabet: `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-`

WB slot order: `[helmet, chestplate, leggings, boots, weapon, ring1, ring2, bracelet, necklace]` (index 4 = weapon)

### Build Auto-Naming

`BuilderPage` generates `autoName` = `"{weapon} - {topArchetype}"`. When `customBuildName` is null, auto-naming applies. When navigating from Browse with `location.state.linkName`, the weapon name is prepended if not already present.

## Data Pipeline

Game data lives in `public/data/` as static JSON (committed). Two data sources (`DataSource = 'production' | 'legacy'`):
- **Production:** `public/data/*.json` — fed from the WB **beta** reference repo (`wynnbuilder-beta`). After the "Fruma migration" the beta line was promoted to be the live production source. Cache prefix `fruma_v4_`.
- **Legacy:** `public/data/legacy/*.json` — fed from the WB **production** reference repo (`wynnbuilder`, currently `2.1.6.0`). Cache prefix `legacy_v1_`.

Note: `public/data/beta/*.json` is **orphaned** — the old `'beta'` DataSource was removed and no code path loads it. Don't sync into it.

`DataSourceContext` determines which source to load (`useLoadData.ts` maps `legacy` → `/data/legacy`, everything else → `/data`). The `dataStore` loads + parses via the `useLoadData` hook with IndexedDB caching (1 hour TTL).

Item parser (`data/parser.ts`) converts raw WB JSON → typed `Item` objects with human-readable identification names.

## Supabase

### Tables
- `profiles` — user display name, minecraft username, settings
- `saved_builds` — favorited builds (200 limit enforced by DB trigger + client)
- `saved_items` / `saved_recipes` / `folders` / `recipe_folders` — library data
- `published_builds` — public builds for Browse page

### Edge Functions
- `notify-login` — Sends a Discord webhook notification when a user logs in. Uses `DISCORD_LOGIN_WEBHOOK` env var.
- `discord-auth` — Discord OAuth flow helper.

### Auth
- Providers: Google, Discord, Email (magic link + password)
- Multi-provider account linking supported

## WynnBuilder Reference

Two repos cloned at `~/claude/reference/`:
- **`wynnbuilder/`** — Production: `wynnbuilder/wynnbuilder.github.io` (stable, latest: `data/2.1.6.0/`)
- **`wynnbuilder-beta/`** — Beta: `Alex-Guha/wynnbuilder-beta.github.io` (latest data, latest: `data/2.2.1.0/`)

The two repos use **different `js/` layouts** (beta was restructured into subfolders).

Production (`wynnbuilder/`) — flat layout:
- `js/damage_calc.js` — damage formulas
- `js/builder/build.js` — stat initialization
- `js/display.js` — display/spell cost
- `js/builder/atree.js` — ability tree

Beta (`wynnbuilder-beta/`) — restructured into `js/game/`, `js/display/`, `js/core/`, `js/data/`, `js/pages/`, `js/solver/`:
- `js/game/damage_calc.js` — damage formulas
- `js/game/build.js` — stat initialization
- `js/game/atree.js` — ability tree
- `js/display/display.js` — display/spell cost
- `js/solver/` — solver engine (`combo/`, `engine/`, `pure/`, `graph/`)

Both repos:
- `data/<version>/` — versioned game data (items, atree, aspects, sets, tomes, recipes, ingreds, majid, etc.)

### Updating game data from reference

When updating items/atree/aspects/etc or comparing with WynnBuilder, **always `git pull` the reference repos first** to get the latest:
```bash
cd ~/claude/reference/wynnbuilder && git pull
cd ~/claude/reference/wynnbuilder-beta && git pull
```
Then find the latest version directory (`ls data/ | sort -V | tail -1`) and copy files to `public/data/` and `public/data/beta/`. Sets must be extracted from `items.json` (WB embeds them with raw stat names) into a separate `sets.json` with human-readable stat names using the `RAW_ID_TO_NAME` mapping from `parser.ts`.

## Don't
- Don't use external UI component libraries
- Don't hardcode colors — use theme tokens
- Don't use WB raw stat names for identification lookups
- Don't use glass/blur on work surfaces — solid `Panel`/`.panel` only (blur is overlay-only)
- Don't add "Co-Authored-By" lines to git commits
- Don't push secrets (bot tokens, service role keys) — they go in Supabase env vars
