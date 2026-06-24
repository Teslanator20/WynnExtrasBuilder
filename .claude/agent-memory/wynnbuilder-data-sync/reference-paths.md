---
name: reference-paths
description: Reference repo locations, latest version dirs, and the file set per version.
metadata:
  type: reference
---

- **WB production repo:** `~/claude/reference/wynnbuilder/` (upstream wynnbuilder.github.io). Latest data dir as of 2026-06-24: `data/2.1.6.0/`. Repo `js/` is FLAT (js/damage_calc.js, js/builder/build.js, js/display.js).
- **WB beta repo:** `~/claude/reference/wynnbuilder-beta/` (Alex-Guha/wynnbuilder-beta.github.io). Latest data dir as of 2026-06-24: `data/2.2.1.0/` (note: `baseline/` sorts after via -V, ignore it). Repo `js/` was RESTRUCTURED into subfolders: js/game/ (damage_calc.js, build.js, atree.js, build_utils.js, skillpoints.js), js/display/, js/core/, js/data/, js/pages/, js/solver/.

Find latest: `ls data/ | sort -V | tail -1` (but `baseline/` is a non-version dir that sorts last — pick the numeric one).

Versioned data files per dir: aspects.json, atree.json, dps_data.json, encoding_consts.json, ingreds.json, items.json (sets embedded), majid.json, recipes.json, tomes.json.
