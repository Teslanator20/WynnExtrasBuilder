# WynnBuilder Data Sync — Memory Index

- [Data source mapping (CRITICAL)](data-source-mapping.md) — production = WB BETA repo, legacy = WB prod repo, public/data/beta is orphaned
- [Reference repo paths and versions](reference-paths.md) — where reference data lives and how to find latest version dir
- [Sets handling](sets-handling.md) — production reads embedded items.json sets (raw names); calc translates at runtime; only legacy needs separate sets.json
- [Unused reference files](unused-files.md) — dps_data.json and encoding_consts.json are NOT used by the project
- [Parser format compatibility](parser-compat.md) — reference WB JSON is drop-in compatible; parser handles displayName + raw stat translation
