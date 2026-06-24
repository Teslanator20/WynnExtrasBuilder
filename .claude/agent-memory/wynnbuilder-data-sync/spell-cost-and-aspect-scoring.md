---
name: spell-cost-and-aspect-scoring
description: Where WB spell-cost lives in the restructured beta repo, and that our aspectScoring.ts is an own-feature, not WB aspect application
metadata:
  type: project
---

**Spell/mana cost (WB):** `getSpellCost`/`getBaseSpellCost`/`getUnclampedSpellCost` live in `js/game/shared_game_stats.js` (NOT display.js — display.js only renders the tooltip and calls getSpellCost). Formula:
`base = cost*(1 - skpToPct(int)*skillpoint_final_mult[2]); base += spRaw{bs}; base *= (1 + spPct{bs}/100); final = base*(1 + spPct{bs}Final/100); capped = max(1, final)`.
`skillpoint_final_mult` (`js/game/build_utils.js:23`) = `[1, 1, 0.5/skillPointsToPercentage(150), 0.867, 0.951]`. So index[2] (intel) = `0.5/skpToPct(150)`.

**Our side** `src/calc/damage.ts:calculateSpellCost` (~line 606) is EQUIVALENT: `intelReduction = 0.5*skpToPct(int)/skpToPct(150)`, then `base*(1-intelReduction)+spRaw`, `*(1+spPct)`, `*(1+spPctFinal)`, `max(1,...)`. Algebraically identical. Uses human-readable keys `spellCostPct{N}`/`spellCostRaw{N}` and `spPct{N}Final`. Classify spell-cost as EQUIVALENT.

**Aspects:** WB `js/game/aspects.js` is pure UI/compute-graph plumbing (autocomplete, tooltips, AspectAggregateNode validation: unique ids + single mythic). The numeric aspect-tier STAT application flows through atree effects, not aspects.js. encoding_consts: ASPECT_ID_BITLEN=5 (max id seen 29=Assassin in 2.2.1.0, fits 0-31), ASPECT_TIER_BITLEN=2, tier stored as tier-1.

**Our `src/calc/aspectScoring.ts` is NOT WB aspect application** — it is a WynnExtras-OWN raid loot-pool aspect-grinding score tool (TIER_THRESHOLDS/TIER_WEIGHTS for Mythic/Fabled/Legendary, RaidAspect/PlayerAspect from wynnExtrasApi, weekly/daily reset countdowns). Always classify INTENTIONAL / ours-only; never reconcile against WB.
