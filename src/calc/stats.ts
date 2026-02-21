// Stat merging and computation engine

import type { Item, SkillPoints, Element } from '../data/items'
import type { PowderAssignment, EquipmentSlot } from '../store/buildStore'
import { POWDER_DATA } from '../data/powders'

// Merged stats from all equipment
export interface MergedStats {
  health: number
  healthBonus: number // flat HP bonus from IDs (hpBonus identification)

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

// Wynncraft defense → damage reduction percentage.
// Positive def (≥0): hyperbolic scaling — def / (def + 100).
//   e.g. 100 def → 50% reduction → EHP = 2×HP
// Negative def (<0): linear damage increase — def / 100.
//   e.g. -50 def → 50% more damage → EHP = HP/1.5 ≈ 0.67×HP
//   This avoids division-by-zero and formula flip at def=-100.
export function defenseToPercent(def: number): number {
  if (def >= 0) return def / (def + 100)
  return def / 100
}

// Calculate effective HP: HP / (1 - defensePercent).
// Clamp only at the top to prevent division-by-zero for extreme positive defense.
export function calculateEHP(health: number, defensePercent: number): number {
  const clamped = Math.min(0.9999, defensePercent)
  return Math.round(health / (1 - clamped))
}

// Base health per level — matches WynnBuilder's levelToHPBase: 5*level + 5
export function getBaseHealth(level: number): number {
  const clamped = Math.max(1, Math.min(106, level))
  return 5 * clamped + 5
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
    // Add fixed healthBonus from crafted items (base stat, not identification)
    if (item.healthBonus) stats.health += item.healthBonus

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

  // healthBonus is a raw HP identification (flat HP bonus/penalty) — add directly to total HP
  const healthBonusFlat = stats.identifications['healthBonus'] || 0
  stats.healthBonus = healthBonusFlat
  if (healthBonusFlat !== 0) {
    stats.health += healthBonusFlat
  }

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

// Raw (flat) identification names — based on parser.ts idMap isRaw flags.
// These are NOT percentage stats (no % suffix in display).
const RAW_STAT_NAMES = new Set([
  'rawSpellDamage', 'rawMainAttackDamage', 'rawDamage',
  'rainbowRawSpellDamage', 'rainbowRawMainAttackDamage', 'rainbowRawDamage',
  'manaRegen', 'manaSteal', 'lifeSteal', 'rawHealthRegen',
  'spellCostRaw1', 'spellCostRaw2', 'spellCostRaw3', 'spellCostRaw4',
  'jumpHeight', 'poison', 'healthBonus',
])

// Returns true if the stat value should be shown with a % suffix.
export function isPercentageStat(statName: string): boolean {
  return !RAW_STAT_NAMES.has(statName)
}

// Human-readable display names matching WynnBuilder's UI.
const STAT_DISPLAY_NAMES: Record<string, string> = {
  // Damage
  spellDamage: 'Spell Damage',
  rawSpellDamage: 'Spell Damage',
  mainAttackDamage: 'Main Attack Damage',
  rawMainAttackDamage: 'Main Attack Damage',
  damageBonus: 'Damage',
  rawDamage: 'Damage',
  rainbowSpellDamage: 'Rainbow Spell Damage',
  rainbowRawSpellDamage: 'Rainbow Spell Damage',
  rainbowMainAttackDamage: 'Rainbow Main Attack Damage',
  rainbowRawMainAttackDamage: 'Rainbow Main Attack Damage',
  rainbowDamage: 'Rainbow Damage',
  rainbowRawDamage: 'Rainbow Damage',
  // Elemental damage
  earthDamage: 'Earth Damage',
  thunderDamage: 'Thunder Damage',
  waterDamage: 'Water Damage',
  fireDamage: 'Fire Damage',
  airDamage: 'Air Damage',
  // Elemental defence bonus (from IDs, % form)
  earthDefence: 'Earth Defence',
  thunderDefence: 'Thunder Defence',
  waterDefence: 'Water Defence',
  fireDefence: 'Fire Defence',
  airDefence: 'Air Defence',
  // Health bonus
  healthBonus: 'Health Bonus',
  hpBonus: 'Health Bonus',
  // Sustain
  manaRegen: 'Mana Regen',
  manaSteal: 'Mana Steal',
  lifeSteal: 'Life Steal',
  healthRegen: 'Health Regen',
  rawHealthRegen: 'Health Regen',
  healingBonus: 'Healing',
  // Spell costs (negative = good)
  spellCostPct1: '1st Spell Cost',
  spellCostRaw1: '1st Spell Cost',
  spellCostPct2: '2nd Spell Cost',
  spellCostRaw2: '2nd Spell Cost',
  spellCostPct3: '3rd Spell Cost',
  spellCostRaw3: '3rd Spell Cost',
  spellCostPct4: '4th Spell Cost',
  spellCostRaw4: '4th Spell Cost',
  // Movement
  walkSpeed: 'Walk Speed',
  sprint: 'Sprint',
  sprintRegen: 'Sprint Regen',
  jumpHeight: 'Jump Height',
  // Misc combat
  exploding: 'Exploding',
  poison: 'Poison',
  thorns: 'Thorns',
  reflection: 'Reflection',
  criticalDamageBonus: 'Critical Damage',
  knockback: 'Knockback',
  weakenEnemy: 'Weaken Enemy',
  slowEnemy: 'Slow Enemy',
  // Gather / economy
  xpBonus: 'XP Bonus',
  lootBonus: 'Loot Bonus',
  lootQuality: 'Loot Quality',
  soulPointRegen: 'Soul Point Regen',
  emeraldStealing: 'Emerald Stealing',
}

export function getStatDisplayName(statName: string): string {
  if (STAT_DISPLAY_NAMES[statName]) return STAT_DISPLAY_NAMES[statName]
  // Fallback: strip 'raw' prefix, split camelCase
  const name = statName
    .replace(/^raw/, '')
    .replace(/([A-Z])/g, ' $1')
    .trim()
  return name.charAt(0).toUpperCase() + name.slice(1)
}
