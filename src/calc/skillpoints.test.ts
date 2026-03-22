import { describe, expect, it } from 'vitest'
import type { Item } from '../data/items'
import type { EquipmentSlot } from '../store/buildStore'
import { optimizeSkillPoints, solveSkillPoints } from './skillpoints'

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

  it('prefers an under-100 solution even when an over-100 order has a lower raw total', () => {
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
      strength: 20,
      dexterity: 100,
      intelligence: 0,
      defense: 0,
      agility: 0,
    })
    expect(result.withinManualCap).toBe(true)
    expect(result.totalAssigned).toBe(120)
    expect(result.equipOrder.map(step => step.item.name)).toEqual([
      'Starter Ring',
      'Unstable Ring',
    ])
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
})
