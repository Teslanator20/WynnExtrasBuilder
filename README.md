# WynnExtrasBuilder

WynnExtrasBuilder is a Vite + React application for Wynncraft tooling. The repo combines a build planner, beta builder, crafting planner, item/ingredient atlas, saved-build library, published build browser, profile pages, loot pool and gambit views, a guild raid leaderboard, and a small Supabase-backed community feature set.

## Start Here

- Project map: [docs/index.md](docs/index.md)
- Runtime architecture: [docs/architecture/overview.md](docs/architecture/overview.md)
- State, stores, and data loading: [docs/architecture/state-and-data.md](docs/architecture/state-and-data.md)
- External services and deployment: [docs/architecture/integrations-and-ops.md](docs/architecture/integrations-and-ops.md)

## Quickstart

| Task | Command |
| --- | --- |
| Install deps | `npm install` |
| Start dev server | `npm run dev` |
| Run tests | `npm test` |
| Run lint | `npm run lint` |
| Build production bundle | `npm run build` |
| Preview build | `npm run preview` |

Dev mode runs on port `5957` and proxies:

- `/wynncraft/*` -> `https://api.wynncraft.com/*`
- `/wynnextras/*` -> `https://wynnextras.com/*`

## Environment

The app currently expects these browser env vars:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

The repo also depends on server-side Supabase secrets for edge functions, but those are not needed for a basic frontend-only local read of the code.

## Route Map

| Route | Purpose |
| --- | --- |
| `/` | Landing page and product entry |
| `/library` | Saved builds/items/recipes library with publish flows |
| `/browse` | Published build browser |
| `/builder` | Main build planner |
| `/beta` | Builder wired to beta item and ability-tree data |
| `/crafter` | Crafting planner and crafted item sharing |
| `/atlas` | Search/filter browser for items and ingredients |
| `/custom` | Manual custom item creator |
| `/profile` and `/profile/:username` | Wynncraft profile lookup and tabs |
| `/lootpool` | Raid and lootrun pool views plus linked-player aspects |
| `/gambits` | Daily gambit view |
| `/compare` | Side-by-side build comparison |
| `/seq` | Supabase-backed thread board |
| `/leaderboard` | Guild raid leaderboard and history chart |
| `/login` | Auth entry page |

## Source Map

| Area | Responsibility |
| --- | --- |
| `src/components` | Route pages plus reusable UI |
| `src/calc` | Damage, stats, encoding, crafting, skillpoint, and aspect logic |
| `src/data` | Public JSON loading, parsing, and static type definitions |
| `src/store` | Zustand state for build data, loaded game data, profile, favorites, and seq |
| `src/api` | Frontend wrappers for Wynncraft and WynnExtras endpoints |
| `src/lib/supabase.ts` | Supabase client plus persistence helpers |
| `api/` | Vercel edge proxies for Wynncraft endpoints |
| `supabase/functions` | Supabase edge functions |
| `public/data` | Static game data and generated leaderboard snapshots |
| `scripts` | Offline data generation scripts |

## Current Repo Health

Current command status from this repo state:

- `npm test`: passing
- `npm run build`: failing in `PlayerHistoryChart.tsx` because `recharts` typing/import resolution and implicit `any` parameters are not clean
- `npm run lint`: failing with pre-existing hook-purity, set-state-in-effect, unused-var, and `any` issues in several files

Those issues are current codebase facts, not documentation regressions.
