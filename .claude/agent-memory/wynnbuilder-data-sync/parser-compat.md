---
name: parser-compat
description: Reference WB JSON is drop-in compatible with the project parser; extra displayName field is handled.
metadata:
  type: project
---

Reference WB data files are the SAME `{"items":[...]}` / `{"tomes":[...]}` / array formats the parser (src/data/parser.ts) already consumes. Drop-in copy works.

- Reference `2.2.1.0` adds a `displayName` field on items/ingreds that older project data lacked. Parser already handles via `raw.displayName || raw.name` (parser.ts:433) — not a discrepancy, no code change needed.
- ingreds.json is a bare top-level array (not wrapped in an object).
- All raw stat-name translation is centralized in `RAW_STAT_TO_ID` / `RAW_ID_TO_NAME` (parser.ts:387). Human-readable names downstream. A naming-convention difference between our IDs and WB raw names is EXPECTED, never a logic discrepancy.

**How to apply:** When syncing data, a straight file copy is safe. No transform step required for production (sets ride embedded). Verify with `npm run build` (tsc) + `npm run test` after.
