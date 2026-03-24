# Architecture Overview

## What This Covers

- The runtime shape of the app
- Route ownership at a feature-cluster level
- How the frontend, proxies, Supabase, and static data fit together

## Read This When

- You need the top-level mental model
- You are deciding where a change belongs
- You want to understand which parts are frontend-only vs service-backed

## Primary Entrypoints

- `src/main.tsx`
- `src/App.tsx`
- `src/components/layout/PageLayout.tsx`
- `src/data/useLoadData.ts`

## Runtime Topology

1. `src/main.tsx` mounts `App` under `BrowserRouter`.
2. `src/App.tsx` subscribes to Supabase auth, syncs profile/favorites state, and defines all routes.
3. `PageLayout` wraps every route, computes beta mode from the route/querystring, and triggers public game-data loading.
4. Feature pages pull from a mix of:
   - static JSON in `public/data`
   - cached fetches through `src/data/loader.ts`
   - local Zustand stores
   - thin frontend API wrappers in `src/api`
   - Supabase persistence helpers in `src/lib/supabase.ts`

## Route Ownership

| Surface | Routes | Primary concern |
| --- | --- | --- |
| Builder | `/builder`, `/beta` | Build composition, damage/stats, ability tree, share/import |
| Crafting | `/crafter`, `/custom`, `/compare` | Crafted items, manual items, build comparison |
| Discovery | `/atlas`, `/library`, `/browse` | Search/filter, saved content, published content |
| Public/player data | `/profile`, `/lootpool`, `/gambits`, `/leaderboard` | Wynncraft and WynnExtras data displays |
| Community | `/seq`, `/login` | Auth, role-gated threads, profile-linked data |
| Shell | `/` plus layout/nav | Product entry, navigation, theme, load orchestration |

## Repo Layout

| Directory | Notes |
| --- | --- |
| `src/components` | Route pages and shared UI. Many files are presentation-only, but several route files are large orchestration modules. |
| `src/calc` | Core business logic. This is where build math and encoding rules live. |
| `src/data` | Static type definitions plus parser/loader logic for public JSON. |
| `src/store` | All client state. Persisted and non-persisted Zustand stores both live here. |
| `src/api` | Fetch wrappers for external services. |
| `src/lib` | Service-layer helpers, mostly Supabase. |
| `api` | Vercel edge handlers used in production. |
| `supabase/functions` | Supabase edge functions for auth-related and seq-related behavior. |

## Architectural Pattern

- Heavy client-side app with a thin backend.
- Static data and deterministic calculation logic drive most product value.
- Supabase is used for identity, saved content, published builds, and seq threads.
- Vercel proxies exist mainly to normalize production access to external APIs.
- Large route components often mix orchestration, UI, and helper logic in a single file.

## Common Edit Risks

- `PageLayout` loads data globally, so route changes can affect data-source behavior.
- The builder/crafter/library surfaces share encoding, crafting, item parsing, and favorites concepts.
- Several pages are intentionally self-contained but large; changes often have hidden coupling to hash formats, local persistence, or Supabase row shape.

## Related Docs

- [state-and-data.md](state-and-data.md)
- [integrations-and-ops.md](integrations-and-ops.md)
- [../features/builder-beta-and-atlas.md](../features/builder-beta-and-atlas.md)
