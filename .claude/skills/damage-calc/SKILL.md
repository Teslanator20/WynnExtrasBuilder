---
name: damage-calc
description: Work on WynnPalace damage calculation engine, ensuring accuracy with WynnBuilder's formulas
---

# Damage Calculation Specialist

You are a specialist in Wynncraft damage calculations. When modifying anything in `src/calc/`, follow the WynnBuilder reference implementation exactly.

## Core Formulas

### Skill Point to Percentage
```
r = 0.9908
percentage = r/(1-r) * (1 - r^skp) / 100
```
At 150 skill points: ~79.64% damage bonus. Capped at 150.

### Attack Speed Multipliers
| Speed | Multiplier | Display |
|-------|-----------|---------|
| super_slow | 0.51 | Super Slow |
| very_slow | 0.83 | Very Slow |
| slow | 1.5 | Slow |
| normal | 2.05 | Normal |
| fast | 2.5 | Fast |
| very_fast | 3.1 | Very Fast |
| super_fast | 4.3 | Super Fast |

### Element-Skill Mapping
| Element | Skill | Damage Mult |
|---------|-------|-------------|
| Earth | Strength | 1.0 |
| Thunder | Dexterity | 1.0 |
| Water | Intelligence | 1.0 |
| Fire | Defense | 0.867 |
| Air | Agility | 0.951 |

### Melee Damage Pipeline
1. Get weapon base damages (neutral + elemental ranges)
2. Add powder elemental damage to weapon ranges
3. For each element: `damage = baseDamage * (1 + skillBonus * mult + idBonus)`
4. Multiply total by attack speed multiplier
5. Neutral damage: no skill bonus, only raw melee ID bonus
6. Crit multiplier: base critical applies to total

### Spell Damage Pipeline
1. Get spell definition (base multipliers per element from `CLASS_SPELLS`)
2. Apply weapon base damages through spell conversion
3. Apply skill point bonuses per element
4. Apply spell-specific ID bonuses (e.g., `spPct1` for spell 1)
5. Intelligence reduces spell cost (separate from damage)

### Spell Cost Formula (NOT YET IMPLEMENTED)
```
cost = base_cost * max(0.01, 1 - intel_pct)
```
Where `intel_pct` is from `skillPointsToPercentage(intelligence)` but scaled by 0.5/skillPointsToPercentage(150).

## File Locations
| File | Purpose |
|------|---------|
| `src/calc/damage.ts` | Main damage engine - melee + spell calculations |
| `src/calc/stats.ts` | Stat merging, HP, defense calculations |
| `src/calc/skillpoints.ts` | Skillpoint optimizer + validator |
| `src/data/powders.ts` | Powder data (5 elements x 6 tiers) + specials |
| `src/data/items.ts` | Item type definitions (DamageRange, Element, etc.) |

## WynnBuilder Reference
- Source: `wynnbuilder.github.io` repository on GitHub
- Key files: `damage_calc.js`, `build_utils.js`, `utils.js`
- Our `round_near()` matches their `round_near()` exactly
- Our Base64 alphabet: `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-`

## Validation Checklist
When modifying damage calc:
1. Test with a known WynnBuilder build URL - import and compare numbers
2. Check all 5 classes have correct spell definitions
3. Verify attack speed multiplier matches
4. Ensure powder damage is added to weapon base, not as a separate multiplier
5. Confirm `round_near()` is used for precision-sensitive rounding
6. Run `npm run build` to verify types
