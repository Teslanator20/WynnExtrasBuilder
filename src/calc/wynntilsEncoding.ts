// Wynntils SPUA item encoding decoder
// Decodes crafted items shared via Wynntils' chat encoding format

import type { Item, ItemType, Identification } from '../data/items'

// Wynntils stat ID → ingredient stat key (used by reverse search)
const WYNNTILS_ID_TO_INGRED_KEY: Record<number, string> = {
  0: 'spPct1', 1: 'spPct2', 2: 'spPct3', 3: 'spPct4',
  4: 'aDamPct', 5: 'aDefPct', 9: 'eDamPct', 10: 'eDefPct',
  17: 'expd', 18: 'fDamPct', 19: 'fDefPct',
  24: 'hprPct', 25: 'hprRaw', 26: 'jh', 27: 'kb',
  30: 'ls', 31: 'lb', 32: 'lq',
  33: 'mdPct', 34: 'mr', 35: 'ms', 36: 'poison',
  37: 'spRaw1', 38: 'spRaw2', 39: 'spRaw3', 40: 'spRaw4',
  41: 'agi', 45: 'atkTier', 46: 'def', 47: 'dex',
  56: 'hpBonus', 57: 'int',
  58: 'mdRaw', 59: 'nDamRaw',
  61: 'sdRaw', 62: 'str',
  69: 'ref', 70: 'slowEnemy', 71: 'spRegen',
  72: 'sdPct', 73: 'sprint', 74: 'sprintReg', 75: 'eSteal',
  76: 'thorns', 77: 'tDamPct', 78: 'tDefPct',
  81: 'spd', 82: 'wDamPct', 83: 'wDefPct',
  85: 'weakenEnemy', 86: 'xpb', 87: 'healPct',
  102: 'damPct', 119: 'critDamPct',
  115: 'maxMana', 117: 'maxMana',
  21: 'gSpd', 22: 'gXp',
  42: 'aDamRaw', 63: 'tDamRaw', 66: 'wDamRaw', 53: 'fDamRaw',
  111: 'nMdRaw', 88: 'eMdRaw', 64: 'tMdRaw', 67: 'wMdRaw', 54: 'fMdRaw',
  12: 'eSdPct', 49: 'eSdRaw', 7: 'aSdPct',
  20: 'fSdPct', 55: 'fSdRaw', 84: 'wSdPct', 68: 'wSdRaw',
}

// Ingredient stat key → item identification name
const INGRED_KEY_TO_ID_NAME: Record<string, string> = {
  damPct: 'damageBonus', eDamPct: 'earthDamage', tDamPct: 'thunderDamage',
  wDamPct: 'waterDamage', fDamPct: 'fireDamage', aDamPct: 'airDamage',
  eDefPct: 'earthDefence', tDefPct: 'thunderDefence', wDefPct: 'waterDefence',
  fDefPct: 'fireDefence', aDefPct: 'airDefence',
  sdPct: 'spellDamage', sdRaw: 'rawSpellDamage',
  mdPct: 'mainAttackDamage', mdRaw: 'rawMainAttackDamage',
  mr: 'manaRegen', ms: 'manaSteal', ls: 'lifeSteal',
  hprPct: 'healthRegen', hprRaw: 'rawHealthRegen',
  spd: 'walkSpeed', xpb: 'xpBonus', lb: 'lootBonus', lq: 'lootQuality',
  spRegen: 'soulPointRegen', eSteal: 'emeraldStealing',
  expd: 'exploding', poison: 'poison', thorns: 'thorns', ref: 'reflection',
  critDamPct: 'criticalDamageBonus', kb: 'knockback',
  weakenEnemy: 'weakenEnemy', slowEnemy: 'slowEnemy', healPct: 'healingBonus',
  hpBonus: 'healthBonus',
  spPct1: 'spellCostPct1', spRaw1: 'spellCostRaw1',
  spPct2: 'spellCostPct2', spRaw2: 'spellCostRaw2',
  spPct3: 'spellCostPct3', spRaw3: 'spellCostRaw3',
  spPct4: 'spellCostPct4', spRaw4: 'spellCostRaw4',
  sprint: 'sprint', sprintReg: 'sprintRegen', jh: 'jumpHeight',
  nDamRaw: 'rawNeutralDamage',
  str: 'rawStrength', dex: 'rawDexterity', int: 'rawIntelligence',
  def: 'rawDefence', agi: 'rawAgility', atkTier: 'rawAttackSpeed',
  maxMana: 'maxMana', gSpd: 'gatherSpeed', gXp: 'gatherXpBonus',
  rDamPct: 'rainbowDamage', rDefPct: 'rainbowDefence',
  aDamRaw: 'rawAirDamage', tDamRaw: 'rawThunderDamage',
  wDamRaw: 'rawWaterDamage', fDamRaw: 'rawFireDamage',
  nMdRaw: 'rawNeutralMainAttackDamage', eMdRaw: 'rawEarthMainAttackDamage',
  tMdRaw: 'rawThunderMainAttackDamage', wMdRaw: 'rawWaterMainAttackDamage',
  fMdRaw: 'rawFireMainAttackDamage',
  eSdPct: 'earthSpellDamage', eSdRaw: 'rawEarthSpellDamage',
  aSdPct: 'airSpellDamage',
  fSdPct: 'fireSpellDamage', fSdRaw: 'rawFireSpellDamage',
  wSdPct: 'waterSpellDamage', wSdRaw: 'rawWaterSpellDamage',
}

const RAW_IDS = new Set([
  'sdRaw', 'mdRaw', 'mr', 'ms', 'ls', 'hprRaw', 'poison', 'jh',
  'spRaw1', 'spRaw2', 'spRaw3', 'spRaw4',
  'nDamRaw', 'str', 'dex', 'int', 'def', 'agi', 'hpBonus', 'atkTier',
  'maxMana', 'aDamRaw', 'tDamRaw', 'wDamRaw', 'fDamRaw',
  'nMdRaw', 'eMdRaw', 'tMdRaw', 'wMdRaw', 'fMdRaw',
  'eSdRaw', 'fSdRaw', 'wSdRaw',
])

// Wynntils gear type ID → ItemType
const WYNNTILS_GEAR_TYPE_TO_ITEM: Record<number, ItemType> = {
  0: 'spear', 1: 'wand', 2: 'dagger', 3: 'bow', 4: 'relik',
  5: 'ring', 6: 'bracelet', 7: 'necklace',
  8: 'helmet', 9: 'chestplate', 10: 'leggings', 11: 'boots',
}

// Wynntils gear type ID → CraftingType (uppercase)
const WYNNTILS_GEAR_TYPE_TO_CRAFT: Record<number, string> = {
  0: 'SPEAR', 1: 'WAND', 2: 'DAGGER', 3: 'BOW', 4: 'RELIK',
  5: 'RING', 6: 'BRACELET', 7: 'NECKLACE',
  8: 'HELMET', 9: 'CHESTPLATE', 10: 'LEGGINGS', 11: 'BOOTS',
}

/** Check if a string contains Wynntils SPUA-encoded data */
export function isWynntilsEncoded(text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0
    if (cp >= 0xF0000 && cp <= 0xFFFFD) return true
  }
  return false
}

/** Decode Wynntils SPUA characters to byte array */
function wynntilsToBytes(text: string): number[] {
  const bytes: number[] = []
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0
    if (cp >= 0xF0000 && cp <= 0xFFFFD) {
      const val = cp - 0xF0000
      bytes.push((val >> 8) & 0xFF)
      bytes.push(val & 0xFF)
    }
  }
  return bytes
}

/** Read a varint (LEB128 + zigzag) from bytes at position */
function readVarint(bytes: number[], pos: number): [number, number] {
  let result = 0
  let shift = 0
  let b: number
  do {
    b = bytes[pos++]
    result |= (b & 0x7F) << shift
    shift += 7
  } while (b & 0x80)
  return [(result >>> 1) ^ -(result & 1), pos]
}

export interface WynntilsDecodedItem {
  name: string
  itemType: ItemType | null
  craftType: string | null  // uppercase CraftingType
  level: number
  stats: { ingredKey: string; value: number }[]
  skillReqs: { str: number; dex: number; int: number; def: number; agi: number }
  powderSlots: number
  health: number
  defenses: { element: number; value: number }[]
  damages: { type: number; min: number; max: number }[]
  attackSpeedId: number
}

/** Full Wynntils item decoder — extracts all data from SPUA encoding */
export function decodeWynntilsEncoding(text: string): WynntilsDecodedItem | null {
  const bytes = wynntilsToBytes(text)
  if (bytes.length < 4) return null

  if (bytes[0] !== 0) return null // START block
  let pos = 2

  if (bytes[pos] !== 1) return null // TYPE block
  pos++
  const typeId = bytes[pos++]
  if (typeId !== 3 && typeId !== 4) return null // crafted gear/consumable only

  const result: WynntilsDecodedItem = {
    name: '', itemType: null, craftType: null, level: 0,
    stats: [], skillReqs: { str: 0, dex: 0, int: 0, def: 0, agi: 0 },
    powderSlots: 0, health: 0, defenses: [], damages: [], attackSpeedId: -1,
  }

  while (pos < bytes.length) {
    const blockId = bytes[pos++]
    if (blockId === 255) break

    if (blockId === 7) {
      // CUSTOM_GEAR_TYPE
      const gearId = bytes[pos++]
      result.itemType = WYNNTILS_GEAR_TYPE_TO_ITEM[gearId] ?? null
      result.craftType = WYNNTILS_GEAR_TYPE_TO_CRAFT[gearId] ?? null
    } else if (blockId === 8) {
      // DURABILITY
      pos++ // effect strength
      ;[, pos] = readVarint(bytes, pos) // max dura
      ;[, pos] = readVarint(bytes, pos) // cur dura
    } else if (blockId === 9) {
      // REQUIREMENTS
      result.level = bytes[pos++]
      pos++ // class type
      const reqCount = bytes[pos++]
      const reqKeys = ['str', 'dex', 'int', 'def', 'agi'] as const
      for (let r = 0; r < reqCount; r++) {
        const elem = bytes[pos++]
        let val: number
        ;[val, pos] = readVarint(bytes, pos)
        if (elem >= 0 && elem <= 4) result.skillReqs[reqKeys[elem]] = val
      }
    } else if (blockId === 2) {
      // NAME
      let name = ''
      while (pos < bytes.length && bytes[pos] !== 0) name += String.fromCharCode(bytes[pos++])
      pos++
      result.name = name
    } else if (blockId === 10) {
      // DAMAGE
      result.attackSpeedId = bytes[pos++]
      const dmgCount = bytes[pos++]
      for (let d = 0; d < dmgCount; d++) {
        const dmgType = bytes[pos++]
        let min: number, max: number
        ;[min, pos] = readVarint(bytes, pos)
        ;[max, pos] = readVarint(bytes, pos)
        result.damages.push({ type: dmgType, min, max })
      }
    } else if (blockId === 11) {
      // DEFENSE
      ;[result.health, pos] = readVarint(bytes, pos)
      const defCount = bytes[pos++]
      for (let d = 0; d < defCount; d++) {
        const elem = bytes[pos++]
        let val: number
        ;[val, pos] = readVarint(bytes, pos)
        result.defenses.push({ element: elem, value: val })
      }
    } else if (blockId === 12) {
      // CUSTOM_IDENTIFICATION_DATA
      const idCount = bytes[pos++]
      for (let i = 0; i < idCount; i++) {
        const statId = bytes[pos++]
        let maxVal: number
        ;[maxVal, pos] = readVarint(bytes, pos)
        const ingredKey = WYNNTILS_ID_TO_INGRED_KEY[statId]
        if (ingredKey) result.stats.push({ ingredKey, value: maxVal })
      }
    } else if (blockId === 4) {
      // POWDER
      result.powderSlots = bytes[pos++]
      const powderCount = bytes[pos++]
      pos += Math.ceil(powderCount * 5 / 8)
    } else {
      break // unknown block
    }
  }

  return result
}

/** Convert decoded Wynntils item to an Item for the builder */
export function wynntilsToItem(decoded: WynntilsDecodedItem): Item | null {
  if (!decoded.itemType) return null

  const isWeapon = ['spear', 'wand', 'dagger', 'bow', 'relik'].includes(decoded.itemType)
  const isAccessory = ['ring', 'bracelet', 'necklace'].includes(decoded.itemType)
  const category = isWeapon ? 'weapon' : isAccessory ? 'accessory' : 'armor'

  const attackSpeeds = ['super_fast', 'very_fast', 'fast', 'normal', 'slow', 'very_slow', 'super_slow'] as const

  // Build identifications from stats
  const identifications: Identification[] = []
  const skillBonuses: Record<string, number | undefined> = {}

  for (const { ingredKey, value } of decoded.stats) {
    const idName = INGRED_KEY_TO_ID_NAME[ingredKey]
    if (!idName) continue

    // Skill point stats go to skillBonuses, not identifications
    if (['str', 'dex', 'int', 'def', 'agi'].includes(ingredKey)) {
      const bonusKey = { str: 'strength', dex: 'dexterity', int: 'intelligence', def: 'defense', agi: 'agility' }[ingredKey]!
      skillBonuses[bonusKey] = value
      continue
    }

    identifications.push({
      name: idName,
      min: value, // crafted items: min = max for display
      max: value,
      raw: RAW_IDS.has(ingredKey),
    })
  }

  // Build damage from DAMAGE block
  const elemNames = ['earth', 'thunder', 'water', 'fire', 'air', 'neutral'] as const
  const damage: Record<string, { min: number; max: number }> = {}
  for (const d of decoded.damages) {
    const name = elemNames[d.type]
    if (name) damage[name] = { min: d.min, max: d.max }
  }

  return {
    name: decoded.name || 'Wynntils Crafted Item',
    type: decoded.itemType,
    category,
    rarity: 'crafted',
    level: decoded.level,
    levelRange: { min: decoded.level, max: decoded.level },
    skillReqs: {
      strength: decoded.skillReqs.str || undefined,
      dexterity: decoded.skillReqs.dex || undefined,
      intelligence: decoded.skillReqs.int || undefined,
      defense: decoded.skillReqs.def || undefined,
      agility: decoded.skillReqs.agi || undefined,
    },
    skillBonuses,
    identifications,
    powderSlots: decoded.powderSlots,
    id: -(Date.now() % 1000000), // negative ID to avoid collisions with real items
    isCrafted: true,
    health: decoded.health || undefined,
    damage: Object.keys(damage).length > 0 ? damage : undefined,
    attackSpeed: decoded.attackSpeedId >= 0 ? attackSpeeds[decoded.attackSpeedId] : undefined,
  }
}

/** Convenience: decode + convert in one step */
export function decodeWynntilsToItem(text: string): Item | null {
  const decoded = decodeWynntilsEncoding(text)
  if (!decoded) return null
  return wynntilsToItem(decoded)
}

/** For reverse search: extract stats + type + reqs */
export function decodeWynntilsForReverseSearch(text: string): {
  stats: { key: string; value: number }[]
  craftType: string | null
  skillReqs: { str: number; dex: number; int: number; def: number; agi: number }
} | null {
  const decoded = decodeWynntilsEncoding(text)
  if (!decoded) return null
  return {
    stats: decoded.stats.map(s => ({ key: s.ingredKey, value: s.value })),
    craftType: decoded.craftType,
    skillReqs: decoded.skillReqs,
  }
}
