---
name: sets-handling
description: How set bonuses are sourced and translated. Production needs NO separate sets.json.
metadata:
  type: project
---

WB `items.json` embeds sets under a top-level `.sets` key, in POSITIONAL format (array index = required item count; index 0 empty), with RAW stat names (e.g. sdPct, eDamPct).

- **Production path:** useLoadData.ts passes `rawItems.sets` directly into `parseSetsData` (parser.ts:650). Bonuses keep raw stat names. At calc time, stats.ts:275-282 applies `RAW_ID_TO_NAME[rawStat] ?? rawStat`, so raw-named set bonuses are translated to human-readable at runtime. => **No separate sets.json extraction is needed for production**; copying items.json wholesale carries sets along correctly.
- **Legacy path:** reads a SEPARATE `public/data/legacy/sets.json` (useLoadData.ts:51-52). This is the case where a sets.json file must exist.
- `parseSetsData` handles BOTH formats: legacy `{count, bonus}` objects and the positional raw-stat format.

**Why:** intentional design — runtime translation in stats.ts means the embedded raw-name sets just work.
**How to apply:** For a production data sync, do NOT hand-extract sets.json; just copy items.json. Only legacy/separate-file sources need a human-readable sets.json. The orphaned public/data/beta/sets.json is dead.
