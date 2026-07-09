---
name: calc-stats-ehp
description: Stats/EHP/defense/HPR/skillpoint reconciliation map between WB beta repo and our calc engine; known-equivalent formulas
metadata:
  type: project
---

Stats/EHP/defense/HPR + skillpoint reconciliation (verified against beta repo commit ac2902d, data 2.2.1.0).

**Why:** Recurring CALC RECONCILIATION audits of the STATS/EHP domain. Avoid re-flagging known-equivalent formulas.
**How to apply:** Use this map to locate logic; treat the listed items as EQUIVALENT unless the reference formula text itself changes.

## Where the logic lives
- Reference (beta, restructured `js/game/`):
  - `shared_game_stats.js:84` `getDefenseStats()` — EHP/EHPR/def%/agi%/elem-def core math
  - `shared_game_stats.js:15` `classDefenseMultipliers` (relik .60, bow .70, wand .80, dagger/spear 1.0)
  - `build_utils.js:8` `skillPointsToPercentage` (geometric series, r=0.9908, cap 150)
  - `build_utils.js:23` `skillpoint_final_mult = [1,1,0.5/sptp(150),0.867,0.951]` (def idx3=0.867, agi idx4=0.951)
  - `build_utils.js:44` `levelToHPBase = 5*level+5`; `build_utils.js:31` `levelToSkillPoints`
  - `build_utils.js:347` `createBaseStatmap` sets `agiDef=90`, hp=levelToHPBase
  - `game_rules.js` SP_TOTAL_CAP=200, SP_PER_ATTR_CAP=100, MAX_PLAYER_LEVEL=121, SP_PERCENTAGE_RATE=0.9908, SP_PERCENTAGE_INPUT_CAP=150
  - `skillpoints.js` `calculate_skillpoints` — bitmask-DP cascade activation SP minimization
- Ours (human-readable names):
  - `src/calc/stats.ts:84` `getDefenseStats` equiv lives inline in `mergeEquipmentStats` (EHP block ~330-376)
  - `src/calc/damage.ts:34` `skillPointsToPercentage` (identical), `SKILLPOINT_DAMAGE_MULT=[1,1,1,0.867,0.951]` (note idx2=1, see below)
  - `src/calc/stats.ts:74` `getBaseHealth = 5*level+5`; `:414` `getMaxSkillPoints`
  - `src/calc/skillpoints.ts` `solveSkillPoints` — NOW ports WB cascade DP (`solveAssignment`); see resolved note below

## Verified EQUIVALENT (numeric spot-checks matched exactly)
- EHP, EHP-no-agi, def%, agi%, HPR, EHPR all match to the rounding. Ours rounds (presentation); ref does not.
- `agiDef` is constant 90 everywhere in ref (never mutated by armor/atree). Our hardcoded 90 is correct.
- `classDef` fallback 1.0 when no weapon — matches.
- defMult = (2 - classDef) then *= (1 - v/100) per atree defMult entry — matches.

## Known intentional naming divergences (always KEEP)
- `SKILLPOINT_DAMAGE_MULT` uses idx2=1 (intel) for DAMAGE; ref's `skillpoint_final_mult` idx2 = 0.5/sptp(150) is for SPELL COST only. Ref also keeps a separate `skillpoint_damage_mult=[1,1,1,0.867,0.951]`. Our single array = ref's damage array. EQUIVALENT.
- Elemental defence % IDs use British "earthDefence" in ours (parser RAW_ID_TO_NAME eDefPct->earthDefence); ref raw "eDefPct". Translation, not discrepancy.

## Skill-point solver: divergence RESOLVED (2026-06-24) — WB cascade DP ported
- Old `solveSkillPoints` was a brute-force equip-order permutation + `fixShouldPop` post-pass. Confirmed genuinely wrong on ~1.8% of real 2.2.1.0 builds (fuzzed): UNDER-assigned when a free NEGATIVE bonus (e.g. Shattered Aurora str/dex -40, Rustblood int -35; 293 such items) drags an axis below a positive-bonus-with-req item's floor. `fixShouldPop` only checked final accumulated state, not per-item activation in order. Always errored "too low".
- FIX: ported ref `calculate_skillpoints` (js/game/skillpoints.js ~199-321) as internal `solveAssignment` in skillpoints.ts: `post_floor` (passive + bootstrap self-exclusion) + `_bt` backtracking with per-item activation demand `req - free - running_bonus` and the intermediate sustain loop `req + skp - free - running_bonus`.
- DELIBERATE divergence from ref (to preserve caller contract): ref returns null when attr > SP_PER_ATTR_CAP(100) or total > budget. Our `solveSkillPoints` must report the REAL minimum so SkillPointPanel can flag `overCapBySkill`/`overSupportedCapBySkill`(150)/`overBudgetBy`. So our port DROPS all cap/budget early-rejects; numerically identical to ref on every build ref accepts. `optimizeSkillPoints` still clamps to MAX_SUPPORTED_MANUAL_SP=150.
- Guild tome SP is folded into the DP as a free (no-req) item — equivalent to old behavior of seeding `current`.
- `equipOrder` in the result is now produced by the existing greedy `computeEquipOrder(equipment, assigned, guild)` (the DP explores all orders, has no single canonical one). No caller depends on the DP's internal order — only tests read equipOrder.
- Regression coverage in skillpoints.test.ts: int-axis trace expects 41 (was 27); over-cap-reports-real-minimum (no null); 2 controls. NOTE: the old "prefers under-100 / total 120" test was updated — DP finds the genuinely cheaper 110 (equip Unstable Ring first so its str+20 bonus frees the Starter Ring's str req). The old 120 was the suboptimal output of the buggy solver.
