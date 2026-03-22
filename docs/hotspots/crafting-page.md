# Hotspot: CraftingPage

## What This Covers

- The main moving parts inside `CraftingPage.tsx`
- The calculation and persistence dependencies behind the page
- The safest mental breakdown before changing it

## Read This When

- You are editing the crafter route
- You need to trace crafted-item generation or recipe saving
- You want the smallest map of the file before opening the full source

## Primary Entrypoints

- `src/components/crafter/CraftingPage.tsx`
- `src/calc/crafting.ts`
- `src/calc/encoding.ts`
- `src/store/favoritesStore.ts`

## Internal Responsibility Buckets

1. Recipe, level-range, and material controls
2. Ingredient slot UI and ingredient search
3. Craft calculation and result presentation
4. XP estimation helpers
5. Crafted-item save/share flows
6. URL decoding for preloaded crafted builds

## Important Dependencies

- `dataStore.recipes` and `dataStore.ingredients`
- crafting helpers such as `calculateCraft`, `craftedItemName`, and `estimateCraftXp`
- crafted hash helpers such as `encodeCraftedWBHash` and `decodeCraftedWBHash`
- favorites/profile stores for saving recipes and crafted outputs

## Safe Edit Strategy

- Separate UI state changes from craft calculation changes.
- When touching ingredient interpretation, verify whether the change belongs in `calc/crafting.ts` instead of the page.
- When touching share logic, check compatibility with library and compare surfaces.
- Prefer moving pure helpers down into `calc/` or `data/` if the page keeps growing.

## Common Edit Risks

- Binding route-specific state too tightly to calculation helpers
- Changing defaults that are also implied by encoded crafted hashes
- Forgetting that beta data changes valid level ranges and constants

## Related Docs

- [../features/crafting-custom-and-compare.md](../features/crafting-custom-and-compare.md)
- [../reference/data-and-calculation.md](../reference/data-and-calculation.md)
