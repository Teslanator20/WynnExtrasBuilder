# Docs Index

## What This Covers

- The smallest useful map of the repo
- Which document to read for a specific task
- The conventions used by the docs set

## Read This When

- You are entering the codebase for the first time
- You want the shortest path to the right doc
- You want to avoid loading unrelated context

## Primary Entrypoints

- `README.md`
- `docs/architecture/*`
- `docs/features/*`
- `docs/reference/*`
- `docs/hotspots/*`

## If You Need X, Read Y

| Need | Read |
| --- | --- |
| Overall runtime shape | [architecture/overview.md](architecture/overview.md) |
| How data loads and where state lives | [architecture/state-and-data.md](architecture/state-and-data.md) |
| APIs, Supabase, deployment, scheduled jobs | [architecture/integrations-and-ops.md](architecture/integrations-and-ops.md) |
| Builder, beta builder, atlas | [features/builder-beta-and-atlas.md](features/builder-beta-and-atlas.md) |
| Crafter, custom items, compare page | [features/crafting-custom-and-compare.md](features/crafting-custom-and-compare.md) |
| Library, browse, publishing flows | [features/library-and-publishing.md](features/library-and-publishing.md) |
| Landing, login, profile, seq, lootpool, gambits, leaderboard | [features/public-pages-and-community.md](features/public-pages-and-community.md) |
| Core data models and calculation engines | [reference/data-and-calculation.md](reference/data-and-calculation.md) |
| Build hashes, sharing, persistence contracts | [reference/sharing-and-persistence.md](reference/sharing-and-persistence.md) |
| The largest library page | [hotspots/library-page.md](hotspots/library-page.md) |
| The crafter page internals | [hotspots/crafting-page.md](hotspots/crafting-page.md) |
| Damage and hash logic | [hotspots/damage-and-encoding.md](hotspots/damage-and-encoding.md) |
| Supabase-heavy backend surface | [hotspots/persistence-and-social-backend.md](hotspots/persistence-and-social-backend.md) |
| How to keep docs updated without ballooning them | [maintenance/documentation-style.md](maintenance/documentation-style.md) |

## Reading Strategy

1. Start with one architecture page, not all of them.
2. Jump to the feature page for the route or subsystem you are editing.
3. Only open hotspot docs if you are touching a large or coupled module.
4. Use reference docs for wire formats, stores, or calculation behavior.

## Doc Shape

Every doc page uses the same compact sections:

- `What This Covers`
- `Read This When`
- `Primary Entrypoints`
- `Key Dependencies`
- `Common Edit Risks`
- `Related Docs`

The goal is to keep each page useful in isolation and small enough to retrieve without dragging in the whole repo.
