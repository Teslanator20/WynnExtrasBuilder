---
name: data-source-mapping
description: CRITICAL — which project data dir maps to which reference repo. Production is fed by the BETA repo, not prod.
metadata:
  type: project
---

The project's DataSource type is `'production' | 'legacy'` (see src/store/dataStore.ts). The `'beta'` source was REMOVED (commit d971add "remove beta data source").

**Actual sync mapping (verified, NOT what task prompts assume):**

- **`public/data/*.json`** (the LIVE `production` source): since WB merged Fruma into its PRODUCTION repo (wynnbuilder.github.io commit e0eeae2 "FRUMA!!!!!", 2026-07-08), sync from **`~/claude/reference/wynnbuilder/`** `data/<latest>/` — as of 2026-07-09 that is `2.2.2.0` and is NEWER than the beta repo's same-named dir (beta's 2.2.2.0 from 07-07 differs in atree/aspects/majid; prod repo wins). Loader: src/data/useLoadData.ts basePath `/data`, cachePrefix `fruma_v5_` (bump on every data sync). Historically this dir was fed from the beta repo (commit 8857c0a "Fruma migration", d971add "2.2.0.21").
- **`public/data/legacy/*.json`** (the `legacy` source) is sourced from the **WB PRODUCTION repo** `~/claude/reference/wynnbuilder/` (was at 2.1.6.0). items/aspects/majid/recipes/tomes were byte-identical to ref prod 2.1.6.0; legacy atree.json and ingreds.json DIFFER (reformatted/larger ingreds 970KB vs 392KB — investigate before ever touching legacy).
- **`public/data/beta/*.json`** is ORPHANED/DEAD — no longer loaded by any code path. Do NOT sync it unless the user explicitly revives a beta route.

**Why:** the team promoted beta-line content to be the default builder data ("Fruma migration").
**How to apply:** When asked to "sync production data," pull and copy from `wynnbuilder-beta`. When asked to sync "legacy," that's the `wynnbuilder` (prod) repo — but be careful, legacy atree/ingreds were customized.
