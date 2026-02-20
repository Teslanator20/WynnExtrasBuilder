// Skill point optimization

import type { Item, SkillPoints } from '../data/items'
import type { EquipmentSlot } from '../store/buildStore'

const SKILLS: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']

function zeroSP(): SkillPoints {
  return { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
}

/**
 * Compute the accumulated bonuses from items that can be equipped
 * given the current manual SP + already-accumulated bonuses.
 * Iterates until no new items become equippable.
 */
function accumulateBonuses(
  items: Item[],
  manualSP: SkillPoints,
  startBonuses: SkillPoints,
  guildTomeSP: SkillPoints,
): SkillPoints {
  const bonuses = { ...startBonuses }
  const equipped = new Set<Item>()
  // Pre-seed: items with no requirements always contribute bonuses
  for (const item of items) {
    const hasReqs = Object.values(item.skillReqs).some(v => v && v > 0)
    if (!hasReqs) {
      for (const [skill, val] of Object.entries(item.skillBonuses)) {
        if (val) bonuses[skill as keyof SkillPoints] += val
      }
      equipped.add(item)
    }
  }

  let changed = true
  while (changed) {
    changed = false
    for (const item of items) {
      if (equipped.has(item)) continue
      const canEquip = Object.entries(item.skillReqs).every(([skill, req]) => {
        if (!req) return true
        const key = skill as keyof SkillPoints
        return manualSP[key] + bonuses[key] + guildTomeSP[key] >= req
      })
      if (canEquip) {
        for (const [skill, val] of Object.entries(item.skillBonuses)) {
          if (val) bonuses[skill as keyof SkillPoints] += val
        }
        equipped.add(item)
        changed = true
      }
    }
  }
  return bonuses
}

/**
 * Compute the minimum manual skill points needed to satisfy all item requirements,
 * accounting for item-provided skill bonuses (equip-order aware).
 *
 * Mirrors WynnBuilder's approach:
 * - Items with no requirements are always equipped first
 * - Iteratively assigns the minimum extra points to unlock the cheapest remaining item
 * - Always returns a result (never null); clamps to maxPoints if over budget
 */
export function optimizeSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  maxPoints: number,
  guildTomeSP: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 },
): SkillPoints {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const items = slots.map(s => equipment[s]).filter(Boolean) as Item[]

  if (items.length === 0) return zeroSP()

  const manualSP = zeroSP()

  // Collect items that have skill requirements
  const reqItems = items.filter(item => Object.values(item.skillReqs).some(v => v && v > 0))

  // Iterative equip-order algorithm
  const remaining = new Set(reqItems)
  const MAX_ITER = reqItems.length * 3 + 10

  for (let iter = 0; iter < MAX_ITER && remaining.size > 0; iter++) {
    // Phase 1: accumulate bonuses from all currently-equippable items
    const bonuses = accumulateBonuses(items, manualSP, zeroSP(), guildTomeSP)

    // Remove items that are now equippable from remaining
    for (const item of remaining) {
      const canEquip = Object.entries(item.skillReqs).every(([skill, req]) => {
        if (!req) return true
        const key = skill as keyof SkillPoints
        return manualSP[key] + bonuses[key] + guildTomeSP[key] >= req
      })
      if (canEquip) remaining.delete(item)
    }

    if (remaining.size === 0) break

    // Phase 2: find the item that needs the fewest extra manual points to unlock
    let bestCost = Infinity
    let bestExtra = zeroSP()

    for (const item of remaining) {
      const extra = zeroSP()
      let cost = 0
      for (const [skill, req] of Object.entries(item.skillReqs)) {
        if (!req) continue
        const key = skill as keyof SkillPoints
        const gap = req - manualSP[key] - bonuses[key] - guildTomeSP[key]
        if (gap > 0) {
          extra[key] = gap
          cost += gap
        }
      }
      if (cost < bestCost) {
        bestCost = cost
        bestExtra = extra
      }
    }

    if (bestCost === Infinity || bestCost === 0) break // stuck or already done

    // Assign the minimum extra points to unlock the cheapest item
    for (const skill of SKILLS) {
      manualSP[skill] += bestExtra[skill]
    }
  }

  // Clamp to maxPoints budget (best-effort if over)
  const total = SKILLS.reduce((sum, s) => sum + manualSP[s], 0)
  if (total <= maxPoints) return manualSP

  const scale = maxPoints / total
  const result = zeroSP()
  let remaining2 = maxPoints
  for (let i = 0; i < SKILLS.length - 1; i++) {
    result[SKILLS[i]] = Math.floor(manualSP[SKILLS[i]] * scale)
    remaining2 -= result[SKILLS[i]]
  }
  result[SKILLS[SKILLS.length - 1]] = Math.max(0, remaining2)
  return result
}

// Validate that all skill requirements are met
export function validateSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  manualPoints: SkillPoints,
): { valid: boolean; unmet: { item: string; skill: string; required: number; current: number }[] } {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const unmet: { item: string; skill: string; required: number; current: number }[] = []

  // Calculate effective skill points (manual + all bonuses)
  const totalBonuses = zeroSP()
  for (const slot of slots) {
    const item = equipment[slot]
    if (!item) continue
    for (const [skill, val] of Object.entries(item.skillBonuses)) {
      if (val) {
        totalBonuses[skill as keyof SkillPoints] += val
      }
    }
  }

  const effective: SkillPoints = {
    strength: manualPoints.strength + totalBonuses.strength,
    dexterity: manualPoints.dexterity + totalBonuses.dexterity,
    intelligence: manualPoints.intelligence + totalBonuses.intelligence,
    defense: manualPoints.defense + totalBonuses.defense,
    agility: manualPoints.agility + totalBonuses.agility,
  }

  // Check each item
  for (const slot of slots) {
    const item = equipment[slot]
    if (!item) continue
    for (const [skill, req] of Object.entries(item.skillReqs)) {
      if (req && effective[skill as keyof SkillPoints] < req) {
        unmet.push({
          item: item.name,
          skill,
          required: req,
          current: effective[skill as keyof SkillPoints],
        })
      }
    }
  }

  return { valid: unmet.length === 0, unmet }
}
