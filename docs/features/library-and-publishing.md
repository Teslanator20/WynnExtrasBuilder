# Library And Publishing

## What This Covers

- `/library`
- `/browse`
- saved and published build flows

## Read This When

- You are working on saved builds/items/recipes
- You need to trace publish/unpublish behavior
- You are debugging folders, tags, or build import/export behavior

## Primary Entrypoints

- `src/components/library/LibraryPage.tsx`
- `src/components/library/BrowsePage.tsx`
- `src/store/favoritesStore.ts`
- `src/lib/supabase.ts`

## Library Page

`LibraryPage` is the largest route component in the repo. It is the main management surface for:

- saved builds
- saved items
- saved recipes
- folders and recipe folders
- import/export helpers
- publish/unpublish flows
- tag/archetype metadata

It also understands build hashes deeply enough to:

- decode external WynnBuilder hashes
- decode local `WPB1` hashes
- reconstruct crafted items
- derive class/archetype metadata from ability tree bits

## Browse Page

`BrowsePage` is the public-facing browser for published builds. It fetches remote published builds, applies filters, and acts as the read side of the publish system.

## Persistence Split

- Local-first state lives in `favoritesStore`.
- When logged in, that state syncs to Supabase tables through `src/lib/supabase.ts`.
- Published builds are a separate remote surface from plain saved builds.

## Key Dependencies

- `favoritesStore`
- `profileStore`
- `calc/encoding.ts`
- `calc/crafting.ts`
- `lib/supabase.ts`

## Common Edit Risks

- Folder shape exists in both local persisted state and remote rows.
- Publish metadata depends on decoded build contents, not only user-entered text.
- Library changes often affect seq build links and browse results because they reuse the same persistence and encoding rules.

## Related Docs

- [../reference/sharing-and-persistence.md](../reference/sharing-and-persistence.md)
- [../hotspots/library-page.md](../hotspots/library-page.md)
- [public-pages-and-community.md](public-pages-and-community.md)
