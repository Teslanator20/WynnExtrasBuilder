---
name: wynnbuilder-reference
description: Cross-reference WynnBuilder's implementation when porting features or verifying calculations
---

# WynnBuilder Reference Checker

Use this skill when you need to compare WynnPalace's implementation against the original WynnBuilder, port a new feature, or verify calculation accuracy.

## WynnBuilder Source

Repository: `wynnbuilder.github.io` on GitHub (https://github.com/wynnbuilder/wynnbuilder.github.io)

### Key Source Files
| WynnBuilder File | WynnPalace Equivalent | Status |
|------------------|----------------------|--------|
| `damage_calc.js` | `src/calc/damage.ts` | Ported (melee + spells) |
| `build_utils.js` | `src/calc/damage.ts` + `stats.ts` | Partially ported |
| `utils.js` | `src/utils/format.ts` | Partially ported |
| `load.js` | `src/data/loader.ts` | Rewritten (IDB cache) |
| `custom.js` | Not implemented | Custom item creator |
| `crafter.js` | Not implemented | Crafting calculator |
| `sq2bs.js` | `src/calc/encoding.ts` | Import done, export missing |
| `skillpoints.js` | `src/calc/skillpoints.ts` | Basic greedy (WB has better optimizer) |
| `display.js` | Various components | Partial |

## How to Cross-Reference

### Step 1: Fetch the WynnBuilder source
```bash
# View a specific file from the repo
gh api repos/wynnbuilder/wynnbuilder.github.io/contents/<filename> --jq '.content' | base64 -d
```

### Step 2: Identify the relevant function
WynnBuilder uses global functions. Common patterns:
- `skillPointsToPercentage(skp)` - same name in both
- `computeMeleeDamage()` → our `calculateMeleeDamage()`
- `computeSpellDamage()` → our `calculateSpellDamage()`

### Step 3: Compare line by line
Focus on:
- Constant values (multipliers, rates)
- Order of operations (multiply then add vs add then multiply)
- Rounding behavior (`round_near` vs `Math.round`)
- Edge cases (0 skill points, no weapon, missing IDs)

## Encoding Format Reference

### WynnBuilder URL Format
Base URL: `https://wynnbuilder.github.io/#version_hash`

**Binary format (v12+):**
- Version byte (12+)
- Item IDs as variable-length bit sequences
- Skill points packed in 7-bit segments
- Powder specs in 5-bit chunks (element 3 bits + tier 2 bits + 1)

**Legacy format (v3-v11):**
- Base64 alphabet: `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-`
- Fixed-width fields per item (2 chars = 12 bits)
- 9 equipment slots + skill points + powders + level

### Our Format
- Base64 alphabet: `ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_`
- Custom binary layout in `src/calc/encoding.ts`

## Feature Parity Checklist

When porting a feature:
1. Find the WynnBuilder source file on GitHub
2. Read our equivalent file to understand current state
3. Identify exact formulas, constants, and edge cases
4. Port with identical math (don't "improve" formulas)
5. Test with a known build URL - import from WynnBuilder, verify numbers match
6. Document any intentional deviations in code comments

## Common Gotchas
- WynnBuilder uses 0-indexed element arrays; we use named keys (earth/thunder/water/fire/air)
- WynnBuilder's `round_near` has an epsilon of 0.00000001 - use the same
- Powder damage adds to weapon base ranges, not as a separate multiplier
- Intelligence spell cost reduction uses a different scaling than damage bonus
- Some IDs are percentage-based (`sdPct`) vs raw (`sdRaw`) - don't mix them
- Attack speed is a property of the weapon item, not the build
