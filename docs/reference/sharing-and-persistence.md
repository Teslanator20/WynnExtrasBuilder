# Sharing And Persistence Reference

## What This Covers

- Build hash formats
- Saved and published content contracts
- Supabase persistence boundaries
- Seq thread storage shape

## Read This When

- You are changing share/import logic
- You need to understand what is local-only vs remote
- You are touching `supabase.ts`, favorites, publishing, or seq

## Primary Entrypoints

- `src/calc/encoding.ts`
- `src/components/builder/BuildShareBar.tsx`
- `src/store/favoritesStore.ts`
- `src/lib/supabase.ts`
- `src/store/seqStore.ts`

## Build Hashes

The app supports two main hash families:

- local app format, commonly surfaced as `WPB1:*`
- imported WynnBuilder hashes

Key behaviors:

- decode external hashes to reconstruct equipment, powders, skillpoints, crafted items, and ability tree state
- encode local builds for share URLs
- detect beta vs production source from the hash when possible

Hash logic is shared by:

- builder import/export
- compare page
- library publish/import flows
- seq build links

## Favorites And Saved Content

Local favorites state tracks:

- saved builds
- saved items
- saved recipes
- folders and recipe folders
- recent builds

When logged in, those concepts sync to Supabase rows through helper groups in `supabase.ts`.

## Published Builds

Published builds are not just local saves with a flag. The code has dedicated fetch/publish/unpublish helper paths and a separate browse surface.

Important metadata:

- class type
- level
- tags
- archetypes
- description
- weapon name
- counts such as saves and upvotes

## Seq Contracts

Seq persistence tracks:

- thread rows
- edit log entries
- per-user favorites

Seq also stores build links, which means encoding changes can affect historical seq content.

## Supabase Helper Groups

`src/lib/supabase.ts` is organized into rough domains:

- profile
- saved builds
- saved items
- saved recipes
- folders
- published builds
- seq threads and seq favorites

The file is large because it is the single browser-side boundary for most remote persistence.

## Common Edit Risks

- Local store shape and remote row shape must stay aligned.
- Hash compatibility breaks multiple routes at once.
- Publishing and seq use related but different remote contracts; do not assume one is a subset of the other.

## Related Docs

- [data-and-calculation.md](data-and-calculation.md)
- [../features/library-and-publishing.md](../features/library-and-publishing.md)
- [../hotspots/persistence-and-social-backend.md](../hotspots/persistence-and-social-backend.md)
