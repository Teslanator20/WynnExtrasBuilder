---
name: data-source-mapping
description: CRITICAL — which project data dir maps to which reference repo. Production is fed by the BETA repo, not prod.
metadata:
  type: project
---

The project's DataSource type is `'production' | 'legacy'` (see src/store/dataStore.ts). The `'beta'` source was REMOVED (commit d971add "remove beta data source").

**Actual sync mapping (verified, NOT what task prompts assume):**

- **`public/data/*.json`** (the LIVE `production` source) is sourced from the **WB BETA repo** `~/claude/reference/wynnbuilder-beta/`. Loader: src/data/useLoadData.ts basePath `/data`, cachePrefix `fruma_v4_`. History: commit 8857c0a "Fruma migration: promote beta data to production", d971add "Update all game data to WB baseline 2.2.0.21".
- **`public/data/legacy/*.json`** (the `legacy` source) is sourced from the **WB PRODUCTION repo** `~/claude/reference/wynnbuilder/` (was at 2.1.6.0). items/aspects/majid/recipes/tomes were byte-identical to ref prod 2.1.6.0; legacy atree.json and ingreds.json DIFFER (reformatted/larger ingreds 970KB vs 392KB — investigate before ever touching legacy).
- **`public/data/beta/*.json`** is ORPHANED/DEAD — no longer loaded by any code path. Do NOT sync it unless the user explicitly revives a beta route.

**Why:** the team promoted beta-line content to be the default builder data ("Fruma migration").
**How to apply:** When asked to "sync production data," pull and copy from `wynnbuilder-beta`. When asked to sync "legacy," that's the `wynnbuilder` (prod) repo — but be careful, legacy atree/ingreds were customized.
