// Stat merging and computation engine

import type { Item, SkillPoints, Element } from '../data/items'
import type { PowderAssignment, EquipmentSlot } from '../store/buildStore'
import { POWDER_PREV_ELEMENT, getPowderDataForSource, getGameConstants } from '../data/powders'
import { skillPointsToPercentage } from './damage'
import type { ItemSet } from '../data/sets'
import { getActiveSetBonuses } from '../data/sets'
import { type ParsedTome, RAW_ID_TO_NAME } from '../data/parser'
import type { TomeSlot } from '../data/tomes'
import type { DataSource } from '../store/dataStore'

// Element order for iteration
const ELEMENTS: Element[] = ['earth', 'thunder', 'water', 'fire', 'air']

// Merged stats from all equipment
export interface MergedStats {
  health: number
  healthBonus: number // flat HP bonus from IDs (hpBonus identification)

  // Defense per element (raw values before % modifiers)
  earthDefense: number
  thunderDefense: number
  waterDefense: number
  fireDefense: number
  airDefense: number

  // Final elemental defenses (after applying % defence IDs)
  earthDefenseFinal: number
  thunderDefenseFinal: number
  waterDefenseFinal: number
  fireDefenseFinal: number
  airDefenseFinal: number

  // EHP per element (effective HP accounting for defense reduction)
  ehpEarth: number
  ehpThunder: number
  ehpWater: number
  ehpFire: number
  ehpAir: number

  // Overall EHP (WynnBuilder formula using def/agi skillpoints)
  ehp: number        // EHP with agility
  ehpNoAgi: number   // EHP without agility (defense only)
  defPercent: number  // def_pct * 100 (defense skillpoint reduction %)
  agiPercent: number  // agi_pct * 100 (agility dodge chance %)

  // Health regen
  hpr: number   // total health per second (after % modifier)
  ehpr: number  // effective HPR (HPR / EHP divisor)

  // Skill point bonuses from items
  skillBonuses: SkillPoints

  // All identifications merged
  identifications: Record<string, number>

  // Set bonus stats
  setBonuses: Record<string, number>
}

// --- Utility: rawToPct variants ---

// Uncapped version: negative raw CAN become positive with enough %
// e.g. raw=-100, pct=1.2 => -100 - (-100 * 1.2) = -100 + 120 = +20
export function rawToPctUncapped(raw: number, pct: number): number {
  if (raw < 0) return raw - (raw * pct)
  if (raw > 0) return raw + (raw * pct)
  return 0
}

// Capped version: negative raw stays <= 0 (for HPR etc)
export function rawToPct(raw: number, pct: number): number {
  if (raw < 0) return Math.min(0, raw - (raw * pct))
  if (raw > 0) return raw + (raw * pct)
  return 0
}

// --- Legacy defense functions (kept for backwards compatibility) ---

// Legacy: Wynncraft defense -> damage reduction percentage.
// Positive def (>=0): hyperbolic scaling -- def / (def + 100).
// Negative def (<0): linear damage increase -- def / 100.
export function defenseToPercent(def: number): number {
  if (def >= 0) return def / (def + 100)
  return def / 100
}

// Legacy: Calculate effective HP: HP / (1 - defensePercent).
export function calculateEHP(health: number, defensePercent: number): number {
  const clamped = Math.min(0.9999, defensePercent)
  return Math.round(health / (1 - clamped))
}

// Base health per level -- matches WynnBuilder's levelToHPBase: 5*level + 5
export function getBaseHealth(level: number, maxLevel = 121): number {
  const clamped = Math.max(1, Math.min(maxLevel, level))
  return 5 * clamped + 5
}

// Radiance/Divine Honor affected stat names (WynnBuilder builder_graph.js lines 904-923)
// Uses OUR human-readable identification names (from parser.ts + RAW_STAT_TO_ID passthrough)
const RADIANCE_AFFECTED = new Set([
  // Core damage %
  'healthRegen', 'manaRegen', 'spellDamage', 'mainAttackDamage', 'lifeSteal', 'manaSteal',
  'reflection', 'thorns', 'exploding', 'walkSpeed', 'rawAttackSpeed', 'poison', 'healthBonus', 'soulPointRegen', 'emeraldStealing',
  'rawHealthRegen', 'rawSpellDamage', 'rawMainAttackDamage',
  // Element-specific damage % (human-readable names from parser)
  'fireDamage', 'waterDamage', 'airDamage', 'thunderDamage', 'earthDamage',
  // Element-specific defence % (human-readable names from parser)
  'fireDefence', 'waterDefence', 'airDefence', 'thunderDefence', 'earthDefence',
  // Spell costs (human-readable names from parser)
  'spellCostPct1', 'spellCostRaw1', 'spellCostPct2', 'spellCostRaw2',
  'spellCostPct3', 'spellCostRaw3', 'spellCostPct4', 'spellCostRaw4',
  // Rainbow (human-readable from parser/RAW_STAT_TO_ID)
  'rainbowRawSpellDamage', 'sprint', 'sprintRegen', 'jumpHeight',
  // Element-specific Md/Sd/DamRaw (WB raw names, pass through RAW_STAT_TO_ID untranslated)
  'eMdPct', 'eMdRaw', 'eSdPct', 'eSdRaw', 'eDamRaw',
  'tMdPct', 'tMdRaw', 'tSdPct', 'tSdRaw', 'tDamRaw',
  'wMdPct', 'wMdRaw', 'wSdPct', 'wSdRaw', 'wDamRaw',
  'fMdPct', 'fMdRaw', 'fSdPct', 'fSdRaw', 'fDamRaw',
  'aMdPct', 'aMdRaw', 'aSdPct', 'aSdRaw', 'aDamRaw',
  'nMdPct', 'nMdRaw', 'nSdPct', 'nSdRaw', 'nDamPct', 'nDamRaw',
  // Global damage (human-readable)
  'damageBonus', 'rawDamage',
  // Rainbow % and raw (human-readable from RAW_STAT_TO_ID)
  'rainbowMainAttackDamage', 'rainbowRawMainAttackDamage', 'rainbowSpellDamage', 'rainbowDamage', 'rainbowRawDamage',
  // Crit, heal, misc (human-readable)
  'criticalDamageBonus',
  'healingBonus', 'knockback', 'weakenEnemy', 'slowEnemy', 'rDefPct',
])

// WynnBuilder reversed IDs: negative values are beneficial (human-readable names)
const REVERSED_IDS = new Set([
  'spellCostPct1', 'spellCostRaw1', 'spellCostPct2', 'spellCostRaw2',
  'spellCostPct3', 'spellCostRaw3', 'spellCostPct4', 'spellCostRaw4',
])

// Raw defense field names on MergedStats (also boosted by radiance in WynnBuilder)
const RADIANCE_RAW_DEF_FIELDS = ['earthDefense', 'thunderDefense', 'waterDefense', 'fireDefense', 'airDefense'] as const

/**
 * Apply Radiance/Divine Honor/Shine/Judgement boosts to stat identifications.
 * Modifies values in-place. Only boosts positive values (or negative for reversed IDs).
 * Reference: search.js lines 175-179
 *   Radiance: +0.15, Divine Honor: +0.05, Shine: +0.05, Judgement: override 1.4
 */
export function applyRadianceBoost(
  identifications: Record<string, number>,
  radiance: boolean,
  divineHonor: boolean,
  shine?: boolean,
  judgement?: boolean,
): void {
  let boost = 1
  if (radiance) boost += 0.15
  if (divineHonor) boost += 0.05
  if (shine) boost += 0.05
  if (judgement) boost = 1.4
  if (boost === 1) return

  for (const stat of RADIANCE_AFFECTED) {
    const val = identifications[stat]
    if (val === undefined || val === 0) continue

    if (REVERSED_IDS.has(stat)) {
      // Reversed: boost negative values (cost reduction)
      if (val < 0) {
        identifications[stat] = Math.floor(val * boost)
      }
    } else {
      // Normal: boost positive values
      if (val > 0) {
        identifications[stat] = Math.floor(val * boost)
      }
    }
  }
}

// Class defense values from WynnBuilder: classDefenseMultipliers
// defMult = (2 - classDef), so shaman gets 1.40x EHP, archer 1.30x, mage 1.20x, warrior/assassin 1.0x
export const CLASS_DEFENSE_VALUES: Record<string, number> = {
  relik: 0.60, bow: 0.70, wand: 0.80, dagger: 1.0, spear: 1.0,
}

// Merge stats from all equipped items
export function mergeEquipmentStats(
  equipment: Record<EquipmentSlot, Item | null>,
  powders: Record<EquipmentSlot, PowderAssignment[]>,
  level: number,
  skillPoints?: SkillPoints,
  weaponType?: string,                    // 'spear', 'bow', 'wand', 'dagger', 'relik'
  defMultMap?: Record<string, number>,    // from ability tree defMult entries
  sets?: ItemSet[],                       // item set definitions for set bonus calculation
  radianceEnabled?: boolean,              // Radiance (+15% boost)
  divineHonorEnabled?: boolean,           // Divine Honor (+5% boost)
  extraIds?: Record<string, number>,      // extra identification bonuses (tomes, buffs)
  source?: DataSource,                    // 'production', 'legacy', or 'beta' — affects powder stats
  shineEnabled?: boolean,                 // Shine (+5% boost)
  judgementEnabled?: boolean,             // Judgement (override to 1.4x)
): MergedStats {
  const stats: MergedStats = {
    health: getBaseHealth(level, getGameConstants(source).maxLevel),
    healthBonus: 0,
    earthDefense: 0,
    thunderDefense: 0,
    waterDefense: 0,
    fireDefense: 0,
    airDefense: 0,
    earthDefenseFinal: 0,
    thunderDefenseFinal: 0,
    waterDefenseFinal: 0,
    fireDefenseFinal: 0,
    airDefenseFinal: 0,
    ehpEarth: 0,
    ehpThunder: 0,
    ehpWater: 0,
    ehpFire: 0,
    ehpAir: 0,
    ehp: 0,
    ehpNoAgi: 0,
    defPercent: 0,
    agiPercent: 0,
    hpr: 0,
    ehpr: 0,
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

    // Merge identifications using max-rolled values (WynnBuilder uses maxRolls for all calculations)
    for (const id of item.identifications) {
      stats.identifications[id.name] = (stats.identifications[id.name] || 0) + id.max
    }

    // Add powder defense bonuses (armor only)
    const slotPowders = powders[slot] || []
    const powderDataTable = getPowderDataForSource(source)
    for (const powder of slotPowders) {
      const powderData = powderDataTable[powder.element]?.[powder.tier - 1]
      if (!powderData) continue

      // Armor powders add defense to this element and subtract from previous element in ETWFA cycle
      // WynnBuilder: crafted armor/accessory powder slots apply at 2× defense (craft.js:202-213)
      if (item.category === 'armor') {
        const defMul = item.isCrafted ? 2 : 1
        const defKey = `${powder.element}Defense` as keyof MergedStats
        const prevElem = POWDER_PREV_ELEMENT[powder.element]
        const prevDefKey = `${prevElem}Defense` as keyof MergedStats
        if (typeof stats[defKey] === 'number') {
          (stats[defKey] as number) += powderData.defense * defMul
        }
        if (typeof stats[prevDefKey] === 'number') {
          (stats[prevDefKey] as number) -= powderData.defMinus * defMul
        }
      }
    }
  }

  // Apply set bonuses
  if (sets && sets.length > 0) {
    // Count equipped items per set
    const setCounts = new Map<string, number>()
    for (const slot of slots) {
      const item = equipment[slot]
      if (item?.set) {
        setCounts.set(item.set, (setCounts.get(item.set) || 0) + 1)
      }
    }

    // Apply active bonuses
    for (const [setName, count] of setCounts) {
      const setData = sets.find(s => s.name === setName)
      if (!setData) continue
      const bonuses = getActiveSetBonuses(setData, count)
      const SKILL_KEYS = new Set(['strength', 'dexterity', 'intelligence', 'defense', 'agility'])
      for (const [rawStat, value] of Object.entries(bonuses)) {
        const stat = RAW_ID_TO_NAME[rawStat] ?? rawStat
        if (SKILL_KEYS.has(stat)) {
          stats.skillBonuses[stat as keyof SkillPoints] += value
        } else {
          stats.identifications[stat] = (stats.identifications[stat] || 0) + value
        }
        stats.setBonuses[stat] = (stats.setBonuses[stat] || 0) + value
      }
    }
  }

  // Merge extra identifications (tomes, party buffs) before Radiance and before EHP
  if (extraIds) {
    for (const [key, val] of Object.entries(extraIds)) {
      stats.identifications[key] = (stats.identifications[key] || 0) + val
    }
  }

  // Apply Radiance/Divine Honor/Shine/Judgement boosts to identifications
  if (radianceEnabled || divineHonorEnabled || shineEnabled || judgementEnabled) {
    applyRadianceBoost(stats.identifications, radianceEnabled ?? false, divineHonorEnabled ?? false, shineEnabled ?? false, judgementEnabled ?? false)
    // Also boost raw defense values (stored on MergedStats, not identifications)
    let boost = 1
    if (radianceEnabled) boost += 0.15
    if (divineHonorEnabled) boost += 0.05
    if (shineEnabled) boost += 0.05
    if (judgementEnabled) boost = 1.4
    for (const field of RADIANCE_RAW_DEF_FIELDS) {
      const val = stats[field] as number
      if (val > 0) {
        (stats[field] as number) = Math.floor(val * boost)
      }
    }
  }

  // healthBonus is a raw HP identification (flat HP bonus/penalty) -- add directly to total HP
  const healthBonusFlat = stats.identifications['healthBonus'] || 0
  stats.healthBonus = healthBonusFlat
  if (healthBonusFlat !== 0) {
    stats.health += healthBonusFlat
  }

  // --- Compute final elemental defenses (raw + % modifiers from IDs) ---
  const rDefPct = stats.identifications['rDefPct'] || 0 // rainbow defense %
  for (const elem of ELEMENTS) {
    const rawDefKey = `${elem}Defense` as keyof MergedStats
    const finalDefKey = `${elem}DefenseFinal` as keyof MergedStats
    const rawDef = stats[rawDefKey] as number
    // Element-specific defence % IDs use British spelling (earthDefence, etc.)
    const elemDefPct = stats.identifications[`${elem}Defence`] || 0
    const finalDef = rawToPctUncapped(rawDef, (elemDefPct + rDefPct) / 100)
    ;(stats[finalDefKey] as number) = Math.round(finalDef)
  }

  // --- WynnBuilder EHP formula (skillpoint-based) ---
  // Default skill points if not provided (backwards compatibility)
  const sp = skillPoints ?? { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }

  // WynnBuilder formula from builder_graph.js getDefenseStats()
  const def_pct = skillPointsToPercentage(sp.defense) * 0.867
  const agi_pct = skillPointsToPercentage(sp.agility) * 0.951

  stats.defPercent = def_pct * 100
  stats.agiPercent = agi_pct * 100

  // Total HP (clamped to minimum 5)
  let totalHp = stats.health
  if (totalHp < 5) totalHp = 5

  // classDef from weapon type (shaman=0.60, archer=0.70, mage=0.80, warrior/assassin=1.0)
  // defMult = (2 - classDef), then further reduced by ability tree defMult entries
  const classDef = weaponType ? (CLASS_DEFENSE_VALUES[weaponType] ?? 1) : 1
  let defMult = 2 - classDef
  if (defMultMap) {
    for (const v of Object.values(defMultMap)) {
      defMult *= (1 - v / 100)
    }
  }

  // agiDef = 90 (WynnBuilder build.js:93 -- statMap.set("agiDef", 90))
  const agiDef = 90
  const agi_reduction = (100 - agiDef) / 100

  // EHP divisor (used for both EHP and EHPR)
  // ehp = totalHp / (agi_reduction * agi_pct + (1 - agi_pct) * (1 - def_pct)) / defMult
  const ehpDivisor = (agi_reduction * agi_pct + (1 - agi_pct) * (1 - def_pct)) * defMult

  // EHP with agility
  stats.ehp = ehpDivisor > 0 ? Math.round(totalHp / ehpDivisor) : totalHp
  // EHP without agility (defense only)
  const ehpNoAgiDivisor = (1 - def_pct) * defMult
  stats.ehpNoAgi = ehpNoAgiDivisor > 0 ? Math.round(totalHp / ehpNoAgiDivisor) : totalHp

  // --- Per-element EHP (combines skillpoint-based EHP divisor with elemental defense) ---
  for (const elem of ELEMENTS) {
    const finalDefKey = `${elem}DefenseFinal` as keyof MergedStats
    const ehpKey = `ehp${elem.charAt(0).toUpperCase()}${elem.slice(1)}` as keyof MergedStats
    const elemDefPct = defenseToPercent(stats[finalDefKey] as number)
    const clampedElemDef = Math.min(0.9999, elemDefPct)
    const combinedDivisor = ehpDivisor * (1 - clampedElemDef)
    ;(stats[ehpKey] as number) = combinedDivisor > 0 ? Math.round(totalHp / combinedDivisor) : totalHp
  }

  // --- HPR / EHPR ---
  const hprRaw = stats.identifications['rawHealthRegen'] || 0
  const hprPct = stats.identifications['healthRegen'] || 0
  const totalHpr = rawToPct(hprRaw, hprPct / 100)
  stats.hpr = Math.round(totalHpr)
  // EHPR uses same divisor as EHP
  stats.ehpr = ehpDivisor > 0 ? Math.round(totalHpr / ehpDivisor) : Math.round(totalHpr)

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

// Max assignable skill points — exact WynnBuilder formula from build_utils.js:31-39
// Cap is always 200 at level >= 101 (levels 102+ grant no extra SP).
export function getMaxSkillPoints(level: number): number {
  if (level < 1) return 0
  if (level >= 101) return 200
  return (level - 1) * 2
}

// Map WynnBuilder raw tome stat keys → our identification names.
// Skill point keys (str/dex/int/def/agi) are excluded (handled by getTomeSkillBonuses).
const TOME_STAT_TO_ID: Record<string, string> = {
  sdPct: 'spellDamage', sdRaw: 'rawSpellDamage',
  mdPct: 'mainAttackDamage', mdRaw: 'rawMainAttackDamage',
  damPct: 'damageBonus', damRaw: 'rawDamage',
  mr: 'manaRegen', ms: 'manaSteal', ls: 'lifeSteal',
  hprPct: 'healthRegen', hprRaw: 'rawHealthRegen',
  spd: 'walkSpeed',
  eDamPct: 'earthDamage', tDamPct: 'thunderDamage',
  wDamPct: 'waterDamage', fDamPct: 'fireDamage', aDamPct: 'airDamage',
  eDefPct: 'earthDefence', tDefPct: 'thunderDefence',
  wDefPct: 'waterDefence', fDefPct: 'fireDefence', aDefPct: 'airDefence',
  hp: 'healthBonus',
  hpBonus: 'healthBonus',
  xpb: 'xpBonus', lb: 'lootBonus', lq: 'lootQuality',
  spRegen: 'soulPointRegen', eSteal: 'emeraldStealing',
  critDamPct: 'criticalDamageBonus',
  poison: 'poison', thorns: 'thorns', ref: 'reflection', expd: 'exploding',
  spPct1: 'spellCostPct1', spRaw1: 'spellCostRaw1',
  spPct2: 'spellCostPct2', spRaw2: 'spellCostRaw2',
  spPct3: 'spellCostPct3', spRaw3: 'spellCostRaw3',
  spPct4: 'spellCostPct4', spRaw4: 'spellCostRaw4',
}

// Multipliers: weapon tome slots equip 2 tomes, armor tome slots equip 4 tomes
const TOME_SLOT_MULTIPLIER: Partial<Record<TomeSlot, number>> = {
  weapon_tome_1: 2,
  armor_tome_1: 4,
}

/**
 * Compute total identification stat bonuses from all equipped tomes.
 * WynnBuilder merges tome stats into pre_scale_agg_node (before Radiance).
 * Skill point keys are excluded (use getTomeSkillBonuses for those).
 * Weapon tome counts as 2, armor tome counts as 4.
 */
export function getTomeIdentifications(
  tomes: Record<TomeSlot, string | null>,
  allTomes: ParsedTome[],
): Record<string, number> {
  const ids: Record<string, number> = {}
  const tomeByName = new Map(allTomes.map(t => [t.name, t]))
  for (const [slot, tomeName] of Object.entries(tomes) as [TomeSlot, string | null][]) {
    if (!tomeName) continue
    const tome = tomeByName.get(tomeName)
    if (!tome) continue
    const mult = TOME_SLOT_MULTIPLIER[slot] ?? 1
    for (const [rawKey, idName] of Object.entries(TOME_STAT_TO_ID)) {
      const val = tome.stats[rawKey]
      if (typeof val === 'number' && val !== 0) {
        ids[idName] = (ids[idName] || 0) + val * mult
      }
    }
  }
  return ids
}

/**
 * Compute total skill point bonuses from equipped weapon/armor tomes.
 * Tome stats use raw WB keys: str, dex, int, def, agi.
 * Weapon tome counts as 2, armor tome counts as 4.
 */
export function getTomeSkillBonuses(
  tomes: Record<TomeSlot, string | null>,
  allTomes: ParsedTome[],
): SkillPoints {
  const sp: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
  const tomeByName = new Map(allTomes.map(t => [t.name, t]))

  for (const [slot, tomeName] of Object.entries(tomes) as [TomeSlot, string | null][]) {
    if (!tomeName) continue
    const tome = tomeByName.get(tomeName)
    if (!tome) continue
    const mult = TOME_SLOT_MULTIPLIER[slot] ?? 1
    sp.strength += (tome.stats.str || 0) * mult
    sp.dexterity += (tome.stats.dex || 0) * mult
    sp.intelligence += (tome.stats.int || 0) * mult
    sp.defense += (tome.stats.def || 0) * mult
    sp.agility += (tome.stats.agi || 0) * mult
  }

  return sp
}

// Element to defense stat key mapping
export function elementToDefenseKey(element: Element): string {
  return `${element}Defense`
}

// Raw (flat) identification names -- based on parser.ts idMap isRaw flags.
// These are NOT percentage stats (no % suffix in display).
const RAW_STAT_NAMES = new Set([
  'rawSpellDamage', 'rawMainAttackDamage', 'rawDamage',
  'rainbowRawSpellDamage', 'rainbowRawMainAttackDamage', 'rainbowRawDamage',
  'manaRegen', 'manaSteal', 'lifeSteal', 'rawHealthRegen',
  'spellCostRaw1', 'spellCostRaw2', 'spellCostRaw3', 'spellCostRaw4',
  'jumpHeight', 'poison', 'healthBonus',
  'rawStrength', 'rawDexterity', 'rawIntelligence', 'rawDefence', 'rawAgility',
  'rawNeutralDamage',
  'rawAttackSpeed', 'atkTier',
  'maxMana',
  // Element-specific raw IDs
  'eMdRaw', 'eSdRaw', 'tMdRaw', 'tSdRaw', 'wMdRaw', 'wSdRaw', 'fMdRaw', 'fSdRaw', 'aMdRaw', 'aSdRaw',
  'nMdRaw', 'nSdRaw', 'nDamRaw',
  'eDamRaw', 'tDamRaw', 'wDamRaw', 'fDamRaw', 'aDamRaw',
  'rDamRaw', 'rSdRaw', 'rMdRaw',
  // Additive damage
  'nDamAddMin', 'nDamAddMax', 'eDamAddMin', 'eDamAddMax',
  'tDamAddMin', 'tDamAddMax', 'wDamAddMin', 'wDamAddMax',
  'fDamAddMin', 'fDamAddMax', 'aDamAddMin', 'aDamAddMax',
  'rDamAddMin', 'rDamAddMax',
  // WB raw name fallbacks (set bonuses may use these directly)
  'sdRaw', 'mdRaw', 'damRaw', 'mr', 'ms', 'ls', 'hprRaw', 'jh',
  'spRaw1', 'spRaw2', 'spRaw3', 'spRaw4', 'kb', 'hpBonus',
  'rSdRaw', 'rMdRaw', 'rDamRaw',
])

// Stats that display with a custom unit suffix instead of plain value or %
export const STAT_UNIT: Record<string, string> = {
  manaSteal: '/3s', ms: '/3s',
  manaRegen: '/5s', mr: '/5s',
}

// Returns true if the stat value should be shown with a % suffix.
export function isPercentageStat(statName: string): boolean {
  return !RAW_STAT_NAMES.has(statName)
}

// Canonical display order for identifications
export const STAT_ORDER: string[] = [
  // Health
  'healthBonus',
  // Movement
  'walkSpeed', 'sprint', 'sprintRegen',
  // Mana
  'manaRegen', 'manaSteal', 'maxMana',
  // Jump
  'jumpHeight',
  // Generic damage
  'damageBonus', 'rawDamage',
  // Spell damage
  'spellDamage', 'rawSpellDamage',
  // Main attack damage
  'mainAttackDamage', 'rawMainAttackDamage',
  // Spell costs
  'spellCostPct1', 'spellCostRaw1',
  'spellCostPct2', 'spellCostRaw2',
  'spellCostPct3', 'spellCostRaw3',
  'spellCostPct4', 'spellCostRaw4',
  'spPct1Final', 'spPct2Final', 'spPct3Final', 'spPct4Final',
  // Attack speed
  'rawAttackSpeed', 'atkTier',
  // Sustain
  'rawHealthRegen', 'healthRegen', 'lifeSteal', 'healingBonus',
  // Element damage %  and raw (per element)
  'earthDamage', 'eDamRaw',
  'thunderDamage', 'tDamRaw',
  'waterDamage', 'wDamRaw',
  'fireDamage', 'fDamRaw',
  'airDamage', 'aDamRaw',
  // Neutral damage
  'nDamPct', 'nDamRaw',
  // Element main attack damage
  'eMdPct', 'eMdRaw', 'tMdPct', 'tMdRaw', 'wMdPct', 'wMdRaw', 'fMdPct', 'fMdRaw', 'aMdPct', 'aMdRaw',
  'nMdPct', 'nMdRaw',
  // Element spell damage
  'eSdPct', 'eSdRaw', 'tSdPct', 'tSdRaw', 'wSdPct', 'wSdRaw', 'fSdPct', 'fSdRaw', 'aSdPct', 'aSdRaw',
  'nSdPct', 'nSdRaw',
  // Rainbow damage
  'rainbowDamage', 'rainbowRawDamage',
  'rainbowSpellDamage', 'rainbowRawSpellDamage',
  'rainbowMainAttackDamage', 'rainbowRawMainAttackDamage',
  'rDefPct',
  // Additive damage
  'nDamAddMin', 'nDamAddMax',
  'eDamAddMin', 'eDamAddMax', 'tDamAddMin', 'tDamAddMax',
  'wDamAddMin', 'wDamAddMax', 'fDamAddMin', 'fDamAddMax',
  'aDamAddMin', 'aDamAddMax', 'rDamAddMin', 'rDamAddMax',
  // Main attack range
  'mainAttackRange',
  // Critical
  'criticalDamageBonus',
  // Economy / utility
  'xpBonus', 'lootQuality', 'lootBonus', 'soulPointRegen', 'emeraldStealing',
  // Combat misc
  'reflection', 'thorns', 'exploding', 'poison', 'knockback', 'weakenEnemy', 'slowEnemy',
  // Defences
  'earthDefence', 'thunderDefence', 'waterDefence', 'fireDefence', 'airDefence',
]
export const STAT_ORDER_MAP = new Map(STAT_ORDER.map((name, i) => [name, i]))

// Human-readable display names matching WynnBuilder's UI.
const STAT_DISPLAY_NAMES: Record<string, string> = {
  // Damage
  spellDamage: 'Spell Damage',
  rawSpellDamage: 'Spell Damage',
  mainAttackDamage: 'Main Attack Damage',
  rawMainAttackDamage: 'Main Attack Damage',
  damageBonus: 'Damage',
  rawDamage: 'Damage',
  rainbowSpellDamage: 'Elemental Spell Damage',
  rainbowRawSpellDamage: 'Elemental Spell Damage',
  rainbowMainAttackDamage: 'Elemental Main Attack Damage',
  rainbowRawMainAttackDamage: 'Elemental Main Attack Damage',
  rainbowDamage: 'Elemental Damage',
  rainbowRawDamage: 'Elemental Damage',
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
  // Raw skill bonuses (crafted items)
  rawStrength: 'Strength',
  rawDexterity: 'Dexterity',
  rawIntelligence: 'Intelligence',
  rawDefence: 'Defence',
  rawAgility: 'Agility',
  rawNeutralDamage: 'Neutral Damage',
  // Sustain
  manaRegen: 'Mana Regen',
  manaSteal: 'Mana Steal',
  lifeSteal: 'Life Steal',
  healthRegen: 'Health Regen',
  rawHealthRegen: 'Health Regen',
  healingBonus: 'Healing Efficiency',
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
  // Attack speed
  rawAttackSpeed: 'Attack Speed',
  atkTier: 'Attack Speed',
  // WB raw name fallbacks (for set bonuses that bypass parser translation)
  sdPct: 'Spell Damage', sdRaw: 'Spell Damage',
  mdPct: 'Main Attack Damage', mdRaw: 'Main Attack Damage',
  damPct: 'Damage', damRaw: 'Damage',
  mr: 'Mana Regen', ms: 'Mana Steal', ls: 'Life Steal',
  hprPct: 'Health Regen', hprRaw: 'Health Regen',
  spd: 'Walk Speed', jh: 'Jump Height',
  eDamPct: 'Earth Damage', tDamPct: 'Thunder Damage', wDamPct: 'Water Damage', fDamPct: 'Fire Damage', aDamPct: 'Air Damage',
  eDefPct: 'Earth Defence', tDefPct: 'Thunder Defence', wDefPct: 'Water Defence', fDefPct: 'Fire Defence', aDefPct: 'Air Defence',
  spPct1: '1st Spell Cost', spRaw1: '1st Spell Cost',
  spPct2: '2nd Spell Cost', spRaw2: '2nd Spell Cost',
  spPct3: '3rd Spell Cost', spRaw3: '3rd Spell Cost',
  spPct4: '4th Spell Cost', spRaw4: '4th Spell Cost',
  sprintReg: 'Sprint Regen',
  xpb: 'XP Bonus', lb: 'Loot Bonus', lq: 'Loot Quality',
  spRegen: 'Soul Point Regen', eSteal: 'Emerald Stealing',
  expd: 'Exploding', ref: 'Reflection',
  critDamPct: 'Critical Damage', kb: 'Knockback',
  healPct: 'Healing Efficiency',
  rSdPct: 'Elemental Spell Damage', rSdRaw: 'Elemental Spell Damage',
  rMdPct: 'Elemental Main Attack Damage', rMdRaw: 'Elemental Main Attack Damage',
  rDamPct: 'Elemental Damage', rDamRaw: 'Elemental Damage',
  // Max mana / range
  maxMana: 'Max Mana',
  mainAttackRange: 'Main Attack Range',
  // Neutral element-specific
  nDamPct: 'Neutral Damage',
  nDamRaw: 'Neutral Damage',
  nMdPct: 'Neutral Main Attack Damage',
  nMdRaw: 'Neutral Main Attack Damage',
  nSdPct: 'Neutral Spell Damage',
  nSdRaw: 'Neutral Spell Damage',
  // Earth element-specific
  eMdPct: 'Earth Main Attack Damage',
  eMdRaw: 'Earth Main Attack Damage',
  eSdPct: 'Earth Spell Damage',
  eSdRaw: 'Earth Spell Damage',
  eDamRaw: 'Earth Damage',
  // Thunder element-specific
  tMdPct: 'Thunder Main Attack Damage',
  tMdRaw: 'Thunder Main Attack Damage',
  tSdPct: 'Thunder Spell Damage',
  tSdRaw: 'Thunder Spell Damage',
  tDamRaw: 'Thunder Damage',
  // Water element-specific
  wMdPct: 'Water Main Attack Damage',
  wMdRaw: 'Water Main Attack Damage',
  wSdPct: 'Water Spell Damage',
  wSdRaw: 'Water Spell Damage',
  wDamRaw: 'Water Damage',
  // Fire element-specific
  fMdPct: 'Fire Main Attack Damage',
  fMdRaw: 'Fire Main Attack Damage',
  fSdPct: 'Fire Spell Damage',
  fSdRaw: 'Fire Spell Damage',
  fDamRaw: 'Fire Damage',
  // Air element-specific
  aMdPct: 'Air Main Attack Damage',
  aMdRaw: 'Air Main Attack Damage',
  aSdPct: 'Air Spell Damage',
  aSdRaw: 'Air Spell Damage',
  aDamRaw: 'Air Damage',
  // Elemental (rainbow) element-specific
  rDefPct: 'Elemental Defence',
  // Additive damage
  nDamAddMin: 'Neutral Damage Min',
  nDamAddMax: 'Neutral Damage Max',
  eDamAddMin: 'Earth Damage Min',
  eDamAddMax: 'Earth Damage Max',
  tDamAddMin: 'Thunder Damage Min',
  tDamAddMax: 'Thunder Damage Max',
  wDamAddMin: 'Water Damage Min',
  wDamAddMax: 'Water Damage Max',
  fDamAddMin: 'Fire Damage Min',
  fDamAddMax: 'Fire Damage Max',
  aDamAddMin: 'Air Damage Min',
  aDamAddMax: 'Air Damage Max',
  rDamAddMin: 'Elemental Damage Min',
  rDamAddMax: 'Elemental Damage Max',
  // Spell cost final
  spPct1Final: '1st Spell Cost Final',
  spPct2Final: '2nd Spell Cost Final',
  spPct3Final: '3rd Spell Cost Final',
  spPct4Final: '4th Spell Cost Final',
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
