# Builder, Beta, And Atlas

## What This Covers

- `/builder`
- `/beta`
- `/atlas`

## Read This When

- You are working on build composition, ability trees, powders, or item browsing
- You need to understand how production and beta datasets are selected
- You need the shortest map of the data-heavy UI surfaces

## Primary Entrypoints

- `src/components/builder/BuilderPage.tsx`
- `src/components/beta/BetaBuilderPage.tsx`
- `src/components/atlas/AtlasPage.tsx`
- `src/components/layout/PageLayout.tsx`

## Builder

`BuilderPage` is the main equipment planner. It pulls loaded game data plus current build state and renders:

- class and level controls
- build naming and share/import actions
- equipment grid
- skillpoint panel
- stat and spell damage displays
- tome, aspect, powder, and buff tabs
- ability tree controls

Key facts:

- Auto-generated build names depend on weapon plus the dominant archetype from active ability nodes.
- The same page serves both production and beta modes; the data source comes from context.
- Damage, stat, and spell sections are downstream consumers of `calc/*` and `buildStore`.

## Beta Builder

`BetaBuilderPage` is intentionally thin:

- provides `beta` through `DataSourceContext`
- shows a beta warning banner
- reuses the normal builder UI

This route matters because it changes the loaded JSON set, powder constants, and max level behavior without forking the builder implementation.

## Atlas

`AtlasPage` is a searchable browser for:

- normal equipment/items
- crafting ingredients

It is data-heavy but largely frontend-local:

- depends on `useLoadData` and `dataStore`
- exposes many filters and tooltip-heavy exploration behavior
- shares display concerns with builder item/ingredient presentation

## Key Dependencies

- `dataStore` for all public data lookups
- `buildStore` for current build mutations
- `calc/damage.ts`, `calc/stats.ts`, `calc/atreeEffects.ts`
- `data/powders.ts` for constants that differ by source

## Common Edit Risks

- Builder changes often ripple into share encoding, compare, library publishing, and seq build-link behavior.
- Beta mode is not a separate app; source handling must stay centralized.
- Atlas and builder tooltips reuse core item/crafting concepts, so parser/model changes surface here quickly.

## Related Docs

- [../architecture/state-and-data.md](../architecture/state-and-data.md)
- [../reference/data-and-calculation.md](../reference/data-and-calculation.md)
- [../hotspots/damage-and-encoding.md](../hotspots/damage-and-encoding.md)
