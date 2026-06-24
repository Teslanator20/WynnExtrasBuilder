---
name: unused-files
description: Reference data files the project does NOT consume — skip them in syncs.
metadata:
  type: project
---

`dps_data.json` and `encoding_consts.json` exist in every reference version dir but are NOT referenced anywhere in src/ or public/ (grep clean). The project copied dps_data.json/encoding_consts.json into public/data/ at some point but nothing loads them.

**How to apply:** Skip these two files during data syncs unless the user adds code that reads them. useLoadData.ts only fetches: items, tomes, aspects, atree, recipes, ingreds, majid (+ sets.json for legacy).
