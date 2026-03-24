# Crafting, Custom, And Compare

## What This Covers

- `/crafter`
- `/custom`
- `/compare`

## Read This When

- You are touching crafted item generation, build comparison, or custom item flows
- You need to know where crafted-item hashes come from
- You are debugging interactions between parser data and calculation logic

## Primary Entrypoints

- `src/components/crafter/CraftingPage.tsx`
- `src/components/custom/CustomPage.tsx`
- `src/components/compare/ComparePage.tsx`

## Crafter

`CraftingPage` is the main crafted-item workbench. It combines:

- recipe selection and level filtering
- ingredient slot editing
- material tier selection
- craft stat calculation
- craft XP estimation helpers
- save/share flows for crafted items and recipes

It is one of the most coupled pages in the repo because it touches:

- public recipe/ingredient data
- crafting math
- favorites persistence
- build hash encoding for crafted items

## Custom Item Creator

`CustomPage` creates manual items and injects them into the current build or saved crafted-items list. It is a utility surface for synthesizing `Item` objects without going through the parser or craft engine.

Important behavior:

- maps chosen item type to a target equipment slot
- constructs item stats directly from form state
- bridges custom item output back into `buildStore`

## Compare Page

`ComparePage` is a read-heavy diagnostic surface. It decodes two build hashes, reconstructs equipment and crafted items, computes merged stats and damage outputs, and shows differences under optional buff toggles.

It depends on:

- build hash decoding
- crafted item reconstruction
- damage/stat calculators
- ability tree decoding

## Key Dependencies

- `calc/crafting.ts`
- `calc/encoding.ts`
- `calc/stats.ts`
- `calc/damage.ts`
- `dataStore` recipe and ingredient data

## Common Edit Risks

- Crafted-item behavior is shared between crafter, compare, library import/export, and build sharing.
- Small changes to recipe or ingredient interpretation can silently break comparison or reconstruction logic.
- Custom items bypass parts of the normal parser pipeline, so they need extra care when core item interfaces change.

## Related Docs

- [../reference/data-and-calculation.md](../reference/data-and-calculation.md)
- [../reference/sharing-and-persistence.md](../reference/sharing-and-persistence.md)
- [../hotspots/crafting-page.md](../hotspots/crafting-page.md)
