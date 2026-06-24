---
name: atree-logic-architecture
description: How atree effect logic is split across reference (beta) and our codebase; two parallel spell pipelines on our side
metadata:
  type: project
---

Ability-tree / spell-effect LOGIC reconciliation (beta line, 2.2.1.0).

**Reference (beta) file layout after the js/ restructure:**
- `js/game/atree.js` — spell collection (`atree_collect_spells`, lines ~879-1049), raw_stat non-toggle collector (`atree_raw_stats`, ~1057), slider/toggle UI discovery (`atree_make_interactives`, ~640-748), effect-type schema doc (lines 36-134).
- `js/solver/pure/utils.js` — **the core pure scaling math**: `atree_compute_scaling` (line 39) handles toggle raw_stat + stat_scaling (slider & non-slider, multiplicative, requirement, max clamp, positive/round). `atree_translate` (line 21) resolves `"id.prop"` refs. This is THE file to diff for scaling logic, not atree.js.
- `js/game/shared_constants.js` — `_ASPELL_META` set (line 92): reserved add_spell_prop keys; any numeric key NOT in this set is additively merged onto the spell object (hp_cost, corruption_rate, etc.).
- `js/game/build_utils.js:57` — `damageClasses = ["Neutral","Earth","Thunder","Water","Fire","Air"]` (capitalized full names) used by `convert_spell_conv` via `damageClasses.indexOf(conversion)`.

**Effect-type set is identical on both sides:** replace_spell, add_spell_prop, convert_spell_conv, raw_stat, stat_scaling. No NEW effect-type strings in 2.2.1.0. (manaSimulation also reads non-atree effect types buff_state/trigger/regen from the data — separate health-sim feature.)

**Our side has TWO parallel spell pipelines — important:**
1. **Builder pipeline** = `src/calc/atreeEffects.ts` (`applyAtreeEffects`) → typed `SpellDefinition`/`SpellPart` (damage.ts). Used by BuilderPage display (SpellDisplay, StatDisplay, BuffsPanel sliders). This path STRIPS unknown spell-level keys (mana_derived_from/hp_cost/corruption_rate) and does NOT handle slider `requirement`, `slider_min` off-detent, `slider_max_mult`, `combo_only`, or `powder_special` base_spell.
2. **Solver/combo pipeline** = `src/calc/comboDamage.ts` + `manaSimulation.ts` + `boostRegistry.ts`, operating on raw `atreeMerged` effect objects and `any`-typed spells (uses `spell.cost`, `spell.mana_derived_from`, reads `effect.hp_cost`/`slider_min` directly). This path DOES handle mana_derived_from, hp_cost, slider_min (mana sim).

**Per-part damMult IS supported** in damage.ts: keys like `damMult.Judrajim:10.Scaled Tick` are matched against `partFilterId = ${spell.base_spell}.${part.name}` (damage.ts:1179, 1056). Judrajim multiplicative slider works end-to-end in builder IF the slider value flows through.

**2.2.1.0 abilities exercising beta-only features (verified in data):**
- mana_derived_from: Archer Crepuscular Ray, Assassin Malicious Mockery/Bamboozle, Shaman Eldritch Call/Hummingbirds' Song/Blood Sorrow (6 total)
- hp_cost + corruption_rate: Warrior Massacre, Mindless Slaughter
- slider_min: Warrior Blood Pact (slider_min 15, slider_max 25)
- combo_only: Shaman Exploding Puppets
- multiplicative slider: Mage Judrajim, Assassin Swan Dive
- powder_special base_spell: Warrior Massacre, Mindless Slaughter
- convert_spell_conv: ZERO uses in 2.2.1.0 (legacy; our CONVERSION_ELEMENTS uses lowercase keys, ref uses capitalized damageClasses — latent casing mismatch, moot for current data)

See [[reference-paths]], [[parser-compat]].
