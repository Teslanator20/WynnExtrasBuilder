// Stat merging and computation engine

import type { Item, SkillPoints, Element } from '../data/items'
import type { PowderAssignment, EquipmentSlot } from '../store/buildStore'
import { POWDER_DATA } from '../data/powders'

// Merged stats from all equipment
export interface MergedStats {
  health: number
  healthBonus: number // % bonus from IDs

  // Defense per element
  earthDefense: number
  thunderDefense: number
  waterDefense: number
  fireDefense: number
  airDefense: number

  // EHP per element (effective HP accounting for defense reduction)
  ehpEarth: number
  ehpThunder: number
  ehpWater: number
  ehpFire: number
  ehpAir: number

  // Skill point bonuses from items
  skillBonuses: SkillPoints

  // All identifications merged
  identifications: Record<string, number>

  // Set bonus stats
  setBonuses: Record<string, number>
}

// Wynncraft defense stat → damage reduction percentage
// Matches WynnBuilder's defense_pct formula
export function defenseToPercent(def: number): number {
  if (def >= 0) {
    return def / (def + 100)
  } else {
    return 2 - 100 / (100 - def)
  }
}

// Calculate effective HP: HP / (1 - defensePercent), capped to avoid division by zero
export function calculateEHP(health: number, defensePercent: number): number {
  const reduction = Math.max(-10, Math.min(0.99, defensePercent))
  return Math.round(health / (1 - reduction))
}

// Base health per level (approximation of Wynncraft formula)
export function getBaseHealth(level: number): number {
  if (level <= 0) return 5
  // Rough formula: level * 5 + (some scaling)
  return Math.floor(5 + level * 5 + Math.pow(level, 1.5) * 0.5)
}

// Merge stats from all equipped items
export function mergeEquipmentStats(
  equipment: Record<EquipmentSlot, Item | null>,
  powders: Record<EquipmentSlot, PowderAssignment[]>,
  level: number,
): MergedStats {
  const stats: MergedStats = {
    health: getBaseHealth(level),
    healthBonus: 0,
    earthDefense: 0,
    thunderDefense: 0,
    waterDefense: 0,
    fireDefense: 0,
    airDefense: 0,
    ehpEarth: 0,
    ehpThunder: 0,
    ehpWater: 0,
    ehpFire: 0,
    ehpAir: 0,
    skillBonuses: { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 },
    identifications: {},
    setBonuses: {},
  }

  const slots = Object.keys(equipment) as EquipmentSlot[]

  for (const slot of slots) {
    const item = equipment[slot]
    if (!item) continue

    // Add base health from armor
    if (item.health) stats.health += item.health

    // Add defense values
    if (item.earthDefense) stats.earthDefense += item.earthDefense
    if (item.thunderDefense) stats.thunderDefense += item.thunderDefense
    if (item.waterDefense) stats.waterDefense += item.waterDefense
    if (item.fireDefense) stats.fireDefense += item.fireDefense
    if (item.airDefense) stats.airDefense += item.airDefense

    // Add skill bonuses
    for (const [skill, val] of Object.entries(item.skillBonuses)) {
      if (val) {
        stats.skillBonuses[skill as keyof SkillPoints] += val
      }
    }

    // Merge identifications (use max roll for display)
    for (const id of item.identifications) {
      stats.identifications[id.name] = (stats.identifications[id.name] || 0) + id.max
    }

    // Add powder defense bonuses
    const slotPowders = powders[slot] || []
    for (const powder of slotPowders) {
      const powderData = POWDER_DATA[powder.element]?.[powder.tier - 1]
      if (!powderData) continue

      // Armor powders add defense
      if (item.category === 'armor') {
        const defKey = `${powder.element}Defense` as keyof MergedStats
        if (typeof stats[defKey] === 'number') {
          (stats[defKey] as number) += powderData.defense
        }
      }
    }
  }

  // Apply health bonus percentage
  const healthBonusPct = stats.identifications['rawHealth'] || 0
  stats.healthBonus = healthBonusPct
  stats.health += healthBonusPct

  // Compute EHP per element
  stats.ehpEarth = calculateEHP(stats.health, defenseToPercent(stats.earthDefense))
  stats.ehpThunder = calculateEHP(stats.health, defenseToPercent(stats.thunderDefense))
  stats.ehpWater = calculateEHP(stats.health, defenseToPercent(stats.waterDefense))
  stats.ehpFire = calculateEHP(stats.health, defenseToPercent(stats.fireDefense))
  stats.ehpAir = calculateEHP(stats.health, defenseToPercent(stats.airDefense))

  return stats
}

// Get effective skill points (manual + item bonuses)
export function getEffectiveSkillPoints(
  manual: SkillPoints,
  bonuses: SkillPoints,
): SkillPoints {
  return {
    strength: manual.strength + bonuses.strength,
    dexterity: manual.dexterity + bonuses.dexterity,
    intelligence: manual.intelligence + bonuses.intelligence,
    defense: manual.defense + bonuses.defense,
    agility: manual.agility + bonuses.agility,
  }
}

// Check if skill requirements are met
export function checkSkillRequirements(
  item: Item,
  effectiveSkillPoints: SkillPoints,
): boolean {
  for (const [skill, req] of Object.entries(item.skillReqs)) {
    if (req && effectiveSkillPoints[skill as keyof SkillPoints] < req) {
      return false
    }
  }
  return true
}

// Get total assigned skill points
export function getTotalAssignedPoints(skillPoints: SkillPoints): number {
  return Object.values(skillPoints).reduce((sum, v) => sum + v, 0)
}

// Max assignable skill points
export function getMaxSkillPoints(level: number): number {
  return Math.min(200, level + 94) // at level 106 = 200
}

// Element to defense stat key mapping
export function elementToDefenseKey(element: Element): string {
  return `${element}Defense`
}

// Identification display helpers
export function isPercentageStat(statName: string): boolean {
  const rawStats = [
    'rawHealth', 'rawStrength', 'rawDexterity', 'rawIntelligence',
    'rawDefence', 'rawAgility', 'rawHealthRegen', 'rawLifeSteal',
    'rawSpellDamage', 'rawMainAttackDamage', 'rawSprint',
    'spellCostRaw1', 'spellCostRaw2', 'spellCostRaw3', 'spellCostRaw4',
    'rawAttackSpeed',
  ]
  return !rawStats.includes(statName)
}

export function getStatDisplayName(statName: string): string {
  // Convert camelCase to human-readable
  const name = statName
    .replace(/^raw/, '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/Pct(\d)/, ' Cost %$1')
    .replace(/Raw(\d)/, ' Cost $1')
    .trim()
  return name.charAt(0).toUpperCase() + name.slice(1)
}
