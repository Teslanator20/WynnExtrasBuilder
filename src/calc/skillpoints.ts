// Skill point optimization

import type { Item, SkillPoints } from '../data/items'
import type { EquipmentSlot } from '../store/buildStore'

// Given equipped items, find the minimum skill point assignment
// that satisfies all item requirements while minimizing total points used
export function optimizeSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  maxPoints: number,
): SkillPoints | null {
  // Collect all requirements and bonuses
  const slots = Object.keys(equipment) as EquipmentSlot[]

  // Item skill bonuses
  let totalBonuses: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }

  // Maximum requirement per skill across all items
  let maxReqs: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }

  for (const slot of slots) {
    const item = equipment[slot]
    if (!item) continue

    // Accumulate bonuses
    for (const [skill, val] of Object.entries(item.skillBonuses)) {
      if (val) {
        totalBonuses[skill as keyof SkillPoints] += val
      }
    }

    // Track max requirements
    for (const [skill, req] of Object.entries(item.skillReqs)) {
      if (req) {
        const key = skill as keyof SkillPoints
        maxReqs[key] = Math.max(maxReqs[key], req)
      }
    }
  }

  // Simple greedy approach: assign minimum points to meet each requirement
  // accounting for item bonuses
  const result: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
  const skills: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']

  for (const skill of skills) {
    const needed = maxReqs[skill] - totalBonuses[skill]
    result[skill] = Math.max(0, needed)
  }

  // Check if within budget
  const total = Object.values(result).reduce((a, b) => a + b, 0)
  if (total > maxPoints) return null // impossible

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
  let totalBonuses: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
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
