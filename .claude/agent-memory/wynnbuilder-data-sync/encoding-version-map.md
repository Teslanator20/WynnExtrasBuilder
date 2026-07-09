---
name: encoding-version-map
description: WB binary hash version field meaning, bit layout, and the wynn_version_names index mapping vs our hardcoded wynnVersionId
metadata:
  type: project
---

WB binary build hash layout (beta repo, `js/core/build_encode.js` + `build_decode.js`, constants in `data/<ver>/encoding_consts.json`). Restructured: encode/decode now in `js/core/`, no longer `js/builder/`.

**Header:** 6-bit VECTOR_FLAG (0xC=12) + 10-bit `wynn_version_id` (VERSION_BITLEN=10). First B64 char value >11 ⇒ binary; ≤11 ⇒ legacy `v_data` string.

**Bit lengths (encoding_consts.json, stable across 2.2.0.31 → 2.2.1.0):** ITEM_ID_BITLEN=13, EQUIPMENT_KIND BITLEN=2, EQUIPMENT_NUM=9, TOME_NUM=14, TOME_ID_BITLEN=8, NUM_ASPECTS=5, ASPECT_ID_BITLEN=5, ASPECT_TIER_BITLEN=2 (stored as tier-1), SP_TYPES=5, MAX_SP_BITLEN=12, LEVEL_BITLEN=7, MAX_LEVEL=121, POWDER_TIERS=7, POWDER_ID_BITLEN=6, POWDER_WRAPPER_BITLEN=2. **Note: project CLAUDE.md says "16-bit item IDs" — that is WRONG/outdated; both ref and ours use 13.**

**Section order:** header → equipment(9, weapon LAST at WB index 8, powders interleaved on slots 0,1,2,3,8) → tomes → skillpoints → level → aspects → atree (DFS bits, remaining).

**wynn_version_names** — post-Fruma-merge the canonical list is in the PROD repo `js/load_item.js:201`. WB RENUMBERED it in the Fruma merge (commit e0eeae2, 2026-07-08): now 33 entries, index 23=`2.1.6.0`, 24=`2.2.0.0`, 31=`2.2.1.0`, **index 32=`2.2.2.0`=WYNN_VERSION_LATEST**. The old beta index 34 (`2.2.1.0`) is past the list end now — WB rejects such hashes. Ids below LATEST decode fine but trigger WB's "older version" prompt.

**Our side** (`src/data/powders.ts` getGameConstants): `wynnVersionId: 32` (production, = 2.2.2.0, synced 2026-07-09) / `23` (legacy). Our decoder branches `>=24 ? production : legacy` (tolerant), so old emitted hashes (24/31) still decode. Test guard: encoding.test.ts asserts emitted version byte === 32. Reference-decoder proof script: session scratchpad `wb_decode_proof.cjs` (+ esbuild bundle `encoding.cjs`, rebuild with `npx esbuild src/calc/encoding.ts --bundle --format=cjs --platform=node`). See [[data-source-mapping]].

**Crafted blob (CR-):** 1-bit legacy flag + 7-bit version(=2) + 6×12-bit ingredient ids + 12-bit recipe + 2×3-bit (tier-1) + 4-bit atkSpeedIndex, padded to 6-bit boundary. Matches `readCraftedBits`/`writeCraftedBits` in our encoding.ts.

Spot-check (2026-06-24): constructed binary hash `CY0b1000000000000000000m+02` (helmet WB#100, weapon WB#250, v34) → our `decodeWynnBuilderHash` returned itemIds `[100,null,null,null,250,...]` (weapon correctly remapped WB slot 8 → our slot 4), level 121, production. Round-trip correct.
