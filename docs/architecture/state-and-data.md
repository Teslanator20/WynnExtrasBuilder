# State And Data

## What This Covers

- How public game data is loaded and cached
- What each Zustand store owns
- Where state is local-only, browser-persisted, or synced to Supabase

## Read This When

- You are touching stores, data loading, or beta/production switching
- You need to know where a field actually comes from
- You are debugging stale state or persistence behavior

## Primary Entrypoints

- `src/data/useLoadData.ts`
- `src/data/loader.ts`
- `src/store/dataStore.ts`
- `src/store/buildStore.ts`
- `src/store/favoritesStore.ts`
- `src/store/profileStore.ts`
- `src/store/seqStore.ts`

## Public Data Load Flow

1. `PageLayout` decides whether the active route should use production or beta data.
2. `useLoadData` checks `dataStore` flags, resets state if the requested source changed, and loads JSON in parallel.
3. `loader.ts` fetches JSON and caches responses in IndexedDB for roughly one hour.
4. Raw JSON is normalized by parser helpers before entering the store layer.
5. `dataStore` builds lookup indexes such as `itemsByName`, `itemsById`, `itemsByType`, `tomesByType`, and `aspectsByClass`.

Loaded datasets:

- items
- tomes
- aspects
- ability tree data
- sets
- crafting recipes
- crafting ingredients
- major IDs

## Store Responsibilities

| Store | Responsibility | Persistence |
| --- | --- | --- |
| `dataStore` | Loaded public data plus search/index helpers | In-memory only |
| `buildStore` | Current build, powders, aspects, buffs, active ability nodes, crafted sources | Browser persisted via Zustand `persist` |
| `favoritesStore` | Saved builds/items/recipes, folders, recent builds, remote sync status | Browser persisted, optionally mirrored to Supabase |
| `profileStore` | Logged-in user identity, linked Minecraft username, seq permissions, profile flags | Browser persisted, hydrated from Supabase |
| `seqStore` | Thread list and thread favorites | In-memory, fetched from Supabase |

## Data Source Switching

- Production is the default data source.
- `/beta` wraps the builder in `DataSourceContext.Provider` with value `beta`.
- `PageLayout` also honors `?beta=1` as a query override.
- `useLoadData` explicitly resets `isLoaded` when the requested source changes to avoid mixing cached production and beta state.

## Persistence Layers

| Layer | Used For |
| --- | --- |
| IndexedDB | Cached static JSON payloads from `public/data` |
| Local storage via Zustand `persist` | Build, favorites, and profile snapshots |
| Supabase tables | Profiles, saved builds/items/recipes, folders, published builds, seq threads, seq favorites |

## Notable State Coupling

- `buildStore.activeAbilityNodes` is consumed by damage display, share encoding, and auto-naming.
- `favoritesStore` is partly local-first, then synced to Supabase after login.
- `profileStore.setFromSession()` also triggers remote favorites sync and seq role refresh.
- `library`, `compare`, and `seq` all depend on encoding helpers to reconstruct builds from hashes.

## Common Edit Risks

- Store fields often double as persistence contracts; renaming them casually can break migrate-less persisted state.
- `favoritesStore` and `supabase.ts` must stay aligned on saved row shape.
- Beta and production data have different constants and can diverge in powders, level ranges, and ability trees.

## Related Docs

- [overview.md](overview.md)
- [../reference/data-and-calculation.md](../reference/data-and-calculation.md)
- [../reference/sharing-and-persistence.md](../reference/sharing-and-persistence.md)
