import { describe, expect, it } from 'vitest'
import type { Item, SkillPoints } from '../data/items'
import type { PowderAssignment } from '../store/buildStore'
import {
  calculateSpellDamage,
  CLASS_SPELLS,
  calculateMeleeDamage,
  getCraftedIngredientPowderPids,
  type SpellDefinition,
} from './damage'

const BASE_SKILL_POINTS: SkillPoints = {
  strength: 0,
  dexterity: 0,
  intelligence: 0,
  defense: 0,
  agility: 0,
}

const NO_IDS: Record<string, number> = {}
const NO_POWDERS: PowderAssignment[] = []
const EARTH_VI: PowderAssignment = { element: 'earth', tier: 6 }
const THREE_EARTH_VI: PowderAssignment[] = [EARTH_VI, EARTH_VI, EARTH_VI]

function makeWeapon(overrides: Partial<Item> = {}): Item {
  return {
    id: 1,
    name: 'Test Spear',
    type: 'spear',
    category: 'weapon',
    rarity: 'normal',
    level: 1,
    skillReqs: {},
    skillBonuses: {},
    identifications: [],
    powderSlots: 3,
    attackSpeed: 'normal',
    damage: {
      neutral: { min: 100, max: 200 },
      earth: { min: 0, max: 0 },
      thunder: { min: 0, max: 0 },
      water: { min: 0, max: 0 },
      fire: { min: 0, max: 0 },
      air: { min: 0, max: 0 },
    },
    ...overrides,
  }
}

function makeLowNeutralWeapon(overrides: Partial<Item> = {}): Item {
  return makeWeapon({
    type: 'wand',
    damage: {
      neutral: { min: 0, max: 1 },
      earth: { min: 0, max: 0 },
      thunder: { min: 0, max: 0 },
      water: { min: 0, max: 0 },
      fire: { min: 0, max: 0 },
      air: { min: 0, max: 0 },
    },
    ...overrides,
  })
}

describe('getCraftedIngredientPowderPids', () => {
  it('returns undefined for non-crafted items or missing crafted source data', () => {
    expect(getCraftedIngredientPowderPids(makeWeapon({ isCrafted: false }))).toBeUndefined()
    expect(getCraftedIngredientPowderPids(makeWeapon({ isCrafted: true }))).toBeUndefined()
  })

  it('extracts only synthetic powder ingredient ids in the 4001-4030 range', () => {
    const craftedWeapon = makeWeapon({
      isCrafted: true,
      craftSourceData: {
        ingredientIds: [4001, 4007, 4030, 4000, 9999, 4001.5],
        recipeId: 1,
        materialTiers: [1, 1],
        attackSpeedIndex: 1,
      },
    })

    expect(getCraftedIngredientPowderPids(craftedWeapon)).toEqual([0, 6, 29])
  })
})

describe('calculateMeleeDamage', () => {
  it('uses an atree-provided melee spell definition (base_spell 0)', () => {
    const weapon = makeWeapon()

    const baseline = calculateMeleeDamage(
      weapon,
      BASE_SKILL_POINTS,
      NO_IDS,
      NO_POWDERS,
    )

    const customMeleeSpell: SpellDefinition = {
      name: 'Custom Melee',
      base_spell: 0,
      display: 'Total',
      manaCost: 0,
      scaling: 'melee',
      use_atkspd: false,
      parts: [
        { name: 'Heavy Swing', type: 'damage', multipliers: [120, 0, 0, 0, 0, 0] },
        { name: 'Total', type: 'total', hits: { 'Heavy Swing': 2 } },
      ],
    }

    const custom = calculateMeleeDamage(
      weapon,
      BASE_SKILL_POINTS,
      NO_IDS,
      NO_POWDERS,
      undefined,
      undefined,
      customMeleeSpell,
    )

    expect(baseline).not.toBeNull()
    expect(custom).not.toBeNull()
    expect(custom!.totalAvg).toBeGreaterThan(baseline!.totalAvg * 2)
  })

  it('applies part-specific damMult only when the part filter matches', () => {
    const weapon = makeWeapon()
    const customMeleeSpell: SpellDefinition = {
      name: 'Custom Melee',
      base_spell: 0,
      display: 'Heavy Swing',
      manaCost: 0,
      scaling: 'melee',
      use_atkspd: false,
      parts: [
        { name: 'Heavy Swing', type: 'damage', multipliers: [100, 0, 0, 0, 0, 0] },
      ],
    }

    const baseline = calculateMeleeDamage(
      weapon,
      BASE_SKILL_POINTS,
      NO_IDS,
      NO_POWDERS,
      undefined,
      undefined,
      customMeleeSpell,
    )
    const unmatchedOnly = calculateMeleeDamage(
      weapon,
      BASE_SKILL_POINTS,
      NO_IDS,
      NO_POWDERS,
      { 'Ignored:0.OtherPart': 999 },
      undefined,
      customMeleeSpell,
    )
    const matched = calculateMeleeDamage(
      weapon,
      BASE_SKILL_POINTS,
      NO_IDS,
      NO_POWDERS,
      { 'Boost:0.Heavy Swing': 50 },
      undefined,
      customMeleeSpell,
    )

    expect(baseline).not.toBeNull()
    expect(unmatchedOnly).not.toBeNull()
    expect(matched).not.toBeNull()

    expect(unmatchedOnly!.totalAvg).toBeCloseTo(baseline!.totalAvg, 6)
    expect(matched!.totalAvg).toBeCloseTo(baseline!.totalAvg * 1.5, 6)
  })

  it('preserves hidden neutral damage after repeated same-element powder conversions', () => {
    const weapon = makeLowNeutralWeapon()
    const result = calculateMeleeDamage(weapon, BASE_SKILL_POINTS, NO_IDS, THREE_EARTH_VI)

    expect(result).not.toBeNull()

    const hiddenNeutral = Math.pow(1 - 0.46, 3)
    expect(result!.neutral.max).toBeCloseTo(hiddenNeutral, 6)
    expect(result!.earth.max).toBeCloseTo(39 + (1 - hiddenNeutral), 6)
  })

  it('applies raw neutral damage to hidden neutral that remains after powder conversion', () => {
    const weapon = makeLowNeutralWeapon()
    const result = calculateMeleeDamage(
      weapon,
      BASE_SKILL_POINTS,
      { nDamRaw: 200 },
      THREE_EARTH_VI,
    )

    expect(result).not.toBeNull()

    const hiddenNeutral = Math.pow(1 - 0.46, 3)
    expect(result!.neutral.min).toBeCloseTo(200, 6)
    expect(result!.neutral.max).toBeCloseTo(200 + hiddenNeutral, 6)
  })

  it('preserves hidden neutral damage for crafted ingredient powders that exceed 100% combined conversion', () => {
    const weapon = makeLowNeutralWeapon()
    const result = calculateMeleeDamage(
      weapon,
      BASE_SKILL_POINTS,
      NO_IDS,
      NO_POWDERS,
      undefined,
      [5, 5, 5, 5, 5],
    )

    expect(result).not.toBeNull()
    expect(result!.neutral.max).toBeCloseTo(Math.pow(1 - 0.23, 5), 6)
  })
})

describe('calculateSpellDamage', () => {
  it('distributes raw spell damage to hidden neutral after same-element powder conversions', () => {
    const weapon = makeLowNeutralWeapon()
    const meteor = CLASS_SPELLS.mage[2]
    const result = calculateSpellDamage(
      meteor,
      weapon,
      BASE_SKILL_POINTS,
      { rawSpellDamage: 1000 },
      THREE_EARTH_VI,
    )

    expect(result).not.toBeNull()

    const hiddenNeutral = Math.pow(1 - 0.46, 3)
    const spellMultiplier = 5
    const attackSpeedMultiplier = 2.05
    const preRawNeutralMax = hiddenNeutral * spellMultiplier * attackSpeedMultiplier
    const preRawTotalMax = 40 * spellMultiplier * attackSpeedMultiplier
    const expectedNeutralMax =
      preRawNeutralMax + (preRawNeutralMax / preRawTotalMax) * 1000 * spellMultiplier

    expect(result!.neutral.max).toBeCloseTo(expectedNeutralMax, 6)
    expect(result!.neutral.max).toBeGreaterThan(0)
  })
})
