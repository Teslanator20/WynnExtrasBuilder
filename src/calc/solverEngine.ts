// Solver engine — core search algorithm for build optimization
// Finds optimal equipment combination for maximum combo damage
// Based on WynnBuilder beta solver (alex-guha/wynnbuilder-beta.github.io)

import type { Item, SkillPoints, ClassType, Element, ItemType } from '../data/items'
import type { EquipmentSlot, PowderAssignment } from '../store/buildStore'
import type { SpellDefinition } from './damage'
import type { ItemSet } from '../data/sets'
import type { DataSource } from '../store/dataStore'
import { calculateSpellDamage, calculateMeleeDamage, skillPointsToPercentage, applyWeaponPowders } from './damage'
import { mergeEquipmentStats, applyRadianceBoost, getBaseHealth, CLASS_DEFENSE_VALUES, type MergedStats } from './stats'
import { getGameConstants } from '../data/powders'
import { getActiveSetBonuses } from '../data/sets'
import { RAW_ID_TO_NAME } from '../data/parser'
import { classToWeaponType } from '../store/buildStore'
import type { SolverStatMap, BoostEntry } from './boostRegistry'
import type { ParsedComboRow, BpConfig } from './comboDamage'
import {
  evalComboDamageWithBP, evalComboManaCheck,
  evalComboHealing, evalScoreDispatch,
} from './comboDamage'
import type { HealthConfig } from './manaSimulation'
import { computeRecastPenalties, DEFAULT_HEALTH_CONFIG } from './manaSimulation'

// ─── Human-readable → WB raw name mapping ─────────────────────────────────
// Inverse of RAW_ID_TO_NAME from parser.ts. Used to build SolverStatMaps.
const NAME_TO_RAW_ID: Record<string, string> = {}
for (const [raw, human] of Object.entries(RAW_ID_TO_NAME)) {
  NAME_TO_RAW_ID[human] = raw
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface BoostToken {
  name: string
  value: number
  is_pct?: boolean
  manual?: boolean // true = user-set, not auto-injected
}

export interface ComboRow {
  id: string
  spellIndex: number // 0=melee, 1-4=spells
  spellName: string
  qty?: number                    // cast count (default 1, supports fractional)
  boostTokens?: BoostToken[]      // per-row boost tokens
  dmgExcl?: boolean               // exclude from damage total
  manaExcl?: boolean              // exclude from mana tracking
  pseudo?: string                 // 'cancel_state:<name>' | 'mana_reset' | 'add_flat_mana'
  isMeleeTime?: boolean           // qty is seconds, not cast count
  castTime?: number               // override spell cast time (seconds)
  delay?: number                  // override post-cast delay (seconds)
  dpsHitsOverride?: number        // manual DPS hit count override
}

export type GuildTomeMode = 'off' | 'standard' | 'rainbow'

export interface BuildDirections {
  strength: boolean
  dexterity: boolean
  intelligence: boolean
  defense: boolean
  agility: boolean
}

export const DEFAULT_BUILD_DIRECTIONS: BuildDirections = {
  strength: true, dexterity: true, intelligence: true, defense: true, agility: true,
}

export type SolverTarget =
  | 'combo_damage' | 'ehp' | 'ehp_no_agi' | 'total_hp'
  | 'hpr' | 'ehpr' | 'spd' | 'poison' | 'lb' | 'xpb'
  | 'total_healing'

// ─── Roll Modes ──────────────────────────────────────────────────────────────
// Four roll groups with independent percentages (0-100).
// 100% = max roll, 0% = min roll, intermediate = linear interpolation.

export type RollGroup = 'damage' | 'mana' | 'healing' | 'misc'

export interface RollGroups {
  damage: number   // default 85
  mana: number     // default 100
  healing: number  // default 85
  misc: number     // default 85
}

export const ROLL_GROUP_DEFAULTS: RollGroups = { damage: 85, mana: 100, healing: 85, misc: 85 }

// Map human-readable identification names to their roll group
const ROLL_STAT_GROUP: Record<string, RollGroup> = {
  // Damage stats
  spellDamage: 'damage', rawSpellDamage: 'damage',
  mainAttackDamage: 'damage', rawMainAttackDamage: 'damage',
  damageBonus: 'damage', rawDamage: 'damage',
  criticalDamageBonus: 'damage', rawAttackSpeed: 'damage',
  earthDamage: 'damage', thunderDamage: 'damage', waterDamage: 'damage', fireDamage: 'damage', airDamage: 'damage',
  rainbowDamage: 'damage', rainbowRawDamage: 'damage',
  rainbowSpellDamage: 'damage', rainbowRawSpellDamage: 'damage',
  rainbowMainAttackDamage: 'damage', rainbowRawMainAttackDamage: 'damage',
  poison: 'damage',
  eMdPct: 'damage', eMdRaw: 'damage', eSdPct: 'damage', eSdRaw: 'damage', eDamRaw: 'damage',
  tMdPct: 'damage', tMdRaw: 'damage', tSdPct: 'damage', tSdRaw: 'damage', tDamRaw: 'damage',
  wMdPct: 'damage', wMdRaw: 'damage', wSdPct: 'damage', wSdRaw: 'damage', wDamRaw: 'damage',
  fMdPct: 'damage', fMdRaw: 'damage', fSdPct: 'damage', fSdRaw: 'damage', fDamRaw: 'damage',
  aMdPct: 'damage', aMdRaw: 'damage', aSdPct: 'damage', aSdRaw: 'damage', aDamRaw: 'damage',
  nMdPct: 'damage', nMdRaw: 'damage', nSdPct: 'damage', nSdRaw: 'damage', nDamPct: 'damage', nDamRaw: 'damage',
  // Mana stats
  manaRegen: 'mana', manaSteal: 'mana',
  spellCostPct1: 'mana', spellCostRaw1: 'mana',
  spellCostPct2: 'mana', spellCostRaw2: 'mana',
  spellCostPct3: 'mana', spellCostRaw3: 'mana',
  spellCostPct4: 'mana', spellCostRaw4: 'mana',
  // Healing stats
  healthRegen: 'healing', rawHealthRegen: 'healing',
  healingBonus: 'healing', lifeSteal: 'healing', healthBonus: 'healing',
  // Everything else defaults to 'misc'
}

function getRollGroup(statName: string): RollGroup {
  return ROLL_STAT_GROUP[statName] || 'misc'
}

function getRolledValue(min: number, max: number, pct: number): number {
  if (pct >= 100) return max
  if (pct <= 0) return min
  return Math.round(min + (pct / 100) * (max - min))
}

/** Create a copy of an item with identifications rolled according to rollGroups */
function applyRollMode(item: Item, rollGroups: RollGroups): Item {
  const newIds = item.identifications.map(id => {
    const group = getRollGroup(id.name)
    const pct = rollGroups[group]
    if (pct >= 100) return id // max roll, no change
    return { ...id, max: getRolledValue(id.min, id.max, pct) }
  })
  return { ...item, identifications: newIds }
}

/** Check if all roll groups are at 100% (max rolls) */
function allRollsMax(rollGroups: RollGroups): boolean {
  return rollGroups.damage >= 100 && rollGroups.mana >= 100 &&
         rollGroups.healing >= 100 && rollGroups.misc >= 100
}

export interface StatThreshold {
  stat: string       // stat name (identification name or derived stat like 'ehp')
  op: 'ge' | 'le'   // greater-or-equal or less-or-equal
  value: number
}

// All constrainable stats — identifications plus derived stats
export const CONSTRAINABLE_STATS = [
  // Derived stats
  { value: 'ehp', label: 'EHP' },
  { value: 'ehpNoAgi', label: 'EHP (No Agility)' },
  { value: 'totalHp', label: 'Total HP' },
  { value: 'hpr', label: 'Health Regen' },
  { value: 'ehpr', label: 'Effective HPR' },
  // Identifications
  { value: 'walkSpeed', label: 'Walk Speed %' },
  { value: 'spellDamage', label: 'Spell Damage %' },
  { value: 'rawSpellDamage', label: 'Raw Spell Damage' },
  { value: 'mainAttackDamage', label: 'Main Attack Damage %' },
  { value: 'rawMainAttackDamage', label: 'Raw Main Attack' },
  { value: 'damageBonus', label: 'Damage Bonus %' },
  { value: 'rawDamage', label: 'Raw Damage' },
  { value: 'criticalDamageBonus', label: 'Critical Damage %' },
  { value: 'healthBonus', label: 'Health Bonus' },
  { value: 'rawHealthRegen', label: 'Raw Health Regen' },
  { value: 'healthRegen', label: 'Health Regen %' },
  { value: 'manaRegen', label: 'Mana Regen' },
  { value: 'manaSteal', label: 'Mana Steal' },
  { value: 'lifeSteal', label: 'Life Steal' },
  { value: 'poison', label: 'Poison' },
  { value: 'thorns', label: 'Thorns' },
  { value: 'reflection', label: 'Reflection' },
  { value: 'xpBonus', label: 'XP Bonus' },
  { value: 'lootBonus', label: 'Loot Bonus' },
  { value: 'lootQuality', label: 'Loot Quality' },
  { value: 'emeraldStealing', label: 'Emerald Stealing' },
  { value: 'soulPointRegen', label: 'Soul Point Regen' },
  { value: 'earthDamage', label: 'Earth Damage %' },
  { value: 'thunderDamage', label: 'Thunder Damage %' },
  { value: 'waterDamage', label: 'Water Damage %' },
  { value: 'fireDamage', label: 'Fire Damage %' },
  { value: 'airDamage', label: 'Air Damage %' },
  { value: 'earthDefence', label: 'Earth Defence %' },
  { value: 'thunderDefence', label: 'Thunder Defence %' },
  { value: 'waterDefence', label: 'Water Defence %' },
  { value: 'fireDefence', label: 'Fire Defence %' },
  { value: 'airDefence', label: 'Air Defence %' },
  { value: 'spellCostPct1', label: 'Spell Cost % 1st' },
  { value: 'spellCostRaw1', label: 'Spell Cost Raw 1st' },
  { value: 'spellCostPct2', label: 'Spell Cost % 2nd' },
  { value: 'spellCostRaw2', label: 'Spell Cost Raw 2nd' },
  { value: 'spellCostPct3', label: 'Spell Cost % 3rd' },
  { value: 'spellCostRaw3', label: 'Spell Cost Raw 3rd' },
  { value: 'spellCostPct4', label: 'Spell Cost % 4th' },
  { value: 'spellCostRaw4', label: 'Spell Cost Raw 4th' },
  { value: 'rawAttackSpeed', label: 'Raw Attack Speed' },
  { value: 'rDefPct', label: 'Rainbow Defence %' },
  // Skill points (effective = assigned + equipment + tome bonuses)
  { value: 'strength', label: 'Strength (SP)' },
  { value: 'dexterity', label: 'Dexterity (SP)' },
  { value: 'intelligence', label: 'Intelligence (SP)' },
  { value: 'defense', label: 'Defense (SP)' },
  { value: 'agility', label: 'Agility (SP)' },
] as const

export interface SolverConfig {
  classType: ClassType
  level: number
  weapon: Item
  weaponPowders: PowderAssignment[]
  combo: ComboRow[]
  // Boosts
  radianceEnabled: boolean
  divineHonorEnabled: boolean
  warScreamEnabled: boolean
  emboldCryEnabled: boolean
  vengefulSpiritEnabled: boolean
  fortitudeEnabled: boolean
  eldritchCallEnabled: boolean
  shineEnabled: boolean
  // Guild tome
  guildTomeMode: GuildTomeMode
  // Constraints
  minEHP: number       // legacy — kept for backwards compat, converted to threshold internally
  minWalkSpeed: number // legacy — kept for backwards compat, converted to threshold internally
  thresholds: StatThreshold[]
  lockedSlots: Partial<Record<EquipmentSlot, Item>>
  blacklist: string[]
  // Roll modes — per-group identification roll percentages (0-100)
  rollGroups: RollGroups
  // Build directions — which SP types are enabled for item filtering
  buildDirections: BuildDirections
  // Level range — min/max item level for filtering
  levelMin: number
  levelMax: number
  // No Major IDs — exclude items with major IDs from pools
  noMajorIds: boolean
  // Mana constraint — whether to check mana sustainability
  manaEnabled: boolean
  // Optimization target
  target: SolverTarget
  // Atree pre-computed data
  spells: SpellDefinition[]
  meleeSpell: SpellDefinition | null
  extraIdentifications: Record<string, number>
  damMult: Record<string, number>
  defMult: Record<string, number>
  healMult: Record<string, number>
  atreeRawStatIds: Record<string, number>
  // Tomes
  tomeIdentifications: Record<string, number>
  tomeSkillBonuses: SkillPoints
  // ─── New: Combo engine parity fields ─────────────────────────────────────
  // Pre-parsed combo rows with spells resolved (null = use legacy path)
  parsedCombo?: ParsedComboRow[] | null
  // Boost registry from atree (null = no per-row boosts)
  boostRegistry?: BoostEntry[] | null
  // Health config for Blood Pact/mana simulation (null = no BP)
  healthConfig?: HealthConfig | null
  // Merged atree data for spell prop overrides (null = no overrides)
  atreeMerged?: Map<number, any> | null
  // Mana constraint: combo cycle time in seconds (0 = no mana constraint)
  comboTime?: number
  // Mana check mode: true = end_mana > 0, false = deficit <= 5
  allowDowntime?: boolean
  // Weapon statMap for combo engine (null = build from weapon Item)
  weaponStatMap?: SolverStatMap | null
  // Active major IDs on equipped items
  activeMajorIDs?: Set<string> | null
}

export interface SolverResult {
  equipment: Record<EquipmentSlot, Item | null>
  powders: Record<EquipmentSlot, PowderAssignment[]>
  skillPoints: SkillPoints
  score: number
  ehp: number
  walkSpeed: number
  comboDetails: { name: string; damage: number }[]
}

export interface WorkerInitPayload {
  config: SolverConfig
  itemPools: Record<string, SerializedItem[]> // slot -> items
  sets: ItemSet[]
  source: DataSource
  partitionStart: number
  partitionEnd: number
  partitionSlot: string // which slot is partitioned
  workerIndex: number
  totalWorkers: number
}

// Simplified item for serialization to worker
export interface SerializedItem {
  item: Item
  priority: number
}

// Armor/accessory slot order for search (weapon is fixed)
const SEARCH_SLOTS: EquipmentSlot[] = [
  'helmet', 'chestplate', 'leggings', 'boots', 'ring1', 'ring2', 'bracelet', 'necklace',
]

const SKILLS: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']

function zeroSP(): SkillPoints {
  return { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
}

// ─── Item Filtering ──────────────────────────────────────────────────────────

const SLOT_TO_TYPES: Record<string, ItemType[]> = {
  helmet: ['helmet'],
  chestplate: ['chestplate'],
  leggings: ['leggings'],
  boots: ['boots'],
  ring1: ['ring'],
  ring2: ['ring'],
  bracelet: ['bracelet'],
  necklace: ['necklace'],
}

export interface FilterOptions {
  minLevel?: number          // Minimum item level (skip items below this)
  excludeMajorIds?: boolean  // Skip items that have major IDs
  disabledSPTypes?: Set<string> // SP types the build doesn't invest in (skip items requiring those)
}

export function filterItemsForSolver(
  items: Item[],
  level: number,
  classType: ClassType,
  blacklist: Set<string>,
  options?: FilterOptions,
): Map<string, Item[]> {
  const pools = new Map<string, Item[]>()
  const weaponType = classToWeaponType(classType)
  const minLevel = options?.minLevel ?? 0
  const excludeMajorIds = options?.excludeMajorIds ?? false
  const disabledSP = options?.disabledSPTypes

  for (const slot of SEARCH_SLOTS) {
    const types = SLOT_TO_TYPES[slot]
    const pool: Item[] = []

    for (const item of items) {
      // Basic filters
      if (!types.includes(item.type)) continue
      if (item.level > level) continue
      if (item.level < minLevel) continue
      if (item.isCrafted) continue
      if (blacklist.has(item.name)) continue

      // Class restriction check
      if (item.classReq && item.classReq !== classType) continue

      // For weapon-class items that don't have classReq but have a weapon type
      if (item.category === 'weapon' && item.type !== weaponType) continue

      // Major ID restriction: skip items with major IDs if requested
      if (excludeMajorIds && item.majorIds && item.majorIds.length > 0) continue

      // Build direction filtering: skip items that require SP in disabled types
      if (disabledSP) {
        let blocked = false
        for (const skill of SKILLS) {
          if (disabledSP.has(skill) && (item.skillReqs[skill] || 0) > 0) {
            blocked = true
            break
          }
        }
        if (blocked) continue
      }

      pool.push(item)
    }

    pools.set(slot, pool)
  }

  return pools
}

// ─── Sensitivity-Based Priority Scoring ──────────────────────────────────────

// Stats that affect damage calculation
const PERTURBABLE_STATS = [
  // Generic damage
  'spellDamage', 'rawSpellDamage', 'mainAttackDamage', 'rawMainAttackDamage',
  'damageBonus', 'rawDamage', 'criticalDamageBonus',
  // Element damage %
  'earthDamage', 'thunderDamage', 'waterDamage', 'fireDamage', 'airDamage',
  // Element-specific passthrough
  'eMdPct', 'eMdRaw', 'eSdPct', 'eSdRaw', 'eDamRaw',
  'tMdPct', 'tMdRaw', 'tSdPct', 'tSdRaw', 'tDamRaw',
  'wMdPct', 'wMdRaw', 'wSdPct', 'wSdRaw', 'wDamRaw',
  'fMdPct', 'fMdRaw', 'fSdPct', 'fSdRaw', 'fDamRaw',
  'aMdPct', 'aMdRaw', 'aSdPct', 'aSdRaw', 'aDamRaw',
  'nMdPct', 'nMdRaw', 'nSdPct', 'nSdRaw', 'nDamPct', 'nDamRaw',
  // Rainbow
  'rainbowDamage', 'rainbowRawDamage', 'rainbowSpellDamage', 'rainbowRawSpellDamage',
  'rainbowMainAttackDamage', 'rainbowRawMainAttackDamage',
  // Attack speed
  'rawAttackSpeed',
  // Defense / health
  'healthBonus', 'rawHealthRegen', 'healthRegen',
  'earthDefence', 'thunderDefence', 'waterDefence', 'fireDefence', 'airDefence',
  // Mana
  'manaRegen', 'manaSteal', 'maxMana',
  // Spell costs
  'spellCostPct1', 'spellCostPct2', 'spellCostPct3', 'spellCostPct4',
  'spellCostRaw1', 'spellCostRaw2', 'spellCostRaw3', 'spellCostRaw4',
  // Utility
  'walkSpeed', 'poison', 'lootBonus', 'xpBonus', 'healingBonus', 'lifeSteal',
  'rDefPct',
]

/**
 * Extract score for the given target from merged stats.
 * Simple targets read directly from merged stats; combo_damage requires full damage calc.
 */
function extractTargetScore(
  target: SolverTarget,
  merged: MergedStats,
  config: SolverConfig,
  skillPoints: SkillPoints,
  _weaponType: string,
  _sets: ItemSet[],
  source: DataSource,
): number {
  switch (target) {
    case 'ehp': return merged.ehp
    case 'ehp_no_agi': return merged.ehpNoAgi
    case 'total_hp': return merged.health
    case 'hpr': return merged.hpr
    case 'ehpr': return merged.ehpr
    case 'spd': return merged.identifications['walkSpeed'] || 0
    case 'poison': return merged.identifications['poison'] || 0
    case 'lb': return merged.identifications['lootBonus'] || 0
    case 'xpb': return merged.identifications['xpBonus'] || 0
    case 'total_healing': return 0 // Only computed via combo engine
    case 'combo_damage':
    default:
      return computeComboScore(config, merged.identifications, skillPoints, config.weaponPowders, config.damMult, merged.health, config.healMult, source)
  }
}

/** Get stat value from merged stats for threshold checking */
function getThresholdStatValue(merged: MergedStats, stat: string, effectiveSP?: SkillPoints): number {
  switch (stat) {
    case 'ehp': return merged.ehp
    case 'ehpNoAgi': return merged.ehpNoAgi
    case 'totalHp': return merged.health
    case 'hpr': return merged.hpr
    case 'ehpr': return merged.ehpr
    case 'strength': return effectiveSP?.strength ?? 0
    case 'dexterity': return effectiveSP?.dexterity ?? 0
    case 'intelligence': return effectiveSP?.intelligence ?? 0
    case 'defense': return effectiveSP?.defense ?? 0
    case 'agility': return effectiveSP?.agility ?? 0
    default: return merged.identifications[stat] || 0
  }
}

function checkThresholds(merged: MergedStats, thresholds: StatThreshold[], effectiveSP?: SkillPoints): boolean {
  for (const t of thresholds) {
    const val = getThresholdStatValue(merged, t.stat, effectiveSP)
    if (t.op === 'ge' && val < t.value) return false
    if (t.op === 'le' && val > t.value) return false
  }
  return true
}

function computeBaselineScore(
  config: SolverConfig,
  identifications: Record<string, number>,
  skillPoints: SkillPoints,
  weaponType: string,
  sets: ItemSet[],
  source: DataSource,
): number {
  const equipment: Record<EquipmentSlot, Item | null> = {
    helmet: null, chestplate: null, leggings: null, boots: null,
    weapon: config.weapon, ring1: null, ring2: null, bracelet: null, necklace: null,
  }
  const powders: Record<EquipmentSlot, PowderAssignment[]> = {
    helmet: [], chestplate: [], leggings: [], boots: [],
    weapon: config.weaponPowders, ring1: [], ring2: [], bracelet: [], necklace: [],
  }

  const merged = mergeEquipmentStats(
    equipment, powders, config.level, skillPoints, weaponType,
    config.defMult, sets, config.radianceEnabled, config.divineHonorEnabled,
    { ...identifications, ...config.tomeIdentifications, ...config.atreeRawStatIds },
    source, config.shineEnabled,
  )

  return extractTargetScore(config.target, merged, config, skillPoints, weaponType, sets, source)
}

// Per-stat calibrated default deltas — used when fewer than 3 items in pools have the stat.
// Matches reference solver's _DEFAULT_DELTAS (item_priority.js lines 82-100).
// Uses WynnExtras human-readable names where applicable; passthrough WB names for element-specific.
const DEFAULT_DELTAS: Record<string, number> = {
  // Generic damage
  spellDamage: 25, rawSpellDamage: 150, mainAttackDamage: 25, rawMainAttackDamage: 150,
  damageBonus: 20, rawDamage: 100, criticalDamageBonus: 30,
  // Element damage % (human-readable)
  earthDamage: 20, thunderDamage: 20, waterDamage: 20, fireDamage: 20, airDamage: 20,
  // Element-specific passthrough (WB raw names)
  eDamRaw: 100, tDamRaw: 100, wDamRaw: 100, fDamRaw: 100, aDamRaw: 100,
  eSdPct: 20, tSdPct: 20, wSdPct: 20, fSdPct: 20, aSdPct: 20,
  eSdRaw: 100, tSdRaw: 100, wSdRaw: 100, fSdRaw: 100, aSdRaw: 100,
  eMdPct: 20, tMdPct: 20, wMdPct: 20, fMdPct: 20, aMdPct: 20,
  eMdRaw: 100, tMdRaw: 100, wMdRaw: 100, fMdRaw: 100, aMdRaw: 100,
  // Rainbow
  rainbowSpellDamage: 15, rainbowRawSpellDamage: 80,
  rainbowMainAttackDamage: 15, rainbowRawMainAttackDamage: 80,
  rainbowDamage: 15, rainbowRawDamage: 80,
  // Neutral (passthrough)
  nMdPct: 20, nMdRaw: 100, nSdPct: 20, nSdRaw: 100, nDamPct: 20, nDamRaw: 100,
  // Attack speed
  rawAttackSpeed: 1,
  // Defense / health
  healthBonus: 1000, rawHealthRegen: 50, healthRegen: 20,
  earthDefence: 50, thunderDefence: 50, waterDefence: 50, fireDefence: 50, airDefence: 50,
  // Mana
  manaRegen: 15, manaSteal: 10, maxMana: 5,
  // Spell costs
  spellCostPct1: 20, spellCostPct2: 20, spellCostPct3: 20, spellCostPct4: 20,
  spellCostRaw1: 5, spellCostRaw2: 5, spellCostRaw3: 5, spellCostRaw4: 5,
  // Utility
  walkSpeed: 20, poison: 3000, lootBonus: 30, xpBonus: 20, healingBonus: 20, lifeSteal: 100,
  // rDefPct
  rDefPct: 15,
}
const DEFAULT_DELTA_FALLBACK = 10 // fallback for stats not in DEFAULT_DELTAS

/**
 * Compute pool-calibrated perturbation deltas.
 * For each perturbable stat, collects all non-zero max values across pool items
 * and uses the median as the delta. Falls back to per-stat calibrated defaults
 * (from reference solver) if fewer than 3 items have the stat.
 */
function computePoolDeltas(pools: Map<string, Item[]>): Record<string, number> {
  const statValues: Record<string, number[]> = {}
  const spValues: number[][] = [[], [], [], [], []]

  for (const [, pool] of pools) {
    for (const item of pool) {
      // Collect identification values
      for (const id of item.identifications) {
        const absVal = Math.abs(id.max)
        if (absVal > 0) {
          if (!statValues[id.name]) statValues[id.name] = []
          statValues[id.name].push(absVal)
        }
      }
      // Collect base health as healthBonus
      if (item.health && Math.abs(item.health) > 0) {
        if (!statValues['healthBonus']) statValues['healthBonus'] = []
        statValues['healthBonus'].push(Math.abs(item.health))
      }
      // Collect defense values
      for (const elem of ['earth', 'thunder', 'water', 'fire', 'air'] as const) {
        const def = (item as unknown as Record<string, unknown>)[`${elem}Defense`] as number | undefined
        if (def && Math.abs(def) > 0) {
          const key = `${elem}Defence`
          if (!statValues[key]) statValues[key] = []
          statValues[key].push(Math.abs(def))
        }
      }
      // Collect SP provisions
      for (let i = 0; i < 5; i++) {
        const bonus = item.skillBonuses[SKILLS[i]] || 0
        if (bonus > 0) spValues[i].push(bonus)
      }
    }
  }

  const median = (arr: number[]): number => {
    const sorted = [...arr].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
  }

  const deltas: Record<string, number> = {}
  for (const stat of PERTURBABLE_STATS) {
    const values = statValues[stat]
    if (values && values.length >= 3) {
      deltas[stat] = median(values)
    } else {
      deltas[stat] = DEFAULT_DELTAS[stat] ?? DEFAULT_DELTA_FALLBACK
    }
  }

  // SP deltas — use raw median, no floor (reference: item_priority.js line 372)
  for (let i = 0; i < 5; i++) {
    const key = `sp_${SKILLS[i]}`
    deltas[key] = (spValues[i].length >= 3) ? median(spValues[i]) : DEFAULT_DELTA_FALLBACK
  }

  return deltas
}

// Derived stats that can't be directly constrained via item identifications
const INDIRECT_CONSTRAINT_STATS = new Set([
  'ehp', 'ehpNoAgi', 'totalHp', 'ehpr', 'hpr',
])

const CONSTRAINT_WEIGHT_FRACTION = 1.0
const MANA_WEIGHT_FRACTION = 3
// Matching WB Beta constants for sensitivity weights
const _MANA_RATIO_EXPONENT = 0.5
// TODO: Wire into sensitivity weight computation for full parity
export const SP_FEASIBILITY_SCALE = 3
export const INDIRECT_SENS_SCALE = 0.5

export function computeSensitivityWeights(
  config: SolverConfig,
  sets: ItemSet[],
  source: DataSource,
  itemPools?: Map<string, Item[]>,
): Record<string, number> {
  const weaponType = classToWeaponType(config.classType)
  const baseIds: Record<string, number> = {}
  const baseSP = zeroSP()

  const baseScore = computeBaselineScore(config, baseIds, baseSP, weaponType, sets, source)

  // Compute pool-calibrated deltas if pools are available
  const deltas = itemPools ? computePoolDeltas(itemPools) : null

  const weights: Record<string, number> = {}

  for (const stat of PERTURBABLE_STATS) {
    const delta = deltas?.[stat] ?? DEFAULT_DELTAS[stat] ?? DEFAULT_DELTA_FALLBACK
    if (!delta || delta === 0) continue
    const testIds = { ...baseIds, [stat]: delta }
    const perturbedScore = computeBaselineScore(config, testIds, baseSP, weaponType, sets, source)
    if (perturbedScore !== baseScore) {
      weights[stat] = (perturbedScore - baseScore) / delta
    }
  }

  // SP sensitivities (dampened)
  for (const skill of SKILLS) {
    const delta = deltas?.[`sp_${skill}`] ?? DEFAULT_DELTA_FALLBACK
    const testSP = { ...baseSP, [skill]: delta }
    const perturbedScore = computeBaselineScore(config, baseIds, testSP, weaponType, sets, source)
    if (perturbedScore !== baseScore) {
      weights[`sp_${skill}`] = ((perturbedScore - baseScore) / delta) * 0.4
    }
  }

  // ── Constraint weight augmentation ──────────────────────────────────────────
  // Unfulfilled ge constraints on direct item stats get bonus sensitivity weight
  // proportional to the deficit, so the dominance pruning and item scoring
  // prioritize items that help meet the constraint.
  const maxAbs = Math.max(...Object.values(weights).map(Math.abs), 1e-12)

  // Compute reference delta (median of all pool deltas) for normalization
  const allDeltaValues = deltas
    ? Object.values(deltas).filter(d => d > 0).sort((a, b) => a - b)
    : []
  const refDelta = allDeltaValues.length > 0
    ? allDeltaValues[allDeltaValues.length >> 1]
    : DEFAULT_DELTA_FALLBACK

  const allThresholds: StatThreshold[] = [...(config.thresholds || [])]
  if (config.minEHP > 0) allThresholds.push({ stat: 'ehp', op: 'ge', value: config.minEHP })
  if (config.minWalkSpeed > 0) allThresholds.push({ stat: 'walkSpeed', op: 'ge', value: config.minWalkSpeed })

  for (const { stat, op, value } of allThresholds) {
    // Only augment ge constraints on direct item stats
    if (op !== 'ge' || INDIRECT_CONSTRAINT_STATS.has(stat) || value <= 0) continue

    // Current value from weapon + tomes + atree only (no armor)
    const current = baseIds[stat] ?? 0
    const deficit = value - current
    if (deficit > 0) {
      const statDelta = deltas?.[stat] ?? DEFAULT_DELTAS[stat] ?? DEFAULT_DELTA_FALLBACK
      const norm = refDelta / Math.max(statDelta, 1e-6)
      const bonus = maxAbs * CONSTRAINT_WEIGHT_FRACTION * (deficit / value) * norm
      weights[stat] = (weights[stat] ?? 0) + bonus
    }
  }

  // ── Mana weight promotion ──────────────────────────────────────────────────
  // When the combo uses spells with mana costs, promote mana regen/steal stats
  // so the item scoring favors items that help sustain spell casting.
  const comboSpells = config.combo.filter(r => r.spellIndex > 0)
  if (comboSpells.length > 0) {
    let totalManaCost = 0
    for (const row of comboSpells) {
      const spell = config.spells.find(s => s.base_spell === row.spellIndex)
      if (spell) totalManaCost += spell.manaCost
    }

    // Estimate mana sustainability: start with 100, regen based on combo length
    // Base regen: 25 mana per 5 seconds ≈ 5 per second
    // Rough estimate: 1 spell per second for combo length
    const comboTime = comboSpells.length // seconds (rough)
    const startMana = 100
    const baseRegen = 5 * comboTime // base mana regen over combo
    const deficit = totalManaCost - startMana - baseRegen
    const ratio = totalManaCost > 0
      ? Math.min(1, Math.max(0, deficit / totalManaCost))
      : 0

    if (ratio > 0) {
      const manaBonus = maxAbs * MANA_WEIGHT_FRACTION * Math.pow(ratio, _MANA_RATIO_EXPONENT)

      // Mana regen gets full bonus
      weights['manaRegen'] = (weights['manaRegen'] ?? 0) + manaBonus

      // Mana steal gets 50% bonus (only helps if melee hits)
      const hasMelee = config.combo.some(r => r.spellIndex === 0)
      if (hasMelee) {
        weights['manaSteal'] = (weights['manaSteal'] ?? 0) + manaBonus * 0.5
      }

      // Intelligence SP gets 50% bonus (improves all mana)
      weights['sp_intelligence'] = (weights['sp_intelligence'] ?? 0) + manaBonus * 0.5

      // Spell cost reduction stats get bonuses proportional to usage
      // mr_equiv = how much mana one point of mr would give over the combo
      const mrEquiv = Math.max(comboTime / 5, 1)
      for (const row of comboSpells) {
        const spell = config.spells.find(s => s.base_spell === row.spellIndex)
        if (!spell || spell.manaCost <= 0) continue
        const spellIdx = row.spellIndex // 1-4

        // Raw cost reduction: each -1 raw saves 1 mana per cast
        const rawKey = `spellCostRaw${spellIdx}`
        const rawRatio = Math.min(1 / mrEquiv, 3.0)
        // Negative weight because lower spell cost items have negative values
        weights[rawKey] = (weights[rawKey] ?? 0) - manaBonus * rawRatio

        // Pct cost reduction
        const pctKey = `spellCostPct${spellIdx}`
        const pctRatio = Math.min(spell.manaCost / 100 / mrEquiv, 3.0)
        weights[pctKey] = (weights[pctKey] ?? 0) - manaBonus * pctRatio
      }
    }
  }

  return weights
}

export function scoreItem(item: Item, weights: Record<string, number>): number {
  let score = 0

  // Score from identifications
  for (const id of item.identifications) {
    const w = weights[id.name]
    if (w) score += id.max * w
  }

  // Score from skill bonuses (dampened via sp_ weights)
  for (const skill of SKILLS) {
    const bonus = item.skillBonuses[skill]
    if (bonus) {
      const w = weights[`sp_${skill}`]
      if (w) score += bonus * w
    }
  }

  // Score from base health
  if (item.health && weights['healthBonus']) {
    score += item.health * weights['healthBonus']
  }

  // Score from defenses
  const defElements: Element[] = ['earth', 'thunder', 'water', 'fire', 'air']
  for (const elem of defElements) {
    const def = item[`${elem}Defense` as keyof Item] as number | undefined
    if (def && weights[`${elem}Defence`]) {
      score += def * weights[`${elem}Defence`]
    }
  }

  // Penalize high SP requirements — items with heavy reqs consume budget
  // that could go to damage-boosting SP, and make combinations infeasible
  let totalReq = 0
  for (const skill of SKILLS) {
    totalReq += item.skillReqs[skill] || 0
  }
  if (totalReq > 0) {
    // Reward items that give back more bonuses than they cost
    let totalBonus = 0
    for (const skill of SKILLS) {
      totalBonus += item.skillBonuses[skill] || 0
    }
    // Net SP cost: requirements consume budget, bonuses help other items
    const netCost = Math.max(0, totalReq - totalBonus * 0.5)
    // Penalize: each SP of net cost reduces score (scaled to be meaningful)
    const avgWeight = Object.values(weights).reduce((a, b) => a + Math.abs(b), 0) / Math.max(1, Object.keys(weights).length)
    score -= netCost * avgWeight * 0.15
  }

  return score
}

// ─── Dominance Pruning ───────────────────────────────────────────────────────

export interface DominanceContext {
  thresholds?: StatThreshold[]
  combo?: ComboRow[]
  hasMelee?: boolean
}

export function pruneByDominance(items: Item[], weights: Record<string, number>, ctx?: DominanceContext): Item[] {
  if (items.length <= 1) return items

  // Use a significance threshold to avoid noise from near-zero weights
  const maxAbs = Math.max(...Object.values(weights).map(Math.abs), 1e-12)
  const threshold = maxAbs * 0.005

  // Build higher/lower sets from sensitivity weights
  const higher = new Set<string>()
  const lower = new Set<string>()
  for (const [stat, w] of Object.entries(weights)) {
    if (stat.startsWith('sp_')) continue
    if (w > threshold) higher.add(stat)
    else if (w < -threshold) lower.add(stat)
  }

  // Constraint-based classification: ge → higher-is-better, le → lower-is-better
  // Indirect/derived stats (ehp, totalHp, etc.) are excluded — they depend on multiple stats
  const INDIRECT_STATS = new Set([
    'ehp', 'ehpNoAgi', 'totalHp', 'ehpr', 'hpr',
    'strength', 'dexterity', 'intelligence', 'defense', 'agility',
    'str', 'dex', 'int', 'def', 'agi',
    'finalSpellCost1', 'finalSpellCost2', 'finalSpellCost3', 'finalSpellCost4',
  ])
  if (ctx?.thresholds) {
    for (const { stat, op } of ctx.thresholds) {
      if (INDIRECT_STATS.has(stat)) continue
      if (op === 'ge') higher.add(stat)
      else if (op === 'le') lower.add(stat)
    }
  }

  // Spell cost stats: lower is better when combo has spells that cost mana
  if (ctx?.combo) {
    const seenBase = new Set<number>()
    for (const row of ctx.combo) {
      if (row.spellIndex === 0 || seenBase.has(row.spellIndex)) continue
      seenBase.add(row.spellIndex)
      lower.add(`spellCostRaw${row.spellIndex}`)
      lower.add(`spellCostPct${row.spellIndex}`)
    }
  }

  // Mana regen: higher is better when combo has spells
  const hasSpells = ctx?.combo?.some(r => r.spellIndex > 0) ?? false
  if (hasSpells) {
    higher.add('manaRegen')
    if (ctx?.hasMelee) higher.add('manaSteal')
  }

  // atkTier special case: when melee + (mana-tight or ls constraint), exclude from dominance
  const lsConstraint = ctx?.thresholds?.some(t => t.stat === 'lifeSteal' && t.op === 'ge') ?? false
  if (ctx?.hasMelee && (hasSpells || lsConstraint)) {
    higher.delete('rawAttackSpeed')
    lower.delete('rawAttackSpeed')
  }

  // Conflict resolution: stat in both sets → remove from both (non-monotonic)
  for (const stat of higher) {
    if (lower.has(stat)) { higher.delete(stat); lower.delete(stat) }
  }

  const higherArr = Array.from(higher)
  const lowerArr = Array.from(lower)

  function getStatValue(item: Item, stat: string): number {
    // Check identifications
    for (const id of item.identifications) {
      if (id.name === stat) return id.max
    }
    // Check base defense/health
    if (stat === 'healthBonus' && item.health) return item.health
    const defMatch = stat.match(/^(\w+)Defence$/)
    if (defMatch) {
      const elem = defMatch[1]
      return (item[`${elem}Defense` as keyof Item] as number) || 0
    }
    return 0
  }

  const dominated = new Array(items.length).fill(false)

  for (let a = 0; a < items.length; a++) {
    if (dominated[a]) continue
    for (let b = 0; b < items.length; b++) {
      if (a === b || dominated[b]) continue

      // Illegal/exclusive set guard: items from exclusive groups (e.g. Qira Hive)
      // can't dominate non-group items, because the dominator might not be available
      // (only one item from the exclusive group can be equipped)
      const aIllegal = (items[a] as any)._illegalSet ?? items[a].quest ?? null
      const bIllegal = (items[b] as any)._illegalSet ?? items[b].quest ?? null
      if (aIllegal && aIllegal !== bIllegal) continue

      // Check if a dominates b
      let dominates = true

      // Higher is better: a >= b
      for (const stat of higherArr) {
        if (getStatValue(items[a], stat) < getStatValue(items[b], stat)) {
          dominates = false
          break
        }
      }
      if (!dominates) continue

      // Lower is better: a <= b
      for (const stat of lowerArr) {
        if (getStatValue(items[a], stat) > getStatValue(items[b], stat)) {
          dominates = false
          break
        }
      }
      if (!dominates) continue

      // SP requirements: a <= b (cheaper to equip)
      for (const skill of SKILLS) {
        if ((items[a].skillReqs[skill] || 0) > (items[b].skillReqs[skill] || 0)) {
          dominates = false
          break
        }
      }
      if (!dominates) continue

      // SP provisions: a >= b
      for (const skill of SKILLS) {
        if ((items[a].skillBonuses[skill] || 0) < (items[b].skillBonuses[skill] || 0)) {
          dominates = false
          break
        }
      }

      if (dominates) {
        dominated[b] = true
      }
    }
  }

  return items.filter((_, i) => !dominated[i])
}

// ─── Combo Score Computation ─────────────────────────────────────────────────

export function computeComboScore(
  config: SolverConfig,
  identifications: Record<string, number>,
  skillPoints: SkillPoints,
  weaponPowders: PowderAssignment[],
  damMult: Record<string, number>,
  totalHP: number,
  healMult: Record<string, number>,
  source: DataSource,
): number {
  let totalDamage = 0

  for (const row of config.combo) {
    const qty = row.qty ?? 1
    if (row.dmgExcl) continue

    if (row.spellIndex === 0) {
      // Melee
      const result = calculateMeleeDamage(
        config.weapon, skillPoints, identifications,
        weaponPowders, damMult, undefined, config.meleeSpell ?? undefined, source,
      )
      if (result) totalDamage += result.averageDamage * qty
    } else {
      // Find spell by base_spell index
      const spell = config.spells.find(s => s.base_spell === row.spellIndex)
      if (spell) {
        const result = calculateSpellDamage(
          spell, config.weapon, skillPoints, identifications,
          weaponPowders, damMult, totalHP, healMult, undefined, source,
        )
        if (result) totalDamage += result.averageDamage * qty
      }
    }
  }

  return totalDamage
}

// ─── SP Feasibility Check ───────────────────────────────────────────────────

/**
 * Guild tome SP handling:
 * - Standard: +4 freely distributable SP (budget increases 200→204, no fixed per-skill bonus)
 * - Rainbow: fixed +[1,1,1,1,1] per skill (not freely distributable)
 */
function getGuildTomeSP(mode: GuildTomeMode): SkillPoints {
  if (mode === 'rainbow') return { strength: 1, dexterity: 1, intelligence: 1, defense: 1, agility: 1 }
  return zeroSP()
}

function getSPBudget(level: number, guildTomeMode: GuildTomeMode): number {
  if (level < 1) return 0
  const base = level >= 101 ? 200 : (level - 1) * 2
  // Standard guild tome: +4 freely distributable SP
  if (guildTomeMode === 'standard') return base + 4
  return base
}

/**
 * SP lower-bound check — fast necessary condition.
 * Returns false if the items definitely cannot be equipped within budget.
 * For each skill, minimum manual SP = max(0, max_req - total_bonuses - guild).
 * If sum exceeds budget, impossible.
 */
function spLowerBound(
  reqs: number[][],
  bonuses: number[][],
  guild: number[],
  spBudget: number,
): boolean {
  const n = reqs.length
  let totalMinSP = 0
  for (let s = 0; s < 5; s++) {
    let maxReq = 0
    let totalBonus = guild[s]
    for (let i = 0; i < n; i++) {
      if (reqs[i][s] > maxReq) maxReq = reqs[i][s]
      totalBonus += bonuses[i][s]
    }
    if (maxReq <= 0) continue
    const minManual = maxReq - totalBonus
    if (minManual > 100) return false // Can't assign >100 to one skill
    if (minManual > 0) totalMinSP += minManual
  }
  return totalMinSP <= spBudget
}

/**
 * Simulate equipping items in a given order. Returns assigned SP or null.
 */
function tryEquipOrder(
  order: number[],
  reqs: number[][],
  bonuses: number[][],
  guild: number[],
  spBudget: number,
): number[] | null {
  const assigned = [0, 0, 0, 0, 0]
  const accumulated = [0, 0, 0, 0, 0]

  for (const idx of order) {
    for (let s = 0; s < 5; s++) {
      if (reqs[idx][s] <= 0) continue
      const have = assigned[s] + accumulated[s] + guild[s]
      if (have < reqs[idx][s]) {
        const diff = reqs[idx][s] - have
        if (assigned[s] + diff > 100) return null
        assigned[s] += diff
      }
    }
    for (let s = 0; s < 5; s++) {
      accumulated[s] += bonuses[idx][s]
    }
  }

  const total = assigned[0] + assigned[1] + assigned[2] + assigned[3] + assigned[4]
  if (total > spBudget) return null
  return assigned
}

/**
 * SP feasibility check — tries multiple equip orderings, falls back to backtracking.
 * Returns minimum SP assignment or null if infeasible.
 */
function spCheck(
  items: (Item | null)[],
  spBudget: number,
  guildTomeSP: SkillPoints,
): SkillPoints | null {
  const nonNull = items.filter(Boolean) as Item[]
  if (nonNull.length === 0) return zeroSP()

  const n = nonNull.length
  const guild = SKILLS.map(s => guildTomeSP[s])
  const reqs: number[][] = nonNull.map(item => SKILLS.map(s => item.skillReqs[s] || 0))
  const bonuses: number[][] = nonNull.map(item =>
    item.isCrafted ? [0, 0, 0, 0, 0] : SKILLS.map(s => item.skillBonuses[s] || 0),
  )

  // Phase 0: Quick lower bound check
  if (!spLowerBound(reqs, bonuses, guild, spBudget)) return null

  // Phase 1: Try greedy orderings (O(n log n) each)
  const indices = Array.from({ length: n }, (_, i) => i)

  // Strategy A: Highest bonuses first (front-load bonuses to help later items)
  const orderA = [...indices].sort((a, b) => {
    const sumA = bonuses[a][0] + bonuses[a][1] + bonuses[a][2] + bonuses[a][3] + bonuses[a][4]
    const sumB = bonuses[b][0] + bonuses[b][1] + bonuses[b][2] + bonuses[b][3] + bonuses[b][4]
    return sumB - sumA
  })

  // Strategy B: Lowest requirements first (easy items first)
  const orderB = [...indices].sort((a, b) => {
    const sumA = reqs[a][0] + reqs[a][1] + reqs[a][2] + reqs[a][3] + reqs[a][4]
    const sumB = reqs[b][0] + reqs[b][1] + reqs[b][2] + reqs[b][3] + reqs[b][4]
    return sumA - sumB
  })

  // Strategy C: Items with no requirements first, then highest bonuses
  const orderC = [...indices].sort((a, b) => {
    const reqA = reqs[a][0] + reqs[a][1] + reqs[a][2] + reqs[a][3] + reqs[a][4]
    const reqB = reqs[b][0] + reqs[b][1] + reqs[b][2] + reqs[b][3] + reqs[b][4]
    if (reqA === 0 && reqB > 0) return -1
    if (reqB === 0 && reqA > 0) return 1
    const bonA = bonuses[a][0] + bonuses[a][1] + bonuses[a][2] + bonuses[a][3] + bonuses[a][4]
    const bonB = bonuses[b][0] + bonuses[b][1] + bonuses[b][2] + bonuses[b][3] + bonuses[b][4]
    return bonB - bonA
  })

  let bestResult: number[] | null = null
  let bestTotal = spBudget + 1

  for (const order of [orderA, orderB, orderC]) {
    const result = tryEquipOrder(order, reqs, bonuses, guild, spBudget)
    if (result) {
      const total = result[0] + result[1] + result[2] + result[3] + result[4]
      if (total < bestTotal) {
        bestResult = result
        bestTotal = total
      }
    }
  }

  if (!bestResult) return null

  const sp = zeroSP()
  SKILLS.forEach((s, i) => { sp[s] = bestResult![i] })
  return sp
}

/**
 * Greedy SP optimizer — allocates remaining SP budget to maximize damage.
 * Uses step-down approach: try large increments first, then fine-tune.
 */
function greedyOptimizeSP(
  config: SolverConfig,
  baseSP: SkillPoints,
  spBudget: number,
  identifications: Record<string, number>,
  weaponPowders: PowderAssignment[],
  totalHP: number,
  _sets: ItemSet[],
  source: DataSource,
  equipSkillBonuses?: SkillPoints,
  spFloors?: number[] | null,
  spCaps?: number[] | null,
  externalScoreFn?: ((sp: SkillPoints) => number) | null,
): SkillPoints {
  const sp = { ...baseSP }
  let remaining = spBudget - Object.values(sp).reduce((a, b) => a + b, 0)

  // Apply SP floors first: ensure minimum allocation per attribute
  if (spFloors) {
    for (let i = 0; i < 5; i++) {
      const skill = SKILLS[i]
      const effectiveVal = sp[skill] + (equipSkillBonuses?.[skill] || 0) + (config.tomeSkillBonuses?.[skill] || 0)
      if (spFloors[i] > 0 && effectiveVal < spFloors[i]) {
        const need = Math.min(spFloors[i] - effectiveVal, 100 - sp[skill], remaining)
        if (need > 0) {
          sp[skill] += need
          remaining -= need
        }
      }
    }
  }

  if (remaining <= 0) return sp

  // Compute effective SP = assigned + equipment bonuses + tome bonuses
  // The damage calc expects total effective SP, not just assigned
  const getEffectiveSP = (testSP: SkillPoints): SkillPoints => {
    const eff = { ...testSP }
    if (equipSkillBonuses) {
      for (const skill of SKILLS) eff[skill] += equipSkillBonuses[skill] || 0
    }
    if (config.tomeSkillBonuses) {
      for (const skill of SKILLS) eff[skill] += config.tomeSkillBonuses[skill] || 0
    }
    return eff
  }

  const evalScore = (testSP: SkillPoints) => {
    if (externalScoreFn) {
      return externalScoreFn(testSP)
    }
    const effSP = getEffectiveSP(testSP)
    switch (config.target) {
      case 'ehp':
      case 'ehp_no_agi': {
        const defPct = skillPointsToPercentage(effSP.defense) * 0.867
        const agiPct = skillPointsToPercentage(effSP.agility) * 0.951
        const agiDef = 90
        const agiReduction = (100 - agiDef) / 100
        if (config.target === 'ehp_no_agi') {
          const div = (1 - defPct)
          return div > 0 ? totalHP / div : totalHP
        }
        const ehpDiv = (agiReduction * agiPct + (1 - agiPct) * (1 - defPct))
        return ehpDiv > 0 ? totalHP / ehpDiv : totalHP
      }
      case 'total_hp':
        return totalHP
      case 'total_healing':
      case 'hpr':
      case 'ehpr':
      case 'spd':
      case 'poison':
      case 'lb':
      case 'xpb':
        return 0
      case 'combo_damage':
      default:
        return computeComboScore(config, identifications, effSP, weaponPowders, config.damMult, totalHP, config.healMult, source)
    }
  }

  let currentScore = evalScore(sp)

  for (const step of [20, 4, 1]) {
    let improved = true
    while (improved && remaining > 0) {
      improved = false
      let bestSkill: keyof SkillPoints | null = null
      let bestScore = currentScore

      for (let si = 0; si < 5; si++) {
        const skill = SKILLS[si]
        // Cap: assigned SP can't exceed 100, and effective SP (assigned + equip + tome) can't exceed spCaps
        let maxAssign = 100 - sp[skill]
        if (spCaps) {
          const effective = sp[skill] + (equipSkillBonuses?.[skill] || 0) + (config.tomeSkillBonuses?.[skill] || 0)
          maxAssign = Math.min(maxAssign, spCaps[si] - effective)
        }
        const canAdd = Math.min(step, remaining, maxAssign)
        if (canAdd <= 0) continue
        sp[skill] += canAdd
        const score = evalScore(sp)
        sp[skill] -= canAdd
        if (score > bestScore) {
          bestScore = score
          bestSkill = skill
        }
      }

      if (bestSkill) {
        const si = SKILLS.indexOf(bestSkill)
        let maxAssign = 100 - sp[bestSkill]
        if (spCaps) {
          const effective = sp[bestSkill] + (equipSkillBonuses?.[bestSkill] || 0) + (config.tomeSkillBonuses?.[bestSkill] || 0)
          maxAssign = Math.min(maxAssign, spCaps[si] - effective)
        }
        const add = Math.min(step, remaining, maxAssign)
        sp[bestSkill] += add
        remaining -= add
        currentScore = bestScore
        improved = true
      }
    }
  }

  return sp
}

// ─── Combo Engine Bridge ─────────────────────────────────────────────────────
// Converts our Record-based accumulated stats to WB-compatible SolverStatMap.

/**
 * Build a SolverStatMap (WB-compatible Map) from solver accumulated stats.
 * Maps human-readable ID names to WB raw names for the combo engine.
 */
function buildComboStatMap(
  identifications: Record<string, number>,
  health: number,
  defenses: number[],
  sp: SkillPoints,
  skillBonuses: SkillPoints,
  config: SolverConfig,
): SolverStatMap {
  const sm: SolverStatMap = new Map()

  // Base health
  sm.set('hp', health)

  // Skill points (total = assigned + equipment bonuses + tome bonuses)
  const spNames = ['str', 'dex', 'int', 'def', 'agi'] as const
  const spHuman = ['strength', 'dexterity', 'intelligence', 'defense', 'agility'] as const
  for (let i = 0; i < 5; i++) {
    const total = sp[spHuman[i]] + (skillBonuses[spHuman[i]] || 0) + (config.tomeSkillBonuses?.[spHuman[i]] || 0)
    sm.set(spNames[i], total)
  }

  // Class defense and agility defense angle
  const weaponType = classToWeaponType(config.classType)
  sm.set('classDef', CLASS_DEFENSE_VALUES[weaponType] ?? 1)
  sm.set('agiDef', 90)

  // Weapon attack speed
  if (config.weapon) {
    sm.set('atkSpd', (config.weapon.attackSpeed || 'normal').toUpperCase())
  }

  // Identifications — convert human-readable names to raw WB names
  for (const [name, value] of Object.entries(identifications)) {
    const rawName = NAME_TO_RAW_ID[name] || name
    sm.set(rawName, (sm.get(rawName) ?? 0) + value)
  }

  // Element defenses (raw values, in WB format: eDef, tDef, etc.)
  const elemPrefixes = ['e', 't', 'w', 'f', 'a']
  for (let i = 0; i < 5; i++) {
    sm.set(elemPrefixes[i] + 'Def', defenses[i])
  }

  // damMult, defMult, healMult as nested Maps
  const damMultMap = new Map<string, number>()
  if (config.damMult) {
    for (const [k, v] of Object.entries(config.damMult)) damMultMap.set(k, v)
  }
  sm.set('damMult', damMultMap)

  const defMultMap = new Map<string, number>()
  if (config.defMult) {
    for (const [k, v] of Object.entries(config.defMult)) defMultMap.set(k, v)
  }
  sm.set('defMult', defMultMap)

  const healMultMap = new Map<string, number>()
  if (config.healMult) {
    for (const [k, v] of Object.entries(config.healMult)) healMultMap.set(k, v)
  }
  sm.set('healMult', healMultMap)

  // Active major IDs
  sm.set('activeMajorIDs', config.activeMajorIDs ?? new Set())

  return sm
}

/**
 * Build a weapon SolverStatMap from an Item for the combo engine.
 * Contains weapon damage values and attack speed.
 */
function buildWeaponStatMap(weapon: Item, weaponPowders: PowderAssignment[], source: DataSource): SolverStatMap {
  const sm: SolverStatMap = new Map()
  // WB uses UPPERCASE attack speed names (SUPER_FAST), our Items use lowercase (super_fast)
  sm.set('atkSpd', (weapon.attackSpeed || 'normal').toUpperCase())

  // Base weapon damages: [neutral, earth, thunder, water, fire, air]
  const elements = ['neutral', 'earth', 'thunder', 'water', 'fire', 'air'] as const
  const baseDamages: [number, number][] = elements.map(elem => {
    const dmg = weapon.damage?.[elem]
    return dmg ? [dmg.min, dmg.max] : [0, 0]
  })

  // Apply weapon powders (neutral conversion + element damage addition)
  const powderResult = applyWeaponPowders(baseDamages, weaponPowders, undefined, source)
  const damages = powderResult.damages
  const present = powderResult.present

  // Write to WB stat map format: nDam_ = [min, max], eDam_ = [min, max], etc.
  const damKeys = ['nDam_', 'eDam_', 'tDam_', 'wDam_', 'fDam_', 'aDam_']
  for (let i = 0; i < 6; i++) {
    sm.set(damKeys[i], [damages[i][0], damages[i][1]])
  }

  sm.set('damPresent', present)
  sm.set('type', classToWeaponType(weapon.classReq as ClassType || 'warrior'))

  return sm
}

// ─── Main Search Loop ────────────────────────────────────────────────────────

/** Number of top results to keep (matches WB Beta: 15) */
const TOP_N = 15

export interface SearchProgress {
  checked: number
  feasible: number
  top5: SolverResult[] // name kept for backward compat, actually TOP_N results
}

/**
 * Core solver search loop. Called by each worker with its partition.
 * Uses nested loops with pruning for branch-and-bound search.
 */
export function solverSearchLoop(
  config: SolverConfig,
  itemPools: Map<string, Item[]>,
  sets: ItemSet[],
  source: DataSource,
  partitionStart: number,
  partitionEnd: number,
  partitionSlot: string,
  onProgress: (progress: SearchProgress) => void,
): SolverResult[] {
  const guildSP = getGuildTomeSP(config.guildTomeMode)
  const spBudget = getSPBudget(config.level, config.guildTomeMode)
  const weaponType = classToWeaponType(config.classType)

  // Get pools for each slot (locked slots become single-item arrays)
  const locked = config.lockedSlots || {}
  const helmets = locked.helmet ? [locked.helmet] : (itemPools.get('helmet') || [])
  const chestplates = locked.chestplate ? [locked.chestplate] : (itemPools.get('chestplate') || [])
  const leggingsList = locked.leggings ? [locked.leggings] : (itemPools.get('leggings') || [])
  const bootsList = locked.boots ? [locked.boots] : (itemPools.get('boots') || [])
  const rings = (locked.ring1 || locked.ring2)
    ? [...(locked.ring1 ? [locked.ring1] : []), ...(locked.ring2 ? [locked.ring2] : []), ...(itemPools.get('ring1') || [])]
    : (itemPools.get('ring1') || [])
  const bracelets = locked.bracelet ? [locked.bracelet] : (itemPools.get('bracelet') || [])
  const necklaces = locked.necklace ? [locked.necklace] : (itemPools.get('necklace') || [])

  const top5: SolverResult[] = []
  let checked = 0
  let feasible = 0
  let lastProgressTime = Date.now()

  function insertResult(result: SolverResult) {
    // Insert in sorted order (highest score first)
    const idx = top5.findIndex(r => result.score > r.score)
    if (idx === -1) {
      if (top5.length < TOP_N) top5.push(result)
    } else {
      top5.splice(idx, 0, result)
      if (top5.length > TOP_N) top5.pop()
    }
  }

  function maybePostProgress() {
    const now = Date.now()
    if (now - lastProgressTime > 100) { // Post every 100ms
      onProgress({ checked, feasible, top5: [...top5] })
      lastProgressTime = now
    }
  }

  // Build extra IDs (tomes + atree raw stat bonuses + boosts)
  const baseExtraIds: Record<string, number> = {
    ...config.tomeIdentifications,
    ...config.atreeRawStatIds,
  }

  // Apply buff boosts as damMult
  const damMult = { ...config.damMult }
  if (config.shineEnabled) damMult['Shine'] = (damMult['Shine'] || 0) + 5
  if (config.emboldCryEnabled) damMult['Emboldening Cry'] = (damMult['Emboldening Cry'] || 0) + 8
  if (config.vengefulSpiritEnabled) damMult['Vengeful Spirit'] = (damMult['Vengeful Spirit'] || 0) + 20
  if (config.fortitudeEnabled) damMult['Fortitude'] = (damMult['Fortitude'] || 0) + 40
  if (config.eldritchCallEnabled) damMult['Eldritch Call'] = (damMult['Eldritch Call'] || 0) + 15

  // Build the full config with adjusted damMult
  const evalConfig = { ...config, damMult }

  // Build combined thresholds from legacy fields + new threshold array
  const allThresholds: StatThreshold[] = [...(config.thresholds || [])]
  if (config.minEHP > 0 && !allThresholds.some(t => t.stat === 'ehp')) {
    allThresholds.push({ stat: 'ehp', op: 'ge', value: config.minEHP })
  }
  if (config.minWalkSpeed > 0 && !allThresholds.some(t => t.stat === 'walkSpeed')) {
    allThresholds.push({ stat: 'walkSpeed', op: 'ge', value: config.minWalkSpeed })
  }

  // Constraint prechecks disabled for now: runIds includes extras (tomes/atree),
  // but final values can be higher due to radiance scaling, set bonuses, and
  // atree scaling. The full threshold check after stat finalization is correct.
  // TODO: Re-enable with proper radiance/set bonus accounting.
  const constraintPrechecks: { stat: string; threshold: number }[] = []

  // ── SP floor/cap constraints (reference: worker.js lines 158-177) ──
  // Floors: minimum total_sp per attribute (from ge thresholds on SP stats)
  // Caps: maximum total_sp per attribute (from le thresholds on SP stats)
  const SP_STAT_TO_IDX: Record<string, number> = {
    strength: 0, dexterity: 1, intelligence: 2, defense: 3, agility: 4,
    str: 0, dex: 1, int: 2, def: 3, agi: 4,
  }
  let spFloors: number[] | null = null
  let spCaps: number[] | null = null

  for (const { stat, op, value } of allThresholds) {
    const idx = SP_STAT_TO_IDX[stat]
    if (idx === undefined) continue
    if (op === 'ge') {
      if (!spFloors) spFloors = [0, 0, 0, 0, 0]
      spFloors[idx] = Math.max(spFloors[idx], value)
    } else if (op === 'le') {
      if (!spCaps) spCaps = [150, 150, 150, 150, 150]
      spCaps[idx] = Math.min(spCaps[idx], value)
    }
  }

  const noPowders: PowderAssignment[] = []
  const wpnPowders = config.weaponPowders

  // ─── Incremental stat accumulator ─────────────────────────────────────────
  // Instead of calling mergeEquipmentStats from scratch at every leaf,
  // maintain running sums that get updated as items are placed/removed.

  // Running sums (initialized with weapon + extra IDs)
  let runHealth = getBaseHealth(config.level, getGameConstants(source).maxLevel)
  const runDefenses = [0, 0, 0, 0, 0] // earth, thunder, water, fire, air
  const runSkillBons = [0, 0, 0, 0, 0] // str, dex, int, def, agi
  const runIds: Record<string, number> = {}

  // Initialize with weapon stats
  if (config.weapon) {
    const w = config.weapon
    if (w.health) runHealth += w.health
    if (w.healthBonus) runHealth += w.healthBonus
    const defKeys = ['earthDefense', 'thunderDefense', 'waterDefense', 'fireDefense', 'airDefense'] as const
    for (let i = 0; i < 5; i++) {
      const d = (w as unknown as Record<string, unknown>)[defKeys[i]] as number | undefined
      if (d) runDefenses[i] += d
    }
    for (let i = 0; i < 5; i++) {
      runSkillBons[i] += w.skillBonuses[SKILLS[i]] || 0
    }
    for (const id of w.identifications) {
      runIds[id.name] = (runIds[id.name] || 0) + id.max
    }
    // Weapon powders (armor powders don't exist for search slots since we don't assign armor powders)
    // Weapon powder effects on defense are handled by getPowderDataForSource
  }

  // Add extra IDs to running sums
  const extraIds = { ...baseExtraIds, ...config.extraIdentifications }
  for (const [key, val] of Object.entries(extraIds)) {
    runIds[key] = (runIds[key] || 0) + val
  }

  // Save weapon-only baseline for restoration at top of search
  const baseHealth = runHealth
  const baseDefenses = [...runDefenses]
  const baseSkillBons = [...runSkillBons]
  const baseIds = { ...runIds }

  function incrAddItem(item: Item | null) {
    if (!item) return
    if (item.health) runHealth += item.health
    if (item.healthBonus) runHealth += item.healthBonus
    const defKeys = ['earthDefense', 'thunderDefense', 'waterDefense', 'fireDefense', 'airDefense'] as const
    for (let i = 0; i < 5; i++) {
      const d = (item as unknown as Record<string, unknown>)[defKeys[i]] as number | undefined
      if (d) runDefenses[i] += d
    }
    for (let i = 0; i < 5; i++) {
      runSkillBons[i] += item.skillBonuses[SKILLS[i]] || 0
    }
    for (const id of item.identifications) {
      runIds[id.name] = (runIds[id.name] || 0) + id.max
    }
  }

  function incrRemoveItem(item: Item | null) {
    if (!item) return
    if (item.health) runHealth -= item.health
    if (item.healthBonus) runHealth -= item.healthBonus
    const defKeys = ['earthDefense', 'thunderDefense', 'waterDefense', 'fireDefense', 'airDefense'] as const
    for (let i = 0; i < 5; i++) {
      const d = (item as unknown as Record<string, unknown>)[defKeys[i]] as number | undefined
      if (d) runDefenses[i] -= d
    }
    for (let i = 0; i < 5; i++) {
      runSkillBons[i] -= item.skillBonuses[SKILLS[i]] || 0
    }
    for (const id of item.identifications) {
      runIds[id.name] = (runIds[id.name] || 0) - id.max
    }
  }

  /**
   * Finalize stats from running accumulators + set bonuses + radiance.
   * Much cheaper than full mergeEquipmentStats since most sums are pre-accumulated.
   */
  function finalizeLeafStats(
    equipment: Record<EquipmentSlot, Item | null>,
    sp: SkillPoints,
  ): MergedStats {
    // Start with running accumulated values
    const ids = { ...runIds }
    let health = runHealth
    const defRaw = [...runDefenses]
    const skillBons: SkillPoints = {
      strength: runSkillBons[0], dexterity: runSkillBons[1],
      intelligence: runSkillBons[2], defense: runSkillBons[3], agility: runSkillBons[4],
    }

    // Apply set bonuses
    if (sets.length > 0) {
      const setCounts = new Map<string, number>()
      for (const item of Object.values(equipment)) {
        if (item?.set) setCounts.set(item.set, (setCounts.get(item.set) || 0) + 1)
      }
      for (const [setName, count] of setCounts) {
        const setData = sets.find(s => s.name === setName)
        if (!setData) continue
        const bonuses = getActiveSetBonuses(setData, count)
        const SKILL_KEYS = new Set(['strength', 'dexterity', 'intelligence', 'defense', 'agility'])
        for (const [rawStat, value] of Object.entries(bonuses)) {
          const stat = RAW_ID_TO_NAME[rawStat] ?? rawStat
          if (SKILL_KEYS.has(stat)) {
            skillBons[stat as keyof SkillPoints] += value
          } else {
            ids[stat] = (ids[stat] || 0) + value
          }
        }
      }
    }

    // Apply radiance/divine honor/shine boosts
    if (config.radianceEnabled || config.divineHonorEnabled || config.shineEnabled) {
      applyRadianceBoost(ids, config.radianceEnabled, config.divineHonorEnabled, config.shineEnabled)
      let boost = 1
      if (config.radianceEnabled) boost += 0.15
      if (config.divineHonorEnabled) boost += 0.05
      if (config.shineEnabled) boost += 0.05
      for (let i = 0; i < 5; i++) {
        if (defRaw[i] > 0) defRaw[i] = Math.floor(defRaw[i] * boost)
      }
    }

    // Health bonus from IDs
    const healthBonusFlat = ids['healthBonus'] || 0
    if (healthBonusFlat !== 0) health += healthBonusFlat

    // EHP computation
    const def_pct = skillPointsToPercentage(sp.defense) * 0.867
    const agi_pct = skillPointsToPercentage(sp.agility) * 0.951
    const classDef = CLASS_DEFENSE_VALUES[weaponType] ?? 1
    let defMltVal = 2 - classDef
    if (config.defMult) {
      for (const v of Object.values(config.defMult)) {
        defMltVal *= (1 - v / 100)
      }
    }
    const agiDef = 90
    const agi_reduction = (100 - agiDef) / 100
    const ehpDivisor = (agi_reduction * agi_pct + (1 - agi_pct) * (1 - def_pct)) * defMltVal
    const totalHp = Math.max(5, health)
    const ehp = ehpDivisor > 0 ? Math.round(totalHp / ehpDivisor) : totalHp
    const ehpNoAgiDivisor = (1 - def_pct) * defMltVal
    const ehpNoAgi = ehpNoAgiDivisor > 0 ? Math.round(totalHp / ehpNoAgiDivisor) : totalHp

    // HPR
    const hprRaw = ids['rawHealthRegen'] || 0
    const hprPct = ids['healthRegen'] || 0
    const totalHpr = hprRaw < 0 ? Math.min(0, hprRaw - (hprRaw * hprPct / 100)) :
                     hprRaw > 0 ? hprRaw + (hprRaw * hprPct / 100) : 0
    const hpr = Math.round(totalHpr)
    const ehpr = ehpDivisor > 0 ? Math.round(totalHpr / ehpDivisor) : Math.round(totalHpr)

    // Final elemental defenses
    const rDefPct = ids['rDefPct'] || 0
    const elemNames = ['earth', 'thunder', 'water', 'fire', 'air'] as const
    const finalDefs = [0, 0, 0, 0, 0]
    for (let i = 0; i < 5; i++) {
      const elemDefPct = ids[`${elemNames[i]}Defence`] || 0
      const raw = defRaw[i]
      const pct = (elemDefPct + rDefPct) / 100
      const fd = raw < 0 ? raw - (raw * pct) : raw > 0 ? raw + (raw * pct) : 0
      finalDefs[i] = Math.round(fd)
    }

    return {
      health: totalHp,
      healthBonus: healthBonusFlat,
      earthDefense: defRaw[0], thunderDefense: defRaw[1], waterDefense: defRaw[2],
      fireDefense: defRaw[3], airDefense: defRaw[4],
      earthDefenseFinal: finalDefs[0], thunderDefenseFinal: finalDefs[1],
      waterDefenseFinal: finalDefs[2], fireDefenseFinal: finalDefs[3], airDefenseFinal: finalDefs[4],
      ehp, ehpNoAgi,
      defPercent: def_pct * 100, agiPercent: agi_pct * 100,
      hpr, ehpr,
      skillBonuses: skillBons,
      identifications: ids,
      setBonuses: {},
    }
  }

  // Main nested search. The outermost loop is the partitioned slot.
  // The key optimization is pruning at each level.

  // ─── Gate 1: Fast EHP upper-bound (precomputed constants) ────────────────
  // Assumes max def/agi SP (100 each) for an optimistic EHP upper bound.
  // If even the best-case EHP can't meet the threshold, reject early.
  const classDef_g1 = CLASS_DEFENSE_VALUES[weaponType] ?? 1
  let defMult_g1 = 2 - classDef_g1
  if (config.defMult) {
    for (const v of Object.values(config.defMult)) {
      defMult_g1 *= (1 - v / 100)
    }
  }
  const maxDefPct = skillPointsToPercentage(100) * 0.867
  const maxAgiPct = skillPointsToPercentage(100) * 0.951
  const agiReduction_g1 = (100 - 90) / 100
  const bestCaseEhpDivisor = (agiReduction_g1 * maxAgiPct + (1 - maxAgiPct) * (1 - maxDefPct)) * defMult_g1

  // Pre-compute EHP ge threshold (avoid re-computing inside hot loop)
  let ehpGEThreshold = config.minEHP
  for (const t of allThresholds) {
    if (t.stat === 'ehp' && t.op === 'ge' && t.value > ehpGEThreshold) {
      ehpGEThreshold = t.value
    }
  }

  // ─── Combo engine setup (when parsedCombo is provided) ──────────────────
  const useComboEngine = !!(config.parsedCombo && config.parsedCombo.length > 0)
  const parsedCombo = config.parsedCombo ?? []
  const comboRegistry = config.boostRegistry ?? []
  const healthConfig = config.healthConfig ?? DEFAULT_HEALTH_CONFIG
  const atreeMerged = config.atreeMerged ?? null
  const hpCasting = healthConfig.hpCasting
  const comboTime = config.comboTime ?? 0
  const allowDowntime = config.allowDowntime ?? false

  // Pre-compute recast penalties on the parsed combo
  if (useComboEngine) {
    computeRecastPenalties(parsedCombo)
  }

  // Build weapon stat map once
  const weaponSm = useComboEngine && config.weapon
    ? (config.weaponStatMap ?? buildWeaponStatMap(config.weapon, config.weaponPowders, source))
    : null

  // BP config for combo engine
  const bpConfig: BpConfig | null = useComboEngine ? {
    hpCasting,
    healthConfig,
    boostRegistry: comboRegistry,
    atreeMerged,
  } : null

  const evaluateLeaf = (
    helmet: Item | null,
    chestplate: Item | null,
    leggings: Item | null,
    boots: Item | null,
    ring1: Item | null,
    ring2: Item | null,
    bracelet: Item | null,
    necklace: Item | null,
  ) => {
    checked++

    // ── Gate 0: Fast constraint precheck using pre-computed adjusted thresholds ──
    // Uses running IDs vs adjusted threshold (threshold - fixed_contributions).
    // This is a conservative lower bound (ignores radiance/atree scaling/set bonuses).
    for (let pc = 0; pc < constraintPrechecks.length; pc++) {
      const { stat, threshold } = constraintPrechecks[pc]
      if ((runIds[stat] || 0) < threshold) return
    }
    // NOTE: le precheck removed — runIds includes constant extras (tomes/atree) that inflate
    // values, and there's no safe way to precheck le constraints without full stat assembly.
    // le constraints are checked at the full threshold check after stat finalization.

    // ── Gate 1: Fast EHP upper-bound check ──
    // Use running health + max possible SP for an optimistic EHP estimate
    if (ehpGEThreshold > 0) {
      const hp = Math.max(5, runHealth + (runIds['healthBonus'] || 0))
      const bestEHP = bestCaseEhpDivisor > 0 ? hp / bestCaseEhpDivisor : hp
      if (bestEHP < ehpGEThreshold) return
    }

    const equipment: Record<EquipmentSlot, Item | null> = {
      helmet, chestplate, leggings, boots,
      weapon: config.weapon,
      ring1, ring2, bracelet, necklace,
    }

    // ── Gate 2: SP feasibility ──
    const allItems = [helmet, chestplate, leggings, boots, config.weapon, ring1, ring2, bracelet, necklace]
    const sp = spCheck(allItems, spBudget, guildSP)
    if (!sp) return

    feasible++

    // ── Step 1: Initial stat assembly (for greedy SP scoring) ──
    const merged = finalizeLeafStats(equipment, sp)

    // ── Step 2: Greedy SP optimization ──
    // Must happen BEFORE threshold check — thresholds should be checked against final SP
    // When combo engine is active, provide a scoring function that uses the combo engine
    let comboScoreFn: ((testSP: SkillPoints) => number) | null = null
    if (useComboEngine && weaponSm && bpConfig) {
      comboScoreFn = (testSP: SkillPoints) => {
        try {
          const effSP: SkillPoints = { ...testSP }
          for (const skill of SKILLS) {
            effSP[skill] += merged.skillBonuses[skill] || 0
            effSP[skill] += config.tomeSkillBonuses[skill] || 0
          }
          const comboBase = buildComboStatMap(
            merged.identifications, merged.health,
            [merged.earthDefense, merged.thunderDefense, merged.waterDefense,
             merged.fireDefense, merged.airDefense],
            testSP, merged.skillBonuses, evalConfig,
          )
          return evalScoreDispatch(
            config.target,
            comboBase,
            () => evalComboDamageWithBP(comboBase, weaponSm, parsedCombo, bpConfig).totalDamage,
            () => evalComboHealing(parsedCombo, comboBase, comboRegistry),
          )
        } catch {
          return 0 // Fall back silently if combo engine errors
        }
      }
    }
    const optimizedSP = greedyOptimizeSP(
      evalConfig, sp, spBudget, merged.identifications,
      wpnPowders, merged.health, sets, source,
      merged.skillBonuses, spFloors, spCaps, comboScoreFn,
    )

    // ── Step 3: Effective SP = assigned + equipment bonuses + tome bonuses ──
    const effectiveSP: SkillPoints = { ...optimizedSP }
    for (const skill of SKILLS) {
      effectiveSP[skill] += merged.skillBonuses[skill] || 0
      effectiveSP[skill] += config.tomeSkillBonuses[skill] || 0
    }

    // ── Step 4: Final stat assembly with optimized SP ──
    const finalMerged = finalizeLeafStats(equipment, effectiveSP)

    // ── Step 5: Threshold check (after SP optimization) ──
    if (!checkThresholds(finalMerged, allThresholds, effectiveSP)) return

    // ── Step 6: Compute score based on target ──
    const comboDetails: { name: string; damage: number }[] = []
    let score: number

    // Debug: log scoring path for first few feasible builds
    if (import.meta.env.DEV && feasible <= 3) {
      console.log('[solver-debug] feasible#' + feasible, 'useComboEngine=' + useComboEngine,
        'weaponSm=' + !!weaponSm, 'bpConfig=' + !!bpConfig,
        'parsedCombo.length=' + parsedCombo.length,
        'combo.length=' + config.combo.length,
        'target=' + config.target)
    }

    if (useComboEngine && weaponSm && bpConfig) {
      // ── NEW: Combo engine scoring (WB Beta parity) ──
      // Wrapped in try/catch — falls back to legacy on error so the solver doesn't crash
      try {
        const comboBase = buildComboStatMap(
          finalMerged.identifications, finalMerged.health,
          [finalMerged.earthDefense, finalMerged.thunderDefense, finalMerged.waterDefense,
           finalMerged.fireDefense, finalMerged.airDefense],
          optimizedSP, finalMerged.skillBonuses, evalConfig,
        )

        // Mana constraint check
        if (comboTime > 0 || hpCasting) {
          const manaCheck = evalComboManaCheck({
            parsedCombo, comboBase, hpCasting, comboTime, allowDowntime,
            healthConfig, boostRegistry: comboRegistry, useFastSim: true,
          })
          if (!manaCheck.passed) return
        }

        // Score via combo engine dispatch
        score = evalScoreDispatch(
          config.target,
          comboBase,
          () => {
            const result = evalComboDamageWithBP(comboBase, weaponSm, parsedCombo, bpConfig)
            if (import.meta.env.DEV && feasible <= 3) {
              console.log('[solver-debug] combo engine totalDamage=' + result.totalDamage,
                'totalHealing=' + result.totalHealing,
                'parsedCombo rows=' + parsedCombo.length,
                'spells:', parsedCombo.map(r => r.spell?.name + '(q=' + r.qty + ',disp=' + r.spell?.display + ')').join(', '))
            }
            for (const row of parsedCombo) {
              if (row.spell && !row.pseudo) {
                comboDetails.push({ name: row.spell.name ?? 'Unknown', damage: 0 })
              }
            }
            return result.totalDamage
          },
          () => evalComboHealing(parsedCombo, comboBase, comboRegistry),
        )
        if (import.meta.env.DEV && feasible <= 3) console.log('[solver-debug] combo engine score=' + score)
      } catch (comboErr) {
        // Combo engine error — fall back to legacy scoring (log so we can debug)
        console.warn('[solver] combo engine error, falling back to legacy:', comboErr)
        score = config.target === 'combo_damage'
          ? computeComboScore(evalConfig, finalMerged.identifications, effectiveSP, wpnPowders, damMult, finalMerged.health, config.healMult, source)
          : extractTargetScore(config.target, finalMerged, config, effectiveSP, weaponType, sets, source)
      }
    } else if (config.target === 'combo_damage') {
      // ── LEGACY: Per-row damage calculation ──
      score = 0
      for (const row of config.combo) {
        const qty = row.qty ?? 1
        let dmg = 0
        if (row.dmgExcl) { comboDetails.push({ name: row.spellName, damage: 0 }); continue }
        if (row.spellIndex === 0) {
          const result = calculateMeleeDamage(
            config.weapon, effectiveSP, finalMerged.identifications,
            wpnPowders, damMult, undefined, config.meleeSpell ?? undefined, source,
          )
          if (result) dmg = result.averageDamage * qty
        } else {
          const spell = config.spells.find(s => s.base_spell === row.spellIndex)
          if (spell) {
            const result = calculateSpellDamage(
              spell, config.weapon, effectiveSP, finalMerged.identifications,
              wpnPowders, damMult, finalMerged.health, config.healMult, undefined, source,
            )
            if (result) dmg = result.averageDamage * qty
          }
        }
        score += dmg
        comboDetails.push({ name: row.spellName, damage: dmg })
      }
    } else {
      // All other targets use extractTargetScore with effective SP
      score = extractTargetScore(config.target, finalMerged, config, effectiveSP, weaponType, sets, source)
    }

    // Check if this result is worth keeping
    if (top5.length >= TOP_N && score <= top5[top5.length - 1].score) return

    insertResult({
      equipment,
      powders: {
        helmet: noPowders, chestplate: noPowders, leggings: noPowders, boots: noPowders,
        weapon: wpnPowders, ring1: noPowders, ring2: noPowders, bracelet: noPowders, necklace: noPowders,
      },
      skillPoints: optimizedSP,
      score,
      ehp: finalMerged.ehp,
      walkSpeed: finalMerged.identifications['walkSpeed'] || 0,
      comboDetails,
    })

    maybePostProgress()
  }

  // ─── Mid-tree SP pruning ────────────────────────────────────────────────────

  // Incremental lower-bound SP check using running max-req and sum-bonus.
  // Now applied at ALL 8 levels with suffix-sum bounds for tighter pruning.
  const runMaxReq = [0, 0, 0, 0, 0]
  const runSumBon = [0, 0, 0, 0, 0]

  // Initialize with weapon + guild
  for (let s = 0; s < 5; s++) {
    runMaxReq[s] = config.weapon?.skillReqs[SKILLS[s]] || 0
    runSumBon[s] = (guildSP[SKILLS[s]] || 0)
      + (config.weapon && !config.weapon.isCrafted ? (config.weapon.skillBonuses[SKILLS[s]] || 0) : 0)
  }

  // Save baseline for restoration
  const baseMaxReq = [...runMaxReq]
  const baseSumBon = [...runSumBon]

  function pushItem(item: Item | null, savedMax: number[], savedBon: number[]) {
    if (!item) return
    for (let s = 0; s < 5; s++) {
      savedMax[s] = runMaxReq[s]
      savedBon[s] = runSumBon[s]
      const req = item.skillReqs[SKILLS[s]] || 0
      if (req > runMaxReq[s]) runMaxReq[s] = req
      if (!item.isCrafted) runSumBon[s] += (item.skillBonuses[SKILLS[s]] || 0)
    }
  }

  function popItem(savedMax: number[], savedBon: number[]) {
    for (let s = 0; s < 5; s++) {
      runMaxReq[s] = savedMax[s]
      runSumBon[s] = savedBon[s]
    }
  }

  // Precompute suffix-max provisions for each remaining slot.
  // suffixMaxProv[depth][skill] = max possible provision from slots at depth..7
  // Slot order: 0=helmet, 1=chest, 2=legs, 3=boots, 4=ring1, 5=ring2, 6=bracelet, 7=necklace
  const allPools = [helmets, chestplates, leggingsList, bootsList, rings, rings, bracelets, necklaces]
  const suffixMaxProv: number[][] = new Array(9) // suffixMaxProv[8] = [0,0,0,0,0] (past end)
  suffixMaxProv[8] = [0, 0, 0, 0, 0]
  for (let d = 7; d >= 0; d--) {
    const pool = allPools[d]
    const maxProv = [0, 0, 0, 0, 0]
    for (const item of pool) {
      if (item.isCrafted) continue
      for (let s = 0; s < 5; s++) {
        const bon = item.skillBonuses[SKILLS[s]] || 0
        if (bon > maxProv[s]) maxProv[s] = bon
      }
    }
    suffixMaxProv[d] = [0, 0, 0, 0, 0]
    for (let s = 0; s < 5; s++) {
      suffixMaxProv[d][s] = maxProv[s] + suffixMaxProv[d + 1][s]
    }
  }

  /**
   * Enhanced feasibility check with suffix-sum bounds.
   * nextDepth = index of the next slot to be placed (0-8).
   * Uses optimistic max provisions from remaining slots.
   */
  function runningLBFeasibleWithSuffix(nextDepth: number): boolean {
    let total = 0
    const suffix = suffixMaxProv[nextDepth]
    for (let s = 0; s < 5; s++) {
      if (runMaxReq[s] <= 0) continue
      const optimisticProv = runSumBon[s] + suffix[s]
      const need = runMaxReq[s] - optimisticProv
      if (need > 100) return false
      if (need > 0) total += need
    }
    return total <= spBudget
  }

  // ─── Quest item mutual exclusion (e.g., max 1 Qira Hive item) ──────────────
  let qiraCount = 0
  const isQira = (item: Item | null) => item?.quest === 'The Qira Hive'

  // ─── Nested loop search with partitioned slot + mid-tree pruning ──

  // Compute per-slot loop ranges based on which slot is partitioned
  const slotRange = (slot: string, poolLen: number) =>
    partitionSlot === slot ? [partitionStart, partitionEnd] : [0, poolLen]
  const [helmetStart, helmetEnd] = slotRange('helmet', helmets.length)
  const [chestStart, chestEnd] = slotRange('chestplate', chestplates.length)
  const [legsStart, legsEnd] = slotRange('leggings', leggingsList.length)
  const [bootsStart, bootsEnd] = slotRange('boots', bootsList.length)
  const [ring1Start, ring1End] = slotRange('ring1', rings.length)
  const [braceletStart, braceletEnd] = slotRange('bracelet', bracelets.length)
  const [necklaceStart, necklaceEnd] = slotRange('necklace', necklaces.length)

  // Pre-allocate save arrays for all 8 levels
  const saved = Array.from({ length: 8 }, () => [[0,0,0,0,0], [0,0,0,0,0]])

  for (let hi = helmetStart; hi < helmetEnd; hi++) {
    const helm = helmets[hi] ?? null

    // Reset SP state to baseline and reset incremental stats
    for (let s = 0; s < 5; s++) { runMaxReq[s] = baseMaxReq[s]; runSumBon[s] = baseSumBon[s] }
    runHealth = baseHealth; for (let s = 0; s < 5; s++) { runDefenses[s] = baseDefenses[s]; runSkillBons[s] = baseSkillBons[s] }
    for (const k of Object.keys(runIds)) delete runIds[k]
    for (const [k, v] of Object.entries(baseIds)) runIds[k] = v
    qiraCount = 0
    if (isQira(helm)) qiraCount++
    pushItem(helm, saved[0][0], saved[0][1]); incrAddItem(helm)
    if (!runningLBFeasibleWithSuffix(1)) continue

    for (let ci = chestStart; ci < Math.max(chestStart + 1, chestEnd); ci++) {
      const chest = chestplates[ci] ?? null
      if (isQira(chest) && qiraCount >= 1) { checked += Math.max(1, leggingsList.length) * Math.max(1, bootsList.length) * Math.max(1, rings.length * (rings.length + 1) / 2) * Math.max(1, bracelets.length) * Math.max(1, necklaces.length); continue }
      const chestQira = isQira(chest) ? 1 : 0
      qiraCount += chestQira
      pushItem(chest, saved[1][0], saved[1][1]); incrAddItem(chest)
      if (!runningLBFeasibleWithSuffix(2)) { qiraCount -= chestQira; popItem(saved[1][0], saved[1][1]); incrRemoveItem(chest); continue }

      for (let li = legsStart; li < Math.max(legsStart + 1, legsEnd); li++) {
        const legs = leggingsList[li] ?? null
        if (isQira(legs) && qiraCount >= 1) { checked += Math.max(1, bootsList.length) * Math.max(1, rings.length * (rings.length + 1) / 2) * Math.max(1, bracelets.length) * Math.max(1, necklaces.length); continue }
        const legsQira = isQira(legs) ? 1 : 0
        qiraCount += legsQira
        pushItem(legs, saved[2][0], saved[2][1]); incrAddItem(legs)
        if (!runningLBFeasibleWithSuffix(3)) { qiraCount -= legsQira; popItem(saved[2][0], saved[2][1]); incrRemoveItem(legs); continue }

        for (let bi = bootsStart; bi < Math.max(bootsStart + 1, bootsEnd); bi++) {
          const boot = bootsList[bi] ?? null
          if (isQira(boot) && qiraCount >= 1) { checked += Math.max(1, rings.length * (rings.length + 1) / 2) * Math.max(1, bracelets.length) * Math.max(1, necklaces.length); continue }
          const bootQira = isQira(boot) ? 1 : 0
          qiraCount += bootQira
          pushItem(boot, saved[3][0], saved[3][1]); incrAddItem(boot)
          if (!runningLBFeasibleWithSuffix(4)) { qiraCount -= bootQira; popItem(saved[3][0], saved[3][1]); incrRemoveItem(boot); continue }

          for (let ri1 = ring1Start; ri1 < Math.max(ring1Start + 1, ring1End); ri1++) {
            const r1 = rings[ri1] ?? null
            if (isQira(r1) && qiraCount >= 1) { checked += Math.max(1, (rings.length - ri1)) * Math.max(1, bracelets.length) * Math.max(1, necklaces.length); continue }
            const r1Qira = isQira(r1) ? 1 : 0
            qiraCount += r1Qira
            pushItem(r1, saved[4][0], saved[4][1]); incrAddItem(r1)
            if (!runningLBFeasibleWithSuffix(5)) { qiraCount -= r1Qira; popItem(saved[4][0], saved[4][1]); incrRemoveItem(r1); continue }

            for (let ri2 = ri1; ri2 < Math.max(1, rings.length); ri2++) {
              const r2 = rings[ri2] ?? null
              if (isQira(r2) && qiraCount >= 1) { checked += Math.max(1, bracelets.length) * Math.max(1, necklaces.length); continue }
              const r2Qira = isQira(r2) ? 1 : 0
              qiraCount += r2Qira
              pushItem(r2, saved[5][0], saved[5][1]); incrAddItem(r2)
              if (!runningLBFeasibleWithSuffix(6)) { qiraCount -= r2Qira; popItem(saved[5][0], saved[5][1]); incrRemoveItem(r2); continue }

              for (let bri = braceletStart; bri < Math.max(braceletStart + 1, braceletEnd); bri++) {
                const brace = bracelets[bri] ?? null
                if (isQira(brace) && qiraCount >= 1) { checked += Math.max(1, necklaces.length); continue }
                const braceQira = isQira(brace) ? 1 : 0
                qiraCount += braceQira
                pushItem(brace, saved[6][0], saved[6][1]); incrAddItem(brace)
                if (!runningLBFeasibleWithSuffix(7)) { qiraCount -= braceQira; popItem(saved[6][0], saved[6][1]); incrRemoveItem(brace); continue }

                for (let ni = necklaceStart; ni < Math.max(necklaceStart + 1, necklaceEnd); ni++) {
                  const neck = necklaces[ni] ?? null
                  if (isQira(neck) && qiraCount >= 1) { checked++; continue }
                  // Necklace: add for leaf eval, remove after
                  incrAddItem(neck)
                  evaluateLeaf(helm, chest, legs, boot, r1, r2, brace, neck)
                  incrRemoveItem(neck)

                  if (checked % 5000 === 0) maybePostProgress()
                }
                qiraCount -= braceQira; popItem(saved[6][0], saved[6][1]); incrRemoveItem(brace)
              }
              qiraCount -= r2Qira; popItem(saved[5][0], saved[5][1]); incrRemoveItem(r2)
            }
            qiraCount -= r1Qira; popItem(saved[4][0], saved[4][1]); incrRemoveItem(r1)
          }
          qiraCount -= bootQira; popItem(saved[3][0], saved[3][1]); incrRemoveItem(boot)
        }
        qiraCount -= legsQira; popItem(saved[2][0], saved[2][1]); incrRemoveItem(legs)
      }
      qiraCount -= chestQira; popItem(saved[1][0], saved[1][1]); incrRemoveItem(chest)
    }
  }

  // Final progress
  onProgress({ checked, feasible, top5: [...top5] })
  return top5
}

// ─── Pool Preparation (main thread) ──────────────────────────────────────────

export interface PreparedPools {
  pools: Map<string, SerializedItem[]>
  partitionSlot: string
  partitionSize: number
  totalPossibilities: number
}

/**
 * Prepare item pools for distribution to workers.
 * Filters, prunes, sorts by priority score, and determines partition strategy.
 */
export function preparePools(
  items: Item[],
  config: SolverConfig,
  weights: Record<string, number>,
  _sets: ItemSet[],
  rawPools?: Map<string, Item[]>,
): PreparedPools {
  if (!rawPools) {
    rawPools = filterItemsForSolver(items, config.level, config.classType, new Set(config.blacklist))
  }

  const pools = new Map<string, SerializedItem[]>()

  // Apply roll modes to items (interpolate identification values)
  const useRolls = !allRollsMax(config.rollGroups)

  for (const [slot, pool] of rawPools) {
    // Apply roll mode to each item if needed
    const rolledPool = useRolls
      ? pool.map(item => applyRollMode(item, config.rollGroups))
      : pool

    // Prune dominated items
    const hasMelee = config.combo.some(r => r.spellIndex === 0)
    const pruned = pruneByDominance(rolledPool, weights, {
      thresholds: config.thresholds,
      combo: config.combo,
      hasMelee,
    })

    // Score and sort
    const scored = pruned.map(item => ({
      item,
      priority: scoreItem(item, weights),
    }))
    scored.sort((a, b) => b.priority - a.priority)

    pools.set(slot, scored)
  }

  // Rings use the same pool — duplicate ring pool
  const ring1Pool = pools.get('ring1') || []
  pools.set('ring2', ring1Pool)

  // Adaptive pool cap: trim largest pools until total is under the cap.
  // Without level-based enumeration, brute-force nested loops need bounded pools.
  const MAX_COMBINATIONS = 500_000_000
  const poolSlots = ['helmet', 'chestplate', 'leggings', 'boots', 'ring1', 'bracelet', 'necklace'] as const
  const getTotal = () => {
    const sizes = poolSlots.map(s => Math.max(1, (pools.get(s) || []).length))
    const r = sizes[4] // ring pool size
    // h * c * l * b * ringPairs * br * n
    return sizes[0] * sizes[1] * sizes[2] * sizes[3] * (r * (r + 1) / 2) * sizes[5] * sizes[6]
  }

  let total = getTotal()
  while (total > MAX_COMBINATIONS) {
    // Find largest pool and trim its last element
    let maxSize = 0
    let maxSlot = ''
    for (const s of poolSlots) {
      const sz = (pools.get(s) || []).length
      if (sz > maxSize) { maxSize = sz; maxSlot = s }
    }
    if (maxSize <= 1) break
    const pool = pools.get(maxSlot)!
    pool.pop()
    // ring2 mirrors ring1
    if (maxSlot === 'ring1') pools.set('ring2', pool)
    total = getTotal()
  }

  const totalPossibilities = getTotal()

  // Smart partition slot selection (reference: search.js):
  // 1. Both rings free → ring pair triangular partitioning (most even work distribution)
  // 2. One ring free → linear partition of ring pool
  // 3. All rings locked → partition largest free armor/accessory pool
  const lockedSlots = config.lockedSlots || {}
  const ring1Locked = !!lockedSlots.ring1
  const ring2Locked = !!lockedSlots.ring2
  let partitionSlot: string
  let partitionSize: number

  if (!ring1Locked && !ring2Locked) {
    // Both rings free — partition ring1 (triangular distribution: work(i) = N-i)
    const ringSize = (pools.get('ring1') || []).length
    partitionSlot = 'ring1'
    partitionSize = ringSize
  } else if (!ring1Locked) {
    // ring1 free — partition ring1 pool
    partitionSlot = 'ring1'
    partitionSize = (pools.get('ring1') || []).length
  } else {
    // All rings locked — partition largest free pool
    let bestSlot = 'helmet'
    let bestSize = 0
    for (const slot of ['helmet', 'chestplate', 'leggings', 'boots', 'bracelet', 'necklace'] as const) {
      if (lockedSlots[slot]) continue
      const sz = (pools.get(slot) || []).length
      if (sz > bestSize) { bestSize = sz; bestSlot = slot }
    }
    partitionSlot = bestSlot
    partitionSize = bestSize || 1
  }

  return {
    pools,
    partitionSlot,
    partitionSize,
    totalPossibilities,
  }
}

// ─── Current Build Score Computation ─────────────────────────────────────────

export interface BuildScoreResult {
  score: number
  ehp: number
  comboDetails: { name: string; damage: number }[]
}

/**
 * Compute the score for a given equipment set using the solver's config.
 * Used to show the "current build" score alongside solver results.
 */
export function computeBuildScore(
  config: SolverConfig,
  equipment: Record<EquipmentSlot, Item | null>,
  powders: Record<EquipmentSlot, PowderAssignment[]>,
  skillPoints: SkillPoints,
  sets: ItemSet[],
  source: DataSource,
): BuildScoreResult {
  const weaponType = classToWeaponType(config.classType)

  // Merge extra IDs (tomes + atree + extraIdentifications)
  const extraIds: Record<string, number> = {
    ...config.tomeIdentifications,
    ...config.atreeRawStatIds,
    ...config.extraIdentifications,
  }

  // Apply buff boosts as damMult
  const damMult = { ...config.damMult }
  if (config.shineEnabled) damMult['Shine'] = (damMult['Shine'] || 0) + 5
  if (config.emboldCryEnabled) damMult['Emboldening Cry'] = (damMult['Emboldening Cry'] || 0) + 8
  if (config.vengefulSpiritEnabled) damMult['Vengeful Spirit'] = (damMult['Vengeful Spirit'] || 0) + 20
  if (config.fortitudeEnabled) damMult['Fortitude'] = (damMult['Fortitude'] || 0) + 40
  if (config.eldritchCallEnabled) damMult['Eldritch Call'] = (damMult['Eldritch Call'] || 0) + 15

  const merged = mergeEquipmentStats(
    equipment, powders, config.level, skillPoints, weaponType,
    config.defMult, sets, config.radianceEnabled, config.divineHonorEnabled,
    extraIds, source, config.shineEnabled,
  )

  // Compute effective SP = assigned + equipment bonuses + tome bonuses
  // (matches how the builder's SpellDisplay computes effectiveSP)
  const effectiveSP: SkillPoints = { ...skillPoints }
  for (const skill of SKILLS) {
    effectiveSP[skill] += merged.skillBonuses[skill] || 0
    effectiveSP[skill] += config.tomeSkillBonuses[skill] || 0
  }

  // Use modified config with buff-boosted damMult for scoring
  const evalConfig = { ...config, damMult }
  const score = extractTargetScore(evalConfig.target, merged, evalConfig, effectiveSP, weaponType, sets, source)

  // Compute per-spell combo details (multiply by qty to get total per row)
  const comboDetails: { name: string; damage: number }[] = []
  for (const row of config.combo) {
    const qty = row.qty ?? 1
    if (row.spellIndex === 0) {
      const result = calculateMeleeDamage(
        config.weapon, effectiveSP, merged.identifications,
        config.weaponPowders, damMult, undefined, config.meleeSpell ?? undefined, source,
      )
      comboDetails.push({ name: `Melee${qty !== 1 ? ' x' + qty : ''}`, damage: (result?.averageDamage ?? 0) * qty })
    } else {
      const spell = config.spells.find(s => s.base_spell === row.spellIndex)
      if (spell) {
        const result = calculateSpellDamage(
          spell, config.weapon, effectiveSP, merged.identifications,
          config.weaponPowders, damMult, merged.health, config.healMult, undefined, source,
        )
        comboDetails.push({ name: `${spell.display || spell.name}${qty !== 1 ? ' x' + qty : ''}`, damage: (result?.averageDamage ?? 0) * qty })
      }
    }
  }

  return { score, ehp: merged.ehp, comboDetails }
}
