// Skill point optimization

import type { Item, SkillPoints } from '../data/items'
import type { EquipmentSlot } from '../store/buildStore'

const SKILLS: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']

function zeroSP(): SkillPoints {
  return { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
}

/** Safely coerce a value to a number, returning 0 for non-finite results */
function num(v: unknown): number {
  if (typeof v === 'number' && isFinite(v)) return v
  if (typeof v === 'string') { const n = Number(v); return isFinite(n) ? n : 0 }
  return 0
}

/**
 * Compute the minimum manual skill points needed to satisfy all item requirements.
 *
 * All item bonuses apply unconditionally (matching Wynncraft behavior).
 * Self-boost check: an item's own bonus on a skill doesn't count toward
 * its own requirement on that skill (you need the req met to equip it).
 */
export function optimizeSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  maxPoints: number,
  guildTomeSP: SkillPoints = zeroSP(),
): SkillPoints {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const items = slots.map(s => equipment[s]).filter(Boolean) as Item[]

  if (items.length === 0) return zeroSP()

  // Step 1: Sum ALL item bonuses unconditionally (including crafted — their skill bonuses
  // count toward meeting other items' requirements, same as mergeEquipmentStats)
  const allBonuses = zeroSP()
  for (const item of items) {
    for (const skill of SKILLS) {
      allBonuses[skill] += num(item.skillBonuses[skill])
    }
  }

  // Step 2: For each item, compute the manual SP needed per skill
  const manualSP = zeroSP()

  for (const item of items) {
    for (const skill of SKILLS) {
      const req = num(item.skillReqs[skill])
      if (req <= 0) continue

      // Bonuses from all OTHER items (exclude this item's own bonus on this skill)
      const ownBonus = num(item.skillBonuses[skill])
      const otherBonuses = allBonuses[skill] - ownBonus

      // Gap = requirement - other bonuses - guild tome
      const gap = req - otherBonuses - num(guildTomeSP[skill])
      if (gap > manualSP[skill]) {
        manualSP[skill] = gap
      }
    }
  }

  // Step 3: Clamp each skill to [0, 100]
  for (const skill of SKILLS) {
    manualSP[skill] = Math.max(0, Math.min(100, Math.ceil(manualSP[skill])))
  }

  // Step 3.5: Safety — never assign points to skills with no requirement
  for (const skill of SKILLS) {
    if (manualSP[skill] > 0) {
      const hasReq = items.some(item => num(item.skillReqs[skill]) > 0)
      if (!hasReq) manualSP[skill] = 0
    }
  }

  // Step 4: Verify — ensure all requirements are actually met, fix any shortfalls
  for (const item of items) {
    for (const skill of SKILLS) {
      const req = num(item.skillReqs[skill])
      if (req <= 0) continue
      const ownBonus = num(item.skillBonuses[skill])
      const effective = manualSP[skill] + allBonuses[skill] - ownBonus + num(guildTomeSP[skill])
      if (effective < req) {
        manualSP[skill] += Math.ceil(req - effective)
        manualSP[skill] = Math.min(100, manualSP[skill])
      }
    }
  }

  // Step 5: If over total budget, scale down proportionally
  const total = SKILLS.reduce((sum, s) => sum + manualSP[s], 0)
  if (total <= maxPoints) return manualSP

  const scale = maxPoints / total
  const result = zeroSP()
  let remaining = maxPoints
  // Only distribute among skills that actually have requirements
  const activeSkills = SKILLS.filter(s => manualSP[s] > 0)
  for (let i = 0; i < activeSkills.length - 1; i++) {
    result[activeSkills[i]] = Math.floor(manualSP[activeSkills[i]] * scale)
    remaining -= result[activeSkills[i]]
  }
  if (activeSkills.length > 0) {
    result[activeSkills[activeSkills.length - 1]] = Math.max(0, remaining)
  }
  return result
}

// Validate that all skill requirements are met
export function validateSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  manualPoints: SkillPoints,
  guildTomeSP: SkillPoints = zeroSP(),
): { valid: boolean; unmet: { item: string; skill: string; required: number; current: number }[] } {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const unmet: { item: string; skill: string; required: number; current: number }[] = []

  // All bonuses apply unconditionally (including crafted — their skill bonuses count)
  const totalBonuses = zeroSP()
  for (const slot of slots) {
    const item = equipment[slot]
    if (!item) continue
    for (const skill of SKILLS) {
      totalBonuses[skill] += num(item.skillBonuses[skill])
    }
  }

  const effective: SkillPoints = {
    strength: num(manualPoints.strength) + totalBonuses.strength + num(guildTomeSP.strength),
    dexterity: num(manualPoints.dexterity) + totalBonuses.dexterity + num(guildTomeSP.dexterity),
    intelligence: num(manualPoints.intelligence) + totalBonuses.intelligence + num(guildTomeSP.intelligence),
    defense: num(manualPoints.defense) + totalBonuses.defense + num(guildTomeSP.defense),
    agility: num(manualPoints.agility) + totalBonuses.agility + num(guildTomeSP.agility),
  }

  // Check each item — use effective SP minus item's own bonus (self-boost check)
  for (const slot of slots) {
    const item = equipment[slot]
    if (!item) continue
    for (const skill of SKILLS) {
      const req = num(item.skillReqs[skill])
      if (req <= 0) continue
      const ownBonus = num(item.skillBonuses[skill])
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
