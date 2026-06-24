import { describe, expect, it } from 'vitest'
import type { Item } from '../data/items'
import type { EquipmentSlot } from '../store/buildStore'
import { optimizeSkillPoints, solveSkillPoints, validateSkillPoints } from './skillpoints'

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 1,
    name: 'Test Item',
    type: 'ring',
    category: 'accessory',
    rarity: 'normal',
    level: 1,
    skillReqs: {},
    skillBonuses: {},
    identifications: [],
    powderSlots: 0,
    ...overrides,
  }
}

function makeEquipment(overrides: Partial<Record<EquipmentSlot, Item | null>> = {}): Record<EquipmentSlot, Item | null> {
  return {
    helmet: null,
    chestplate: null,
    leggings: null,
    boots: null,
    weapon: null,
    ring1: null,
    ring2: null,
    bracelet: null,
    necklace: null,
    ...overrides,
  }
}

describe('solveSkillPoints', () => {
  it('returns the real over-100 requirement for the crafted chestplate case instead of a 500-SP sentinel', () => {
    const craftedChestplate = makeItem({
      id: 2,
      name: 'Decaying Heart Chestplate',
      type: 'chestplate',
      category: 'armor',
      rarity: 'crafted',
      level: 115,
      isCrafted: true,
      skillReqs: { strength: 96, dexterity: 122, defense: 44 },
      skillBonuses: { strength: 8, dexterity: 8 },
    })

    const result = solveSkillPoints(
      makeEquipment({ chestplate: craftedChestplate }),
      200,
    )

    expect(result.assigned).toEqual({
      strength: 96,
      dexterity: 122,
      intelligence: 0,
      defense: 44,
      agility: 0,
    })
    expect(result.totalAssigned).toBe(262)
    expect(result.overCapBySkill.dexterity).toBe(22)
    expect(result.overBudgetBy).toBe(62)
    expect(result.withinManualCap).toBe(false)
    expect(result.withinSupportedCap).toBe(true)
    expect(optimizeSkillPoints(makeEquipment({ chestplate: craftedChestplate }), 200)).toEqual(result.assigned)
  })

  // The cascade DP explores BOTH activation orders and picks the cheaper valid
  // one. Equipping the Unstable Ring first (paying dex110 directly) lets its
  // str+20 bonus satisfy the Starter Ring's str20 requirement for free, and its
  // dex-20 doesn't un-equip anything already on. True minimum is 110, not the
  // 120 the old permutation+fixShouldPop solver reported.
  it('finds the cheaper cascade order (Unstable first) instead of the naive equip order', () => {
    const starterRing = makeItem({
      id: 3,
      name: 'Starter Ring',
      type: 'ring',
      skillReqs: { strength: 20 },
      skillBonuses: { dexterity: 10 },
    })
    const unstableRing = makeItem({
      id: 4,
      name: 'Unstable Ring',
      type: 'ring',
      skillReqs: { dexterity: 110 },
      skillBonuses: { strength: 20, dexterity: -20 },
    })

    const result = solveSkillPoints(
      makeEquipment({ ring1: starterRing, ring2: unstableRing }),
      200,
    )

    expect(result.assigned).toEqual({
      strength: 0,
      dexterity: 110,
      intelligence: 0,
      defense: 0,
      agility: 0,
    })
    expect(result.withinManualCap).toBe(false)
    expect(result.totalAssigned).toBe(110)
    // The assignment is genuinely satisfiable in equip order.
    expect(validateSkillPoints(
      makeEquipment({ ring1: starterRing, ring2: unstableRing }),
      result.assigned,
    ).valid).toBe(true)
  })

  it('does not let weapon bonuses reduce the manual SP needed for other slots', () => {
    const dexRing = makeItem({
      id: 5,
      name: 'Dex Ring',
      type: 'ring',
      skillReqs: { dexterity: 100 },
    })
    const weapon = makeItem({
      id: 6,
      name: 'Bonus Spear',
      type: 'spear',
      category: 'weapon',
      attackSpeed: 'normal',
      damage: { neutral: { min: 1, max: 2 } },
      skillBonuses: { dexterity: 100 },
    })

    const result = solveSkillPoints(
      makeEquipment({ ring1: dexRing, weapon }),
      200,
    )

    expect(result.assigned.dexterity).toBe(100)
    expect(result.equipOrder.at(-1)?.slot).toBe('weapon')
  })

  it('reports real assignments above the supported cap and bounds optimizeSkillPoints to 150', () => {
    const impossibleRing = makeItem({
      id: 7,
      name: 'Impossible Ring',
      type: 'ring',
      skillReqs: { dexterity: 180 },
    })

    const result = solveSkillPoints(
      makeEquipment({ ring1: impossibleRing }),
      200,
    )

    expect(result.assigned.dexterity).toBe(180)
    expect(result.overSupportedCapBySkill.dexterity).toBe(30)
    expect(result.withinSupportedCap).toBe(false)
    expect(optimizeSkillPoints(makeEquipment({ ring1: impossibleRing }), 200).dexterity).toBe(150)
  })

  // Regression: cascade activation must account for a NEGATIVE free bonus when
  // bootstrapping requirement-gated positive-bonus items. The old brute-force
  // permutation + fixShouldPop post-pass under-assigned here (produced 27),
  // because it only checked the final accumulated state, not whether each item
  // could ever activate in order. Hand-traced true minimum is 41.
  // Items: A(req int18, +27 int) and B(req int22, +14 int); a free item with
  // int -23 drags the axis floor below A's requirement.
  it('bootstraps requirement-gated items past a negative free bonus (int axis -> 41 not 27)', () => {
    const itemA = makeItem({
      id: 10,
      name: 'Item A',
      type: 'ring',
      skillReqs: { intelligence: 18 },
      skillBonuses: { intelligence: 27 },
    })
    const itemB = makeItem({
      id: 11,
      name: 'Item B',
      type: 'ring',
      skillReqs: { intelligence: 22 },
      skillBonuses: { intelligence: 14 },
    })
    // Free item: no requirements, negative int bonus pulls the floor down.
    const freeNegative = makeItem({
      id: 12,
      name: 'Free Negative',
      type: 'bracelet',
      skillBonuses: { intelligence: -23 },
    })

    const result = solveSkillPoints(
      makeEquipment({ ring1: itemA, ring2: itemB, bracelet: freeNegative }),
      200,
    )

    expect(result.assigned.intelligence).toBe(41)
    expect(result.totalAssigned).toBe(41)
    // Sanity: with 41 assigned, A activates (41 - 23 = 18 >= 18) and the build
    // is genuinely satisfiable in equip order.
    expect(validateSkillPoints(
      makeEquipment({ ring1: itemA, ring2: itemB, bracelet: freeNegative }),
      result.assigned,
    ).valid).toBe(true)
  })

  // Control build 1: simple single-axis cascade with no negatives.
  // Ring requires str20 and grants +30 dex; a dex-gated necklace (req dex25)
  // then activates for free once that bonus lands.
  it('control: positive cascade lowers manual SP for a downstream item', () => {
    const strRing = makeItem({
      id: 20,
      name: 'Str Ring',
      type: 'ring',
      skillReqs: { strength: 20 },
      skillBonuses: { dexterity: 30 },
    })
    const dexNeck = makeItem({
      id: 21,
      name: 'Dex Necklace',
      type: 'necklace',
      skillReqs: { dexterity: 25 },
    })

    const result = solveSkillPoints(
      makeEquipment({ ring1: strRing, necklace: dexNeck }),
      200,
    )

    // str20 to equip the ring; the ring's +30 dex covers the necklace's dex25.
    expect(result.assigned).toEqual({
      strength: 20,
      dexterity: 0,
      intelligence: 0,
      defense: 0,
      agility: 0,
    })
    expect(result.totalAssigned).toBe(20)
    expect(result.withinManualCap).toBe(true)
    expect(result.withinBudget).toBe(true)
  })

  // Control build 2: independent passive requirements across two axes sum.
  it('control: independent passive requirements sum across axes', () => {
    const defHelm = makeItem({
      id: 22,
      name: 'Def Helmet',
      type: 'helmet',
      category: 'armor',
      skillReqs: { defense: 40 },
    })
    const intBoots = makeItem({
      id: 23,
      name: 'Int Boots',
      type: 'boots',
      category: 'armor',
      skillReqs: { intelligence: 35 },
    })

    const result = solveSkillPoints(
      makeEquipment({ helmet: defHelm, boots: intBoots }),
      200,
    )

    expect(result.assigned.defense).toBe(40)
    expect(result.assigned.intelligence).toBe(35)
    expect(result.totalAssigned).toBe(75)
  })

  // Impossible (unsatisfiable within supported cap): a single axis requirement
  // far above the supported manual cap. Our contract reports the REAL minimum
  // (does not return null like the WB reference), and flags it via the cap
  // fields so the UI can warn.
  it('reports an over-cap minimum for an unsatisfiable-in-builder requirement', () => {
    const wildRing = makeItem({
      id: 24,
      name: 'Wild Ring',
      type: 'ring',
      skillReqs: { agility: 250 },
    })

    const result = solveSkillPoints(
      makeEquipment({ ring1: wildRing }),
      200,
    )

    expect(result.assigned.agility).toBe(250)
    expect(result.withinManualCap).toBe(false)
    expect(result.withinSupportedCap).toBe(false)
    expect(result.overSupportedCapBySkill.agility).toBe(100)
    expect(result.withinBudget).toBe(false)
    // optimizeSkillPoints clamps to the supported manual cap.
    expect(optimizeSkillPoints(makeEquipment({ ring1: wildRing }), 200).agility).toBe(150)
  })
})
