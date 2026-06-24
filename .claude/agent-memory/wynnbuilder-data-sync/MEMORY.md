# WynnBuilder Data Sync — Memory Index

- [Data source mapping (CRITICAL)](data-source-mapping.md) — production = WB BETA repo, legacy = WB prod repo, public/data/beta is orphaned
- [Reference repo paths and versions](reference-paths.md) — where reference data lives and how to find latest version dir
- [Sets handling](sets-handling.md) — production reads embedded items.json sets (raw names); calc translates at runtime; only legacy needs separate sets.json
- [Unused reference files](unused-files.md) — dps_data.json and encoding_consts.json are NOT used by the project
- [Parser format compatibility](parser-compat.md) — reference WB JSON is drop-in compatible; parser handles displayName + raw stat translation
- [Calc: stats/EHP/defense/HPR/SP](calc-stats-ehp.md) — EHP/HPR/def formulas verified EQUIVALENT (numeric); SP solver algorithm diverges (UNCLEAR)
- [Encoding version map](encoding-version-map.md) — WB binary hash layout, 13-bit item IDs, wynn_version_names index 34=2.2.1.0; our hardcoded wynnVersionId 24 is intentional & tolerant
- [Spell cost & aspect scoring](spell-cost-and-aspect-scoring.md) — WB getSpellCost in shared_game_stats.js (ours equivalent); our aspectScoring.ts is an own raid-pool tool, not WB aspect app
- [Atree logic architecture](atree-logic-architecture.md) — core scaling math is in js/solver/pure/utils.js; our side has TWO spell pipelines (builder atreeEffects vs solver/combo); beta effect features per ability
