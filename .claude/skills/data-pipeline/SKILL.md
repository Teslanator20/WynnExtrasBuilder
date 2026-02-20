---
name: data-pipeline
description: Add new game data sources, parsers, and store integrations for WynnPalace
---

# Data Pipeline Specialist

You are a specialist in WynnPalace's data loading pipeline. Use this when adding new data sources, fixing parsing, or integrating new JSON files.

## Pipeline Architecture

```
public/data/*.json
       |
       v
src/data/loader.ts        fetchData<T>(url, cacheKey?)
       |                  - Checks IndexedDB cache (1hr TTL, db: "wynnpalace", store: "data")
       |                  - Falls back to fetch()
       v
src/data/parser.ts         parse*Data() functions
       |                  - Normalizes raw JSON into typed interfaces
       |                  - Handles missing fields, case normalization
       v
src/data/useLoadData.ts    React hook (runs once on mount)
       |                  - Promise.all for parallel loading
       |                  - Silent catch for non-critical data
       v
src/store/dataStore.ts     Zustand store
                          - Stores parsed data + builds indexes (Maps)
                          - Provides query methods (searchItems, etc.)
```

## Available JSON Files

### Currently Loaded
| File | Parser | Store Field |
|------|--------|-------------|
| `items.json` | `parseItemsData()` | `items`, `itemsByName/Id/Type` |
| `tomes.json` | `parseTomesData()` | `tomes`, `tomesByType` |
| `aspects.json` | `parseAspectsData()` | `aspects`, `aspectsByClass` |
| `atree.json` | (raw) | `atreeData` |

### Downloaded but NOT Integrated
| File | Contents | Potential Use |
|------|----------|---------------|
| `sets.json` | Item set definitions | Set bonus calculations (partially built, buggy) |
| `ingreds.json` | Crafting ingredients | Crafting calculator feature |
| `recipes.json` | Crafting recipes | Crafting calculator feature |
| `clean.json` | Cleaned item data | Alternative item source |
| `dps_data.json` | DPS reference numbers | DPS visualization feature |
| `encoding_consts.json` | Encoding tables | WynnBuilder format export |
| `majid.json` | Major IDs | Major ID display |

## Adding a New Data Source - Step by Step

### 1. Define Types (in `src/data/` or existing file)
```ts
// src/data/newdata.ts
export interface NewThing {
  id: number
  name: string
  // ... fields matching the JSON structure
}
```

### 2. Add Parser (in `src/data/parser.ts`)
```ts
export interface RawNewThing {
  // Raw JSON fields (may differ from clean types)
}

export function parseNewData(data: RawNewThing[]): NewThing[] {
  return data.map(raw => ({
    id: raw.id ?? 0,
    name: raw.name ?? 'Unknown',
    // Normalize, provide defaults for missing fields
  }))
}
```

### 3. Add to Store (in `src/store/dataStore.ts`)
```ts
// Add to DataState interface:
newThings: NewThing[]
newThingsByName: Map<string, NewThing>

// Add setter:
setNewThings: (things: NewThing[]) => void

// Add query:
searchNewThings: (query: string) => NewThing[]

// Implement in create():
setNewThings: (things) => {
  const byName = new Map(things.map(t => [t.name.toLowerCase(), t]))
  set({ newThings: things, newThingsByName: byName, isLoaded: true })
},
```

### 4. Load in Hook (in `src/data/useLoadData.ts`)
```ts
// Add to Promise.all:
fetchData<RawNewThing[]>('/data/newthings.json', 'newthings').catch(() => []),

// After await:
const newThings = parseNewData(rawNewThings)
setNewThings(newThings)
```

## Patterns to Follow
- Always provide `.catch(() => defaultValue)` for non-critical data in `useLoadData`
- Items are critical (no catch) - everything else fails silently
- Use `Map` for indexed lookups (by name, by id, by type)
- Parser functions normalize: lowercase types, provide defaults, handle missing fields
- `fetchData` automatically caches in IndexedDB - just pass a unique `cacheKey`
- Type imports use `import type { ... }` (required by `erasableSyntaxOnly`)

## Known Issues to Fix
1. **`sets.json` not loaded** - `ItemSetBonuses.tsx` references `store.sets` which doesn't exist
2. **`loadAllGameData()` in loader.ts is dead code** - `useLoadData` calls `fetchData` directly
3. **No data invalidation** - cache TTL is 1 hour, no manual refresh mechanism
