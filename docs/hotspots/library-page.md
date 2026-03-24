# Hotspot: LibraryPage

## What This Covers

- Why `LibraryPage.tsx` is large
- The main responsibilities folded into the file
- Safe ways to change it without breaking adjacent systems

## Read This When

- You are editing `src/components/library/LibraryPage.tsx`
- You need to split or reason about library behaviors
- You are debugging publish/import/export/folder logic

## Primary Entrypoints

- `src/components/library/LibraryPage.tsx`
- `src/store/favoritesStore.ts`
- `src/lib/supabase.ts`
- `src/calc/encoding.ts`
- `src/calc/crafting.ts`

## Why It Is Large

The file mixes several concerns that would normally live in smaller modules:

- saved builds/items/recipes browsing
- folder management
- bulk selection UX
- tag/archetype metadata editing
- import/export helpers
- publishing and unpublishing
- hash decoding and crafted-item reconstruction

## Internal Responsibility Buckets

1. Constant tables and helper formatters
2. Build hash decoding and class/archetype inference
3. Library list rendering for different saved-content kinds
4. Selection and folder assignment flows
5. Publish/unpublish and remote metadata flows
6. Import/export and clipboard/file helpers

## Hidden Couplings

- Favorites state shape from `favoritesStore`
- Published build helper functions from `supabase.ts`
- Hash reconstruction from `encoding.ts`
- Crafted item reconstruction from `crafting.ts`
- Ability tree data from `dataStore` for archetype inference

## Safe Edit Strategy

- Keep decoding or reconstruction changes outside the render-heavy UI sections when possible.
- Treat folder logic and publish logic as separate concerns even if the file currently mixes them.
- If a change affects tags, archetypes, or published metadata, confirm both local library rendering and remote browse behavior.
- If a change affects hash interpretation, retest compare, seq, and build share flows mentally or with targeted tests.

## Common Edit Risks

- Reusing a helper across saved builds, published builds, and recipes without checking shape differences
- Mixing UI-only state with persistence state updates
- Breaking backwards compatibility for locally persisted library entries

## Related Docs

- [../features/library-and-publishing.md](../features/library-and-publishing.md)
- [../reference/sharing-and-persistence.md](../reference/sharing-and-persistence.md)
