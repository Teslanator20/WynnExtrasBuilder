// Parse WynnBuilder-format JSON data into our internal types

import type {
  Item, ItemType, Rarity, AttackSpeed,
  Identification, DamageRange, ElementalDamage,
  ItemIcon, AttributeItemIconValue,
} from './items'
import { getItemCategory } from './items'
import type { ItemSet, SetBonus } from './sets'

// WynnBuilder raw item format - covers all known fields
interface RawItem {
  name: string
  displayName?: string
  category?: string
  type?: string
  tier?: string
  lvl?: number
  // Requirements
  strReq?: number
  dexReq?: number
  intReq?: number
  defReq?: number
  agiReq?: number
  quest?: string
  classReq?: string
  // Damage (string format "min-max")
  nDam?: string
  eDam?: string
  tDam?: string
  wDam?: string
  fDam?: string
  aDam?: string
  atkSpd?: string
  averageDps?: number
  // Health
  hp?: number
  // Skill bonuses
  str?: number
  dex?: number
  int?: number
  def?: number
  agi?: number
  // Defense
  eDef?: number
  tDef?: number
  wDef?: number
  fDef?: number
  aDef?: number
  // Identifications
  sdPct?: number
  sdRaw?: number
  mdPct?: number
  mdRaw?: number
  mr?: number
  ms?: number
  ls?: number
  hprPct?: number
  hprRaw?: number
  spd?: number
  damPct?: number
  damRaw?: number
  eDamPct?: number
  tDamPct?: number
  wDamPct?: number
  fDamPct?: number
  aDamPct?: number
  eDefPct?: number
  tDefPct?: number
  wDefPct?: number
  fDefPct?: number
  aDefPct?: number
  spPct1?: number
  spRaw1?: number
  spPct2?: number
  spRaw2?: number
  spPct3?: number
  spRaw3?: number
  spPct4?: number
  spRaw4?: number
  sprint?: number
  sprintReg?: number
  jh?: number
  xpb?: number
  lb?: number
  lq?: number
  spRegen?: number
  eSteal?: number
  expd?: number
  poison?: number
  thorns?: number
  ref?: number
  critDamPct?: number
  rSdPct?: number
  rSdRaw?: number
  rMdPct?: number
  rMdRaw?: number
  rDamPct?: number
  rDamRaw?: number
  kb?: number
  weakenEnemy?: number
  slowEnemy?: number
  healPct?: number
  // Meta
  slots?: number
  set?: string
  restrict?: string
  lore?: string
  id?: number
  majorIds?: string[]
  fixID?: boolean
  alias?: string
  armourMaterial?: string
  icon?: unknown
  dropInfo?: unknown
  drop?: string
  [key: string]: unknown
}

// Parse damage string "min-max" to DamageRange
function parseDamageString(str?: string): DamageRange | undefined {
  if (!str || str === '0-0') return undefined
  const parts = str.split('-')
  if (parts.length !== 2) return undefined
  const min = parseInt(parts[0])
  const max = parseInt(parts[1])
  if (isNaN(min) || isNaN(max) || (min === 0 && max === 0)) return undefined
  return { min, max }
}

function parseItemIcon(rawIcon: unknown): ItemIcon | undefined {
  if (!rawIcon || typeof rawIcon !== 'object') return undefined

  const iconRecord = rawIcon as Record<string, unknown>
  const format = iconRecord.format
  if (format !== 'attribute' && format !== 'legacy' && format !== 'skin') return undefined

  const value = iconRecord.value
  if (typeof value === 'string') {
    return { format, value }
  }

  if (format === 'attribute' && value && typeof value === 'object') {
    const valueRecord = value as Record<string, unknown>
    const normalized: AttributeItemIconValue = {}
    if (typeof valueRecord.name === 'string') normalized.name = valueRecord.name
    if (typeof valueRecord.id === 'string') normalized.id = valueRecord.id

    if (normalized.name || normalized.id) {
      return { format, value: normalized }
    }
  }

  return undefined
}

// Normalize type string
function normalizeType(type?: string, category?: string): ItemType {
  if (!type) {
    // Fallback: infer from category if possible
    if (category === 'accessory') return 'ring'
    if (category === 'weapon') return 'spear'
    return 'helmet'
  }
  const t = type.toLowerCase()
  switch (t) {
    case 'helmet': case 'helm': return 'helmet'
    case 'chestplate': case 'chest': return 'chestplate'
    case 'leggings': case 'legs': return 'leggings'
    case 'boots': return 'boots'
    case 'spear': return 'spear'
    case 'wand': return 'wand'
    case 'dagger': return 'dagger'
    case 'bow': return 'bow'
    case 'relik': case 'relic': return 'relik'
    case 'ring': return 'ring'
    case 'bracelet': return 'bracelet'
    case 'necklace': return 'necklace'
    default: return 'helmet'
  }
}

// Normalize rarity/tier string
function normalizeRarity(tier?: string): Rarity {
  if (!tier) return 'normal'
  switch (tier.toLowerCase()) {
    case 'mythic': return 'mythic'
    case 'fabled': return 'fabled'
    case 'legendary': return 'legendary'
    case 'rare': return 'rare'
    case 'unique': return 'unique'
    case 'set': return 'set'
    case 'crafted': return 'crafted'
    default: return 'normal'
  }
}

// Normalize attack speed
function normalizeAttackSpeed(spd?: string): AttackSpeed {
  if (!spd) return 'normal'
  switch (spd.toUpperCase()) {
    case 'SUPER_SLOW': return 'super_slow'
    case 'VERY_SLOW': return 'very_slow'
    case 'SLOW': return 'slow'
    case 'NORMAL': return 'normal'
    case 'FAST': return 'fast'
    case 'VERY_FAST': return 'very_fast'
    case 'SUPER_FAST': return 'super_fast'
    default: return 'normal'
  }
}

// WynnBuilder's idRound: rounds to nearest int, but if result is 0 returns sign of original
export function idRound(val: number): number {
  const rounded = Math.round(val)
  return rounded === 0 ? Math.sign(val) : rounded
}

// Spell cost IDs where negative values are beneficial (reversed polarity)
export const REVERSED_IDS = new Set([
  'spPct1', 'spRaw1', 'spPct2', 'spRaw2',
  'spPct3', 'spRaw3', 'spPct4', 'spRaw4',
])

// Extract identifications from raw item
function extractIdentifications(raw: RawItem): Identification[] {
  const ids: Identification[] = []

  const idMap: [string, string, boolean][] = [
    ['sdPct', 'spellDamage', false],
    ['sdRaw', 'rawSpellDamage', true],
    ['mdPct', 'mainAttackDamage', false],
    ['mdRaw', 'rawMainAttackDamage', true],
    ['damPct', 'damageBonus', false],
    ['damRaw', 'rawDamage', true],
    ['rSdPct', 'rainbowSpellDamage', false],
    ['rSdRaw', 'rainbowRawSpellDamage', true],
    ['rMdPct', 'rainbowMainAttackDamage', false],
    ['rMdRaw', 'rainbowRawMainAttackDamage', true],
    ['rDamPct', 'rainbowDamage', false],
    ['rDamRaw', 'rainbowRawDamage', true],
    ['mr', 'manaRegen', true],
    ['ms', 'manaSteal', true],
    ['ls', 'lifeSteal', true],
    ['hprPct', 'healthRegen', false],
    ['hprRaw', 'rawHealthRegen', true],
    ['spd', 'walkSpeed', false],
    ['eDamPct', 'earthDamage', false],
    ['tDamPct', 'thunderDamage', false],
    ['wDamPct', 'waterDamage', false],
    ['fDamPct', 'fireDamage', false],
    ['aDamPct', 'airDamage', false],
    ['eDefPct', 'earthDefence', false],
    ['tDefPct', 'thunderDefence', false],
    ['wDefPct', 'waterDefence', false],
    ['fDefPct', 'fireDefence', false],
    ['aDefPct', 'airDefence', false],
    ['spPct1', 'spellCostPct1', false],
    ['spRaw1', 'spellCostRaw1', true],
    ['spPct2', 'spellCostPct2', false],
    ['spRaw2', 'spellCostRaw2', true],
    ['spPct3', 'spellCostPct3', false],
    ['spRaw3', 'spellCostRaw3', true],
    ['spPct4', 'spellCostPct4', false],
    ['spRaw4', 'spellCostRaw4', true],
    ['sprint', 'sprint', false],
    ['sprintReg', 'sprintRegen', false],
    ['jh', 'jumpHeight', true],
    ['xpb', 'xpBonus', false],
    ['lb', 'lootBonus', false],
    ['lq', 'lootQuality', false],
    ['spRegen', 'soulPointRegen', false],
    ['eSteal', 'emeraldStealing', false],
    ['expd', 'exploding', false],
    ['poison', 'poison', true],
    ['thorns', 'thorns', false],
    ['ref', 'reflection', false],
    ['critDamPct', 'criticalDamageBonus', false],
    ['kb', 'knockback', false],
    ['weakenEnemy', 'weakenEnemy', false],
    ['slowEnemy', 'slowEnemy', false],
    ['healPct', 'healingBonus', false],
    ['hpBonus', 'healthBonus', true],
    ['atkTier', 'rawAttackSpeed', true],
    // Neutral-specific damage (use raw WB names — damage calc reads these directly)
    ['nDamPct', 'nDamPct', false],
    ['nDamRaw', 'nDamRaw', true],
    ['nMdPct', 'nMdPct', false],
    ['nMdRaw', 'nMdRaw', true],
    ['nSdPct', 'nSdPct', false],
    ['nSdRaw', 'nSdRaw', true],
    // Element-specific Md/Sd (20 IDs)
    ['eMdPct', 'eMdPct', false],
    ['eMdRaw', 'eMdRaw', true],
    ['eSdPct', 'eSdPct', false],
    ['eSdRaw', 'eSdRaw', true],
    ['tMdPct', 'tMdPct', false],
    ['tMdRaw', 'tMdRaw', true],
    ['tSdPct', 'tSdPct', false],
    ['tSdRaw', 'tSdRaw', true],
    ['wMdPct', 'wMdPct', false],
    ['wMdRaw', 'wMdRaw', true],
    ['wSdPct', 'wSdPct', false],
    ['wSdRaw', 'wSdRaw', true],
    ['fMdPct', 'fMdPct', false],
    ['fMdRaw', 'fMdRaw', true],
    ['fSdPct', 'fSdPct', false],
    ['fSdRaw', 'fSdRaw', true],
    ['aMdPct', 'aMdPct', false],
    ['aMdRaw', 'aMdRaw', true],
    ['aSdPct', 'aSdPct', false],
    ['aSdRaw', 'aSdRaw', true],
    // Element-specific DamRaw (5 IDs)
    ['eDamRaw', 'eDamRaw', true],
    ['tDamRaw', 'tDamRaw', true],
    ['wDamRaw', 'wDamRaw', true],
    ['fDamRaw', 'fDamRaw', true],
    ['aDamRaw', 'aDamRaw', true],
    // Additive damage per element (12 IDs)
    ['nDamAddMin', 'nDamAddMin', true],
    ['nDamAddMax', 'nDamAddMax', true],
    ['eDamAddMin', 'eDamAddMin', true],
    ['eDamAddMax', 'eDamAddMax', true],
    ['tDamAddMin', 'tDamAddMin', true],
    ['tDamAddMax', 'tDamAddMax', true],
    ['wDamAddMin', 'wDamAddMin', true],
    ['wDamAddMax', 'wDamAddMax', true],
    ['fDamAddMin', 'fDamAddMin', true],
    ['fDamAddMax', 'fDamAddMax', true],
    ['aDamAddMin', 'aDamAddMin', true],
    ['aDamAddMax', 'aDamAddMax', true],
    // Rainbow additive damage (2 IDs)
    ['rDamAddMin', 'rDamAddMin', true],
    ['rDamAddMax', 'rDamAddMax', true],
    // Spell cost final (4 IDs)
    ['spPct1Final', 'spPct1Final', false],
    ['spPct2Final', 'spPct2Final', false],
    ['spPct3Final', 'spPct3Final', false],
    ['spPct4Final', 'spPct4Final', false],
    // Other
    ['maxMana', 'maxMana', true],
    ['mainAttackRange', 'mainAttackRange', false],
    // Rainbow defense (used by stats.ts EHP calculation)
    ['rDefPct', 'rDefPct', false],
  ]

  for (const [rawKey, name, isRaw] of idMap) {
    const val = raw[rawKey] as number | undefined
    if (val && val !== 0) {
      // fixID means the item has fixed (non-variable) identifications
      const isFixed = raw.fixID === true
      if (isFixed) {
        ids.push({ name, min: val, max: val, base: val, raw: isRaw })
      } else {
        const isReversed = REVERSED_IDS.has(rawKey)
        // Positive identification: val > 0 XOR reversed
        // For positive IDs: higher roll is better, max = idRound(base * 1.3), min = idRound(base * 0.3)
        // For negative IDs: lower roll (more negative) is worse, higher (less negative) is better
        //   min (worst) = idRound(base * 1.3), max (best) = idRound(base * 0.7)
        const isPositiveId = (val > 0) !== isReversed
        if (isPositiveId) {
          ids.push({
            name,
            min: idRound(val * 0.3),
            max: idRound(val * 1.3),
            base: val,
            raw: isRaw,
          })
        } else {
          ids.push({
            name,
            min: idRound(val * 1.3), // worst roll (more negative)
            max: idRound(val * 0.7), // best roll (less negative)
            base: val,
            raw: isRaw,
          })
        }
      }
    }
  }

  return ids
}

// Map WynnBuilder raw stat keys → our human-readable names.
// Used to translate set bonus keys which arrive in WB raw format.
export const RAW_ID_TO_NAME: Record<string, string> = {
  sdPct: 'spellDamage', sdRaw: 'rawSpellDamage',
  mdPct: 'mainAttackDamage', mdRaw: 'rawMainAttackDamage',
  damPct: 'damageBonus', damRaw: 'rawDamage',
  rSdPct: 'rainbowSpellDamage', rSdRaw: 'rainbowRawSpellDamage',
  rMdPct: 'rainbowMainAttackDamage', rMdRaw: 'rainbowRawMainAttackDamage',
  rDamPct: 'rainbowDamage', rDamRaw: 'rainbowRawDamage',
  mr: 'manaRegen', ms: 'manaSteal', ls: 'lifeSteal',
  hprPct: 'healthRegen', hprRaw: 'rawHealthRegen',
  spd: 'walkSpeed',
  eDamPct: 'earthDamage', tDamPct: 'thunderDamage', wDamPct: 'waterDamage', fDamPct: 'fireDamage', aDamPct: 'airDamage',
  eDefPct: 'earthDefence', tDefPct: 'thunderDefence', wDefPct: 'waterDefence', fDefPct: 'fireDefence', aDefPct: 'airDefence',
  spPct1: 'spellCostPct1', spRaw1: 'spellCostRaw1',
  spPct2: 'spellCostPct2', spRaw2: 'spellCostRaw2',
  spPct3: 'spellCostPct3', spRaw3: 'spellCostRaw3',
  spPct4: 'spellCostPct4', spRaw4: 'spellCostRaw4',
  sprintReg: 'sprintRegen',
  jh: 'jumpHeight',
  xpb: 'xpBonus', lb: 'lootBonus', lq: 'lootQuality',
  spRegen: 'soulPointRegen', eSteal: 'emeraldStealing',
  expd: 'exploding', ref: 'reflection',
  critDamPct: 'criticalDamageBonus', kb: 'knockback',
  healPct: 'healingBonus', hpBonus: 'healthBonus',
  atkTier: 'rawAttackSpeed',
}

// Parse a single raw item
export function parseItem(raw: RawItem): Item {
  const type = normalizeType(raw.type, raw.category)
  const category = getItemCategory(type)

  const damage: ElementalDamage = {}
  const nDam = parseDamageString(raw.nDam)
  if (nDam) damage.neutral = nDam
  const eDam = parseDamageString(raw.eDam)
  if (eDam) damage.earth = eDam
  const tDam = parseDamageString(raw.tDam)
  if (tDam) damage.thunder = tDam
  const wDam = parseDamageString(raw.wDam)
  if (wDam) damage.water = wDam
  const fDam = parseDamageString(raw.fDam)
  if (fDam) damage.fire = fDam
  const aDam = parseDamageString(raw.aDam)
  if (aDam) damage.air = aDam

  return {
    name: raw.displayName || raw.name,
    displayName: raw.displayName,
    type,
    category,
    rarity: normalizeRarity(raw.tier),
    level: raw.lvl || 0,
    skillReqs: {
      strength: raw.strReq || undefined,
      dexterity: raw.dexReq || undefined,
      intelligence: raw.intReq || undefined,
      defense: raw.defReq || undefined,
      agility: raw.agiReq || undefined,
    },
    quest: raw.quest,
    classReq: raw.classReq?.toLowerCase() as Item['classReq'],
    health: raw.hp || undefined,
    damage: Object.keys(damage).length > 0 ? damage : undefined,
    attackSpeed: raw.atkSpd ? normalizeAttackSpeed(raw.atkSpd) : undefined,
    earthDefense: raw.eDef || undefined,
    thunderDefense: raw.tDef || undefined,
    waterDefense: raw.wDef || undefined,
    fireDefense: raw.fDef || undefined,
    airDefense: raw.aDef || undefined,
    skillBonuses: {
      strength: raw.str || undefined,
      dexterity: raw.dex || undefined,
      intelligence: raw.int || undefined,
      defense: raw.def || undefined,
      agility: raw.agi || undefined,
    },
    identifications: extractIdentifications(raw),
    powderSlots: raw.slots || 0,
    set: raw.set,
    // raw.restrict observed values across production + beta data:
    //   'none', 'untradable', 'quest_item', 'quest item'
    // Drop 'none' (and anything unrecognized) so the UI never renders a literal
    // fallback string; normalize both quest variants → 'quest'.
    restriction: raw.restrict === 'untradable'
      ? 'untradable'
      : raw.restrict === 'quest_item' || raw.restrict === 'quest item' || raw.restrict === 'quest'
      ? 'quest'
      : undefined,
    lore: raw.lore,
    majorIds: raw.majorIds,
    icon: parseItemIcon(raw.icon),
    fixedID: raw.fixID === true ? true : undefined,
    id: raw.id || 0,
    remapID: typeof raw.remapID === 'number' ? raw.remapID : undefined,
    persistent: raw.persistent === true ? true : undefined,
  }
}

// Parse the full items JSON file
export function parseItemsData(data: { items: RawItem[] }): Item[] {
  return data.items.map(parseItem).filter(item => item.name && item.name.length > 0)
}

// Parse tomes from WynnBuilder's tomes.json
export interface RawTome {
  name: string
  displayName?: string
  type: string
  tier?: string
  lvl?: number
  category?: string
  id?: number
  fixID?: boolean
  // Stats (same abbreviations as items)
  [key: string]: unknown
}

export function parseTomesData(data: { tomes: RawTome[] }): ParsedTome[] {
  return data.tomes.map(parseTome).filter(t => t.name.length > 0)
}

export interface ParsedTome {
  name: string
  displayName: string
  type: string // weaponTome, armorTome, guildTome, etc.
  rarity: Rarity
  level: number
  stats: Record<string, number>
  id: number
}

function parseTome(raw: RawTome): ParsedTome {
  const stats: Record<string, number> = {}
  // Extract stat fields using the same ID map approach
  const statKeys = [
    'sdPct', 'sdRaw', 'mdPct', 'mdRaw', 'damPct', 'damRaw',
    'mr', 'ms', 'ls', 'hprPct', 'hprRaw', 'spd',
    'eDamPct', 'tDamPct', 'wDamPct', 'fDamPct', 'aDamPct',
    'eDefPct', 'tDefPct', 'wDefPct', 'fDefPct', 'aDefPct',
    'hp', 'hpBonus', 'str', 'dex', 'int', 'def', 'agi',
    'xpb', 'lb', 'lq', 'spRegen', 'eSteal',
    'critDamPct', 'poison', 'thorns', 'ref', 'expd',
    'spPct1', 'spRaw1', 'spPct2', 'spRaw2', 'spPct3', 'spRaw3', 'spPct4', 'spRaw4',
  ]
  for (const key of statKeys) {
    const val = raw[key]
    if (typeof val === 'number' && val !== 0) {
      stats[key] = val
    }
  }

  return {
    name: (raw.displayName || raw.name) ?? '',
    displayName: (raw.displayName || raw.name) ?? '',
    type: raw.type || 'guildTome',
    rarity: normalizeRarity(raw.tier),
    level: raw.lvl || 0,
    stats,
    id: raw.id || 0,
  }
}

// Parse aspects from WynnBuilder's aspects.json
export interface RawAspect {
  displayName: string
  id: number
  tier?: string
  tiers: {
    threshold: number
    description: string
    abilities: {
      base_abil: number
      properties?: Record<string, unknown>
      effects?: unknown[]
      dependencies?: number[]
    }[]
  }[]
}

export interface AspectAbility {
  base_abil: number
  properties: Record<string, unknown>
  effects: unknown[]
  dependencies?: number[]
}

export interface ParsedAspect {
  name: string
  id: number
  rarity: Rarity
  class: string
  tiers: {
    threshold: number
    description: string
    abilities: AspectAbility[]
  }[]
}

export function parseAspectsData(data: Record<string, RawAspect[]>): ParsedAspect[] {
  const aspects: ParsedAspect[] = []
  for (const [className, classAspects] of Object.entries(data)) {
    for (const raw of classAspects) {
      aspects.push({
        name: raw.displayName,
        id: raw.id,
        rarity: normalizeRarity(raw.tier),
        class: className.toLowerCase(),
        tiers: raw.tiers.map(t => ({
          threshold: t.threshold,
          description: t.description,
          abilities: (t.abilities || []).map(a => ({
            base_abil: a.base_abil,
            properties: a.properties || {},
            effects: a.effects || [],
            dependencies: a.dependencies,
          })),
        })),
      })
    }
  }
  return aspects
}

// ============================================================
// Crafting parsers
// ============================================================

import type { CraftingRecipe, CraftingIngredient } from './crafting'

export function parseRecipesData(data: { recipes: unknown[] }): CraftingRecipe[] {
  return (data.recipes || []).map((r) => {
    const raw = r as Record<string, unknown>
    return {
      id: (raw.id as number) || 0,
      name: ((raw.name as string) || '').replace(/-\d+-\d+$/, ''),
      type: ((raw.type as string) || 'HELMET') as CraftingRecipe['type'],
      skill: ((raw.skill as string) || 'ARMOURING') as CraftingRecipe['skill'],
      materials: (raw.materials as { item: string; amount: number }[]) || [],
      healthOrDamage: (raw.healthOrDamage as { minimum: number; maximum: number }) || { minimum: 0, maximum: 0 },
      durability: (raw.durability as { minimum: number; maximum: number }) || { minimum: 0, maximum: 0 },
      duration: (raw.duration as { minimum: number; maximum: number }) || { minimum: 0, maximum: 0 },
      basicDuration: (raw.basicDuration as { minimum: number; maximum: number }) || { minimum: 0, maximum: 0 },
      level: (raw.lvl as { minimum: number; maximum: number }) || { minimum: 1, maximum: 1 },
    }
  })
}

export function parseIngredientsData(data: unknown[]): CraftingIngredient[] {
  return (data as Record<string, unknown>[]).map((raw) => ({
    id: (raw.id as number) || 0,
    name: (raw.name as string) || '',
    displayName: (raw.displayName as string) || (raw.name as string) || '',
    level: (raw.lvl as number) || 0,
    skills: ((raw.skills as string[]) || []) as CraftingIngredient['skills'],
    tier: ((raw.tier as number) ?? 0) as 0 | 1 | 2 | 3,
    ids: (raw.ids as CraftingIngredient['ids']) || {},
    itemIDs: (raw.itemIDs as CraftingIngredient['itemIDs']) || { dura: 0, strReq: 0, dexReq: 0, intReq: 0, defReq: 0, agiReq: 0 },
    consumableIDs: (raw.consumableIDs as CraftingIngredient['consumableIDs']) || { dura: 0, charges: 0 },
    posMods: (raw.posMods as CraftingIngredient['posMods']) || { left: 0, right: 0, above: 0, under: 0, touching: 0, notTouching: 0 },
  }))
}

// Sets data: either embedded in items.json (positional array format) or legacy sets.json ({count, bonus} format)
export function parseSetsData(data: Record<string, unknown>): ItemSet[] {
  const sets: ItemSet[] = []
  for (const [name, raw] of Object.entries(data)) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as { items?: string[]; bonuses?: unknown[]; hidden?: boolean }
    if (!r.bonuses || !Array.isArray(r.bonuses)) continue
    const bonuses: SetBonus[] = []
    for (let i = 0; i < r.bonuses.length; i++) {
      const b = r.bonuses[i] as Record<string, unknown>
      if (!b || typeof b !== 'object') continue
      // Detect format: legacy has {count, bonus}, new format is positional with raw stats
      if ('count' in b && 'bonus' in b) {
        // Legacy format: {count: N, bonus: {stat: val}}
        const bonus = b.bonus as Record<string, number> | undefined
        if (bonus && !('illegal' in bonus)) {
          bonuses.push({ requiredItems: b.count as number, bonuses: bonus })
        }
      } else {
        // Positional format: index = requiredItems count, object = raw stat bonuses
        if (i === 0) continue // index 0 is always empty
        if ('illegal' in b) continue
        const statEntries = Object.entries(b).filter((e): e is [string, number] => typeof e[1] === 'number')
        if (statEntries.length > 0) {
          bonuses.push({ requiredItems: i, bonuses: Object.fromEntries(statEntries) })
        }
      }
    }
    sets.push({ name, items: r.items || [], bonuses })
  }
  return sets
}
