// Skill point optimization

import type { Item, SkillPoints } from '../data/items'
import type { EquipmentSlot } from '../store/buildStore'

const SKILLS: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']

function zeroSP(): SkillPoints {
  return { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
}

/**
 * Compute the minimum manual skill points needed to satisfy all item requirements.
 *
 * Algorithm (matches WynnBuilder's fix_should_pop logic):
 * 1. Sum ALL item bonuses unconditionally (all items always provide their SP bonuses)
 * 2. For each item with requirements, check: can the requirement be met
 *    WITHOUT that item's own bonus on that skill? (An item can't use its own
 *    bonus to meet its own requirement — you need to meet the req to equip it)
 * 3. The manual assignment for each skill = max gap across all items
 * 4. Cap per-skill at 100 (Wynncraft limit, matches WynnBuilder's check_under_100)
 */
export function optimizeSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  maxPoints: number,
  guildTomeSP: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 },
): SkillPoints {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const items = slots.map(s => equipment[s]).filter(Boolean) as Item[]

  if (items.length === 0) return zeroSP()

  // Step 1: Sum ALL item bonuses unconditionally
  const allBonuses = zeroSP()
  for (const item of items) {
    for (const skill of SKILLS) {
      allBonuses[skill] += item.skillBonuses[skill] ?? 0
    }
  }

  // Step 2: For each item, compute the manual SP needed per skill
  // An item's own bonus doesn't count toward its own requirement
  const manualSP = zeroSP()

  for (const item of items) {
    for (const skill of SKILLS) {
      const req = item.skillReqs[skill]
      if (!req || req <= 0) continue

      // Bonuses from all OTHER items (exclude this item's own bonus)
      const ownBonus = item.skillBonuses[skill] ?? 0
      const otherBonuses = allBonuses[skill] - ownBonus

      // Gap = requirement - other bonuses - guild tome
      const gap = req - otherBonuses - guildTomeSP[skill]
      if (gap > manualSP[skill]) {
        manualSP[skill] = gap
      }
    }
  }

  // Step 3: Clamp each skill to [0, 100]
  for (const skill of SKILLS) {
    manualSP[skill] = Math.max(0, Math.min(100, manualSP[skill]))
  }

  // Step 4: If over total budget, scale down proportionally
  const total = SKILLS.reduce((sum, s) => sum + manualSP[s], 0)
  if (total <= maxPoints) return manualSP

  const scale = maxPoints / total
  const result = zeroSP()
  let remaining = maxPoints
  for (let i = 0; i < SKILLS.length - 1; i++) {
    result[SKILLS[i]] = Math.floor(manualSP[SKILLS[i]] * scale)
    remaining -= result[SKILLS[i]]
  }
  result[SKILLS[SKILLS.length - 1]] = Math.max(0, remaining)
  return result
}

// Validate that all skill requirements are met
export function validateSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  manualPoints: SkillPoints,
  guildTomeSP: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 },
): { valid: boolean; unmet: { item: string; skill: string; required: number; current: number }[] } {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const unmet: { item: string; skill: string; required: number; current: number }[] = []

  // All bonuses apply unconditionally
  const totalBonuses = zeroSP()
  for (const slot of slots) {
    const item = equipment[slot]
    if (!item) continue
    for (const skill of SKILLS) {
      totalBonuses[skill] += item.skillBonuses[skill] ?? 0
    }
  }

  const effective: SkillPoints = {
    strength: manualPoints.strength + totalBonuses.strength + guildTomeSP.strength,
    dexterity: manualPoints.dexterity + totalBonuses.dexterity + guildTomeSP.dexterity,
    intelligence: manualPoints.intelligence + totalBonuses.intelligence + guildTomeSP.intelligence,
    defense: manualPoints.defense + totalBonuses.defense + guildTomeSP.defense,
    agility: manualPoints.agility + totalBonuses.agility + guildTomeSP.agility,
  }

  // Check each item — use effective SP minus item's own bonus (self-boost check)
  for (const slot of slots) {
    const item = equipment[slot]
    if (!item) continue
    for (const skill of SKILLS) {
      const req = item.skillReqs[skill]
      if (!req || req <= 0) continue
      const ownBonus = item.skillBonuses[skill] ?? 0
      const effectiveWithoutSelf = effective[skill] - ownBonus
      if (effectiveWithoutSelf < req) {
        unmet.push({
          item: item.name,
          skill,
          required: req,
          current: effectiveWithoutSelf,
        })
      }
    }
  }

  return { valid: unmet.length === 0, unmet }
}
