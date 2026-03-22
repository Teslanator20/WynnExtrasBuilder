# Data And Calculation Reference

## What This Covers

- Core data model files
- Static JSON parsing
- Calculation engines and their rough responsibilities
- Existing test coverage areas

## Read This When

- You are changing item, aspect, tome, set, recipe, or powder semantics
- You need to trace where a displayed number comes from
- You want the shortest catalog of the non-UI logic

## Primary Entrypoints

- `src/data/items.ts`
- `src/data/crafting.ts`
- `src/data/atree.ts`
- `src/data/powders.ts`
- `src/data/parser.ts`
- `src/calc/*`

## Core Data Models

| File | Main concepts |
| --- | --- |
| `items.ts` | `Item`, `SkillPoints`, damage ranges, rarity, class, icon and identification names |
| `crafting.ts` | crafted source payloads, recipes, ingredients, crafting labels and constants |
| `atree.ts` | ability nodes and tree structure |
| `powders.ts` | powder tiers, special definitions, game constants, beta vs production constants |
| `sets.ts`, `tomes.ts`, `aspects.ts` | secondary domain models used after parsing |

## Parser Layer

`parser.ts` is the boundary between public WynnBuilder-style JSON and internal app types.

Responsibilities:

- normalize item type, rarity, and attack speed
- parse damage strings
- normalize icon payloads
- translate raw ID fields into internal identification records
- parse sets, tomes, aspects, recipes, and ingredients into app-ready shapes

This layer is central because most higher-level logic assumes parser output is already normalized.

## Calculation Modules

| Module | Responsibility |
| --- | --- |
| `damage.ts` | Melee/spell damage, spell costs, attack-speed handling, powder application, crafted powder support |
| `stats.ts` | Equipment stat merging and stat-display helpers |
| `atreeEffects.ts` | Ability tree effects, toggles, sliders, and extra identification influence |
| `crafting.ts` | Crafted item generation, XP helpers, ingredient/material math, reconstruction |
| `encoding.ts` | Build hash encoding/decoding and WynnBuilder import support |
| `skillpoints.ts` | Skillpoint optimization helpers |
| `aspectScoring.ts` | Reset timers and aspect scoring helpers used by lootpool/gambits |

## Test Coverage

Current test files cover:

- parser
- encoding
- damage
- skillpoints
- ability tree effects
- item icon resolution

That means the core data and math layer has some coverage even though many large route files do not.

## Common Edit Risks

- The parser and calculation layer are reused by builder, crafter, compare, library, and seq surfaces.
- Beta and production constants diverge in powders and level ranges.
- `encoding.ts` and `crafting.ts` are especially sensitive because they preserve cross-page interoperability.

## Related Docs

- [../architecture/state-and-data.md](../architecture/state-and-data.md)
- [sharing-and-persistence.md](sharing-and-persistence.md)
- [../hotspots/damage-and-encoding.md](../hotspots/damage-and-encoding.md)
