# Hotspot: Damage And Encoding

## What This Covers

- Why `damage.ts` and `encoding.ts` are core shared-risk modules
- The main exported behaviors that other routes depend on
- What tends to break when these files change

## Read This When

- You are touching damage math, spell costs, powder behavior, or build hashes
- You need to understand why many routes depend on the same small set of utilities

## Primary Entrypoints

- `src/calc/damage.ts`
- `src/calc/encoding.ts`
- `src/calc/atreeEffects.ts`
- `src/calc/crafting.ts`

## `damage.ts`

Primary responsibilities:

- melee damage calculation
- spell damage calculation
- spell cost calculation
- attack-speed handling
- skillpoint-to-percentage translation
- powder application, including crafted ingredient powders

Why it matters:

- Builder damage display uses it directly.
- Compare uses it to compute per-build damage outputs.
- Any mismatch with parser or powder constants produces visible stat drift.

## `encoding.ts`

Primary responsibilities:

- local build encoding/decoding
- WynnBuilder hash import support
- crafted-item-aware reconstruction support
- ability tree bit decoding
- beta/production source detection from hashes

Why it matters:

- Builder share/import relies on it.
- Compare uses it for both local and external builds.
- Library, browse, and seq all depend on compatible decoding.

## Safe Edit Strategy

- Treat both files as cross-route contracts, not route-local helpers.
- Preserve backward compatibility unless you are explicitly migrating stored/shared hashes.
- Prefer adding targeted tests before changing edge-case behavior.
- Check for beta/production differences whenever powders, levels, or ability tree state are involved.

## Common Edit Risks

- Breaking crafted-item reconstruction paths
- Drifting from parser assumptions about IDs or item shape
- Changing local hash output without updating all decode consumers
- Fixing a builder-specific bug while silently breaking compare or library import

## Related Docs

- [../reference/data-and-calculation.md](../reference/data-and-calculation.md)
- [../reference/sharing-and-persistence.md](../reference/sharing-and-persistence.md)
