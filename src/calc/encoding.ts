// Build encoding/decoding for URL sharing
// Supports our own format + WynnBuilder URL import

import { getItemCategory } from '../data/items'
import type { SkillPoints, ClassType, Element, Item, ItemType, AttackSpeed } from '../data/items'
import type { PowderAssignment } from '../store/buildStore'
import type { AbilityNode } from '../data/atree'
import type { CraftedSourceData } from '../data/crafting'
import type { DataSource } from '../store/dataStore'
import { getGameConstants } from '../data/powders'

export type { CraftedSourceData }

// ============================================================
// Our own Base64 encoding (for WynnExtras share URLs)
// ============================================================

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function encodeInt(value: number, length: number): string {
  let result = ''
  for (let i = length - 1; i >= 0; i--) {
    result += B64[Math.floor(value / Math.pow(64, i)) % 64]
  }
  return result
}

function decodeInt(str: string, offset: number, length: number): number {
  let result = 0
  for (let i = 0; i < length; i++) {
    result = result * 64 + B64.indexOf(str[offset + i])
  }
  return result
}

const CLASS_MAP: Record<ClassType, number> = {
  warrior: 0, archer: 1, mage: 2, assassin: 3, shaman: 4,
}
const CLASS_REVERSE: ClassType[] = ['warrior', 'archer', 'mage', 'assassin', 'shaman']

const ELEMENT_MAP: Record<Element, number> = {
  earth: 0, thunder: 1, water: 2, fire: 3, air: 4,
}
const ELEMENT_REVERSE: Element[] = ['earth', 'thunder', 'water', 'fire', 'air']

// Our own format uses 7 as max tiers to support beta T7 powders
// Production builds will never have tier 7 so encoding is backward-compatible
const OUR_MAX_TIERS = 7

function encodePowder(powder: PowderAssignment): number {
  return ELEMENT_MAP[powder.element] * OUR_MAX_TIERS + (powder.tier - 1)
}

function decodePowder(value: number): PowderAssignment {
  return {
    element: ELEMENT_REVERSE[Math.floor(value / OUR_MAX_TIERS)],
    tier: (value % OUR_MAX_TIERS) + 1,
  }
}

export interface EncodedBuild {
  version: number
  classType: ClassType
  level: number
  itemIds: (number | null)[] // 9 slots, null = empty
  powders: PowderAssignment[][] // 9 slots
  skillPoints: SkillPoints
}

export function encodeBuild(build: EncodedBuild): string {
  let encoded = ''
  encoded += encodeInt(build.version, 1)
  encoded += encodeInt(CLASS_MAP[build.classType], 1)
  encoded += encodeInt(build.level, 2)
  for (const id of build.itemIds) {
    encoded += encodeInt(id ?? 0, 3)
  }
  const skills: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']
  for (const skill of skills) {
    encoded += encodeInt(build.skillPoints[skill], 2)
  }
  for (const slotPowders of build.powders) {
    encoded += encodeInt(slotPowders.length, 1)
    for (const powder of slotPowders) {
      encoded += encodeInt(encodePowder(powder), 1)
    }
  }
  return encoded
}

export function decodeBuild(hash: string): EncodedBuild | null {
  try {
    let pos = 0
    const version = decodeInt(hash, pos, 1); pos += 1
    const classIdx = decodeInt(hash, pos, 1); pos += 1
    const level = decodeInt(hash, pos, 2); pos += 2
    const itemIds: (number | null)[] = []
    for (let i = 0; i < 9; i++) {
      const id = decodeInt(hash, pos, 3); pos += 3
      itemIds.push(id === 0 ? null : id)
    }
    const skills: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']
    const skillPoints: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
    for (const skill of skills) {
      skillPoints[skill] = decodeInt(hash, pos, 2); pos += 2
    }
    const powders: PowderAssignment[][] = []
    for (let i = 0; i < 9; i++) {
      const count = decodeInt(hash, pos, 1); pos += 1
      const slotPowders: PowderAssignment[] = []
      for (let j = 0; j < count; j++) {
        const pv = decodeInt(hash, pos, 1); pos += 1
        slotPowders.push(decodePowder(pv))
      }
      powders.push(slotPowders)
    }
    return {
      version,
      classType: CLASS_REVERSE[classIdx] || 'warrior',
      level,
      itemIds,
      powders,
      skillPoints,
    }
  } catch {
    return null
  }
}

// ============================================================
// WynnBuilder URL import decoder
// ============================================================

// WynnBuilder uses a custom Base64 alphabet
const WB_B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-'

// Build a lookup table for WynnBuilder Base64
const WB_B64_MAP: Record<string, number> = {}
for (let i = 0; i < WB_B64.length; i++) {
  WB_B64_MAP[WB_B64[i]] = i
}

function wbB64ToInt(str: string): number {
  let result = 0
  for (let i = 0; i < str.length; i++) {
    result = result * 64 + (WB_B64_MAP[str[i]] ?? 0)
  }
  return result
}

// Signed version of wbB64ToInt — matches WB Base64.toIntSigned
// Uses 2's complement: if MSB (bit 5) of first char is set, starts from -1.
function wbB64ToIntSigned(str: string): number {
  let result = 0
  if (str[0] && ((WB_B64_MAP[str[0]] ?? 0) & 0x20)) {
    result = -1
  }
  for (let i = 0; i < str.length; i++) {
    result = (result << 6) + (WB_B64_MAP[str[i]] ?? 0)
  }
  return result
}

// BitVector for WynnBuilder binary format (version 12+)
class BitVector {
  private data: number[] = []
  private length = 0

  static fromBase64(str: string): BitVector {
    const bv = new BitVector()
    // Each Base64 char = 6 bits, packed LSB first
    for (let i = 0; i < str.length; i++) {
      const val = WB_B64_MAP[str[i]] ?? 0
      for (let bit = 0; bit < 6; bit++) {
        bv.push((val >> bit) & 1)
      }
    }
    return bv
  }

  private push(bit: number) {
    const wordIdx = Math.floor(this.length / 32)
    const bitIdx = this.length % 32
    while (this.data.length <= wordIdx) this.data.push(0)
    if (bit) {
      this.data[wordIdx] |= (1 << bitIdx)
    }
    this.length++
  }

  slice(start: number, end: number): number {
    let result = 0
    for (let i = start; i < end && i < this.length; i++) {
      const wordIdx = Math.floor(i / 32)
      const bitIdx = i % 32
      if (this.data[wordIdx] & (1 << bitIdx)) {
        result |= (1 << (i - start))
      }
    }
    return result
  }

  get bitLength(): number {
    return this.length
  }
}

class BitCursor {
  private pos = 0
  private bv: BitVector
  constructor(bv: BitVector) { this.bv = bv }

  read(bits: number): number {
    const val = this.bv.slice(this.pos, this.pos + bits)
    this.pos += bits
    return val
  }

  get position(): number {
    return this.pos
  }

  get remaining(): number {
    return this.bv.bitLength - this.pos
  }
}

// WynnBuilder equipment slot order (different from ours!)
// helmet, chestplate, leggings, boots, ring1, ring2, bracelet, necklace, weapon
// Powderable indices: 0,1,2,3,8 (armor + weapon)
const WB_POWDERABLE = new Set([0, 1, 2, 3, 8])

// Map WynnBuilder slot order to our slot order
// WB: helmet(0), chestplate(1), leggings(2), boots(3), ring1(4), ring2(5), bracelet(6), necklace(7), weapon(8)
// Ours: helmet(0), chestplate(1), leggings(2), boots(3), weapon(4), ring1(5), ring2(6), bracelet(7), necklace(8)
function wbSlotToOurSlot(wbIndex: number): number {
  const map = [0, 1, 2, 3, 5, 6, 7, 8, 4] // WB index -> our index
  return map[wbIndex] ?? wbIndex
}

export interface WBRawAspect {
  id: number    // WynnBuilder aspect ID (matches ParsedAspect.id)
  tier: number  // 0-3
}

export interface WynnBuilderImportResult {
  itemIds: (number | null)[]            // 9 slots in OUR order, null = empty or crafted
  craftedSourceData: (CraftedSourceData | null)[]  // parallel to itemIds
  powders: PowderAssignment[][]         // 9 slots in OUR order
  skillPoints: SkillPoints
  level: number
  aspectIds: (WBRawAspect | null)[]     // up to 5 aspect slots (raw WB IDs)
  tomeIds: (number | null)[]            // 14 tome slots (raw WB IDs, 0 = empty)
  atreeBits?: number[]                  // raw DFS bits for ability tree (decoded separately, needs class)
  dataSource?: DataSource               // 'legacy' for pre-Fruma, 'production' for Fruma+
  detectedClassType?: ClassType         // class inferred from weapon type (including custom weapons)
}

// Encode a CraftedSourceData → WB binary → CR-[17chars] standalone hash
export function encodeCraftedWBHash(data: CraftedSourceData): string {
  const bw = new BitWriter()
  bw.write(0, 1)  // legacy flag = BINARY
  bw.write(2, 7)  // encoding version = 2 (CRAFTED_ENCODING_VERSION)
  for (const id of data.ingredientIds) bw.write(id, 12)
  bw.write(data.recipeId, 12)
  bw.write(data.materialTiers[0] - 1, 3)
  bw.write(data.materialTiers[1] - 1, 3)
  bw.write(data.attackSpeedIndex, 4)
  return 'CR-' + bw.toBase64()
}

// Decode a WB crafted hash (with or without 'CR-' prefix) → CraftedSourceData
export function decodeCraftedWBHash(hash: string): CraftedSourceData | null {
  try {
    const raw = hash.startsWith('CR-') ? hash.slice(3) : hash
    if (raw.length < 17) return null
    const bv = BitVector.fromBase64(raw.slice(0, 17))
    const cursor = new BitCursor(bv)
    cursor.read(1)  // legacy flag
    cursor.read(7)  // version
    const ingredientIds: number[] = []
    for (let i = 0; i < 6; i++) ingredientIds.push(cursor.read(12))
    const recipeId = cursor.read(12)
    const t0 = cursor.read(3) + 1
    const t1 = cursor.read(3) + 1
    const attackSpeedIndex = cursor.read(4)
    return {
      ingredientIds,
      recipeId,
      materialTiers: [t0, t1] as [number, number],
      attackSpeedIndex,
    }
  } catch {
    return null
  }
}

// Read a crafted item binary blob from the build stream (102 bits + padding to 6-bit alignment)
function readCraftedBits(cursor: BitCursor): CraftedSourceData {
  const startPos = cursor.position
  cursor.read(1)  // legacy flag
  cursor.read(7)  // version
  const ingredientIds: number[] = []
  for (let i = 0; i < 6; i++) ingredientIds.push(cursor.read(12))
  const recipeId = cursor.read(12)
  const t0 = cursor.read(3) + 1
  const t1 = cursor.read(3) + 1
  const attackSpeedIndex = cursor.read(4)  // last 4 bits (padding for non-weapons)
  // Skip padding to 6-bit alignment (WB pads crafted blobs to B64 boundary)
  const used = cursor.position - startPos
  const pad = (6 - (used % 6)) % 6
  if (pad > 0) cursor.read(pad)
  return { ingredientIds, recipeId, materialTiers: [t0, t1], attackSpeedIndex }
}

// Decode powders from binary stream (per item)
// powderTiers and powderIdBitLen come from the wynn version in the stream header
function decodePowdersBinary(cursor: BitCursor, powderTiers: number, powderIdBitLen: number): PowderAssignment[] {
  const powders: PowderAssignment[] = []

  // Guard: need at least powderIdBitLen bits for the first powder
  if (cursor.remaining < powderIdBitLen) return powders

  // First powder
  const firstId = cursor.read(powderIdBitLen)
  const element = Math.floor(firstId / powderTiers)
  const tier = (firstId % powderTiers) + 1
  powders.push({ element: ELEMENT_REVERSE[element], tier })

  // Subsequent powders — guard against truncated streams (cursor.read returns 0 forever
  // for out-of-bounds bits, so without this check we'd loop infinitely)
  while (cursor.remaining > 0) {
    const repeatOp = cursor.read(1)
    if (repeatOp === 0) {
      // REPEAT: same powder again
      powders.push({ ...powders[powders.length - 1] })
    } else {
      // NO_REPEAT
      const tierOp = cursor.read(1)
      if (tierOp === 0) {
        // REPEAT_TIER: same tier, different element
        const prev = powders[powders.length - 1]
        const prevElem = ELEMENT_REVERSE.indexOf(prev.element)
        const offset = cursor.read(2) // POWDER_WRAPPER_BITLEN
        const newElem = (prevElem + offset + 1) % 5
        powders.push({ element: ELEMENT_REVERSE[newElem], tier: prev.tier })
      } else {
        // CHANGE_POWDER
        const changeOp = cursor.read(1)
        if (changeOp === 0) {
          // NEW_POWDER
          const newId = cursor.read(powderIdBitLen)
          const elem = Math.floor(newId / powderTiers)
          const t = (newId % powderTiers) + 1
          powders.push({ element: ELEMENT_REVERSE[elem], tier: t })
        } else {
          // NEW_ITEM: stop
          break
        }
      }
    }
  }

  return powders
}

// Extract class from a WB custom item binary blob (CI-).
// Parses the variable-length entries looking for "type" (ci_save_order[5]) or "classReq" (ci_save_order[23]).
// Entries are encoded in ci_save_order index order, so type (5) appears early.
// Returns null if the type/class couldn't be extracted.
function extractClassFromCustomBits(bv: BitVector, startPos: number, endPos: number): ClassType | null {
  try {
    let pos = startPos
    // 1 bit legacy flag + 7 bits version + 1 bit fixedIDs flag = 9 bits header
    if (pos + 9 > endPos) return null
    const legacy = bv.slice(pos, pos + 1)
    if (legacy === 1) return null // legacy custom items use different format
    pos += 8 // skip legacy(1) + version(7)
    const fixedIDs = bv.slice(pos, pos + 1) === 0 // FIXED=0
    pos += 1

    const ID_IDX_BITS = 10
    const ID_LEN_BITS = 5
    const TEXT_LEN_BITS = 16
    const TYPE_IDX = 5     // ci_save_order index for "type"
    const CLASS_REQ_IDX = 23 // ci_save_order index for "classReq"
    // ci_save_order indices that are non-rolled strings (from WB non_rolled_strings)
    // Special 4-bit: tier(2), type(5), atkSpd(15), classReq(23)
    // Text encoding: name(0), lore(1), set(3), material(6), drop(7), quest(8),
    //   nDam(9)..eDam(14), nDam_(37)..eDam_(42), majorIds(43)
    const FOUR_BIT_INDICES = new Set([2, 5, 15, 23])
    const TEXT_INDICES = new Set([0, 1, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 37, 38, 39, 40, 41, 42, 43])
    // All indices >= 44 are rolled IDs
    const FIRST_ROLLED_IDX = 44

    // WB all_types: [Helmet(0)..Boots(3), Ring(4)..Necklace(6), Wand(7), Spear(8), Bow(9), Dagger(10), Relik(11), ...]
    const TYPE_TO_CLASS: Record<number, ClassType> = {
      7: 'mage', 8: 'warrior', 9: 'archer', 10: 'assassin', 11: 'shaman',
    }
    // WB classes: [Warrior(0), Assassin(1), Mage(2), Archer(3), Shaman(4)]
    const IDX_TO_CLASS: ClassType[] = ['warrior', 'assassin', 'mage', 'archer', 'shaman']

    while (pos + ID_IDX_BITS <= endPos) {
      const idx = bv.slice(pos, pos + ID_IDX_BITS)
      pos += ID_IDX_BITS

      if (idx === TYPE_IDX) {
        if (pos + 4 > endPos) return null
        return TYPE_TO_CLASS[bv.slice(pos, pos + 4)] ?? null
      }
      if (idx === CLASS_REQ_IDX) {
        if (pos + 4 > endPos) return null
        return IDX_TO_CLASS[bv.slice(pos, pos + 4)] ?? null
      }

      // Skip this entry to continue scanning
      if (idx >= FIRST_ROLLED_IDX) {
        // Rolled ID: 5-bit length, then (len+1) bits min, optionally (len+1) bits max
        if (pos + ID_LEN_BITS > endPos) return null
        const idLen = bv.slice(pos, pos + ID_LEN_BITS) + 1
        pos += ID_LEN_BITS + idLen
        if (!fixedIDs) pos += idLen
      } else if (FOUR_BIT_INDICES.has(idx)) {
        pos += 4
      } else if (TEXT_INDICES.has(idx)) {
        // Text: 16-bit char length + chars*6 bits
        if (pos + TEXT_LEN_BITS > endPos) return null
        const textLen = bv.slice(pos, pos + TEXT_LEN_BITS)
        pos += TEXT_LEN_BITS + textLen * 6
      } else {
        // Numeric non-rolled: 5-bit length + (len+1) bits value
        if (pos + ID_LEN_BITS > endPos) return null
        const idLen = bv.slice(pos, pos + ID_LEN_BITS) + 1
        pos += ID_LEN_BITS + idLen
      }
    }
  } catch { /* extraction failed */ }
  return null
}

// Decode binary format (version 12+)
// NEVER returns null — decodes as much as possible, uses safe defaults for anything it can't parse.
function decodeBinaryFormat(hash: string): WynnBuilderImportResult | null {
  // Partial result built up incrementally — each section is independently try/caught
  // so a failure in e.g. powders doesn't lose the items we already decoded.
  const wbItemIds: (number | null)[] = new Array(9).fill(null)
  const wbCraftedData: (CraftedSourceData | null)[] = new Array(9).fill(null)
  const wbPowders: PowderAssignment[][] = new Array(9).fill(null).map(() => [])
  const wbTomeIds: (number | null)[] = new Array(14).fill(null)
  const skillPoints: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
  let level = 106
  let detectedSource: DataSource | undefined
  let detectedClassType: ClassType | undefined
  const wbAspectIds: (WBRawAspect | null)[] = new Array(5).fill(null)
  const atreeBits: number[] = []

  let bv: BitVector
  let cursor: BitCursor
  try {
    bv = BitVector.fromBase64(hash)
    cursor = new BitCursor(bv)
  } catch {
    return null // Can't even parse the base64 — truly invalid hash, nothing to show
  }

  try {
    // Header
    cursor.read(6) // binary flag (should be >= 12)
    const wynnVersionId = cursor.read(10)
    // Known versions: 23 = pre-Fruma (legacy), 24+ = Fruma (production).
    // Unknown future versions (≥25) fall back to the highest known constants
    // so decoding still attempts a best-effort result rather than failing.
    const decSource: DataSource = wynnVersionId >= 24 ? 'production' : 'legacy'
    detectedSource = decSource
    const decConsts = getGameConstants(decSource)
    level = decConsts.maxLevel

    // Equipment: 9 slots
    for (let i = 0; i < 9; i++) {
      try {
        const kind = cursor.read(2) // EQUIPMENT_KIND
        if (kind === 0) {
          const encodedId = cursor.read(13) // ITEM_ID_BITLEN
          wbItemIds[i] = encodedId === 0 ? null : encodedId - 1
        } else if (kind === 1) {
          wbCraftedData[i] = readCraftedBits(cursor)
          wbItemIds[i] = null
        } else if (kind === 2) {
          const customLenChars = cursor.read(12)
          const customStartBit = cursor.position
          // For weapon slot (WB slot 8): extract class from custom item data
          if (i === 8) {
            detectedClassType = extractClassFromCustomBits(bv, customStartBit, customStartBit + customLenChars * 6) ?? undefined
          }
          // Skip the custom data (read in chunks to avoid overflow on large values)
          let remaining = customLenChars * 6
          while (remaining > 0) {
            const chunk = Math.min(remaining, 30)
            cursor.read(chunk)
            remaining -= chunk
          }
          wbItemIds[i] = null
        }

        if (WB_POWDERABLE.has(i)) {
          const hasPowders = cursor.read(1)
          if (hasPowders === 1) {
            wbPowders[i] = decodePowdersBinary(cursor, decConsts.powderTiers, decConsts.powderIdBitLen)
          }
        }
      } catch { break } // Stop reading more slots but keep what we have
    }

    // Tomes
    try {
      if (cursor.remaining > 0) {
        const hasTomes = cursor.read(1)
        if (hasTomes === 1) {
          for (let i = 0; i < 14; i++) {
            const used = cursor.read(1)
            if (used === 1) wbTomeIds[i] = cursor.read(8)
          }
        }
      }
    } catch { /* continue with defaults */ }

    // Skill points
    try {
      const skillKeys: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']
      if (cursor.remaining > 0) {
        const spFlag = cursor.read(1)
        if (spFlag === 0) {
          for (let i = 0; i < 5; i++) {
            const elemFlag = cursor.read(1)
            if (elemFlag === 1) {
              const raw = cursor.read(12)
              const sp = (raw << 20) >> 20
              if (skillKeys[i]) skillPoints[skillKeys[i]] = sp
            }
          }
        }
      }
    } catch { /* continue with defaults */ }

    // Level
    try {
      if (cursor.remaining > 0) {
        const levelFlag = cursor.read(1)
        if (levelFlag === 1) level = cursor.read(7)
      }
    } catch { /* continue with defaults */ }

    // Aspects
    try {
      if (cursor.remaining > 0) {
        const hasAspects = cursor.read(1)
        if (hasAspects === 1) {
          for (let i = 0; i < 5; i++) {
            const used = cursor.read(1)
            if (used === 1) {
              const id = cursor.read(5)
              const tier = cursor.read(2)
              wbAspectIds[i] = { id, tier }
            }
          }
        }
      }
    } catch { /* continue with defaults */ }

    // Ability tree: remaining bits
    try {
      while (cursor.remaining > 0) atreeBits.push(cursor.read(1))
    } catch { /* partial tree is fine */ }
  } catch {
    // Header or version detection failed — return what we have (mostly defaults)
  }

  // Remap from WB slot order to our slot order
  const itemIds: (number | null)[] = new Array(9).fill(null)
  const craftedSourceData: (CraftedSourceData | null)[] = new Array(9).fill(null)
  const powders: PowderAssignment[][] = new Array(9).fill(null).map(() => [])
  for (let wbI = 0; wbI < 9; wbI++) {
    const ourI = wbSlotToOurSlot(wbI)
    itemIds[ourI] = wbItemIds[wbI]
    craftedSourceData[ourI] = wbCraftedData[wbI]
    powders[ourI] = wbPowders[wbI]
  }

  return { itemIds, craftedSourceData, powders, skillPoints, level, aspectIds: wbAspectIds, tomeIds: wbTomeIds, atreeBits, dataSource: detectedSource, detectedClassType }
}

// Legacy powder section order → WB slot index
// Sections 0-4 map to: helmet(0), chestplate(1), leggings(2), boots(3), weapon(8)
const LEGACY_POWDER_WB_SLOTS = [0, 1, 2, 3, 8]

// Decode legacy format (version <= 11)
// NEVER returns null — decodes as much as possible, uses safe defaults for the rest.
// Matches WynnBuilder's decodeHashLegacy: items → SP → level → powders → tomes → aspects → atree
function decodeLegacyFormat(hash: string, isBeta?: boolean): WynnBuilderImportResult {
  const wbItemIds: (number | null)[] = new Array(9).fill(null)
  const wbCraftedData: (CraftedSourceData | null)[] = new Array(9).fill(null)
  const skillPoints: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
  let level = 106
  const wbPowders: PowderAssignment[][] = new Array(9).fill(null).map(() => [])
  const wbTomeIds: (number | null)[] = new Array(14).fill(null)
  const wbAspectIds: (WBRawAspect | null)[] = new Array(5).fill(null)
  const atreeBits: number[] = []

  try {
    const parts = hash.split('_')
    const version = parts.length >= 2 ? parseInt(parts[0], 10) : 0
    let data = parts.length >= 2 ? parts.slice(1).join('_') : hash

    // Items: version 5+ handles CR-/CI- prefixed items, older versions use 3 chars each
    try {
      if (version >= 5) {
        let startIdx = 0
        for (let i = 0; i < 9; i++) {
          if (data.slice(startIdx, startIdx + 3) === 'CR-') {
            // Crafted item: 20 chars total (CR- prefix + 17 char hash)
            try { wbCraftedData[i] = decodeCraftedFromLegacy() } catch { /* skip */ }
            wbItemIds[i] = null
            startIdx += 20
          } else if (data.slice(startIdx + 3, startIdx + 6) === 'CI-') {
            // Custom item: 3 char length prefix + CI- + actual data
            const len = wbB64ToInt(data.slice(startIdx, startIdx + 3))
            // Skip custom items — we don't support them
            wbItemIds[i] = null
            startIdx += 3 + len
          } else {
            const id = wbB64ToInt(data.substring(startIdx, startIdx + 3))
            wbItemIds[i] = id === 0 ? null : id - 1
            startIdx += 3
          }
        }
        data = data.slice(startIdx)
      } else {
        for (let i = 0; i < 9 && i * 3 + 3 <= data.length; i++) {
          const id = wbB64ToInt(data.substring(i * 3, i * 3 + 3))
          wbItemIds[i] = id === 0 ? null : id - 1
        }
        data = data.slice(27)
      }
    } catch { /* keep what we parsed */ }

    // Skill points + level (version 3+)
    const skillKeys: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']
    try {
      if (version >= 3 && data.length >= 12) {
        // SP: 5 × 2 chars, signed encoding
        for (let i = 0; i < 5; i++) {
          skillPoints[skillKeys[i]] = wbB64ToIntSigned(data.substring(i * 2, i * 2 + 2))
        }
        // Level: 2 chars (unsigned)
        level = wbB64ToInt(data.substring(10, 12))
        data = data.slice(12)
      }
    } catch { /* continue with defaults */ }

    // Powders: 5 sections (one per powderable slot), each with its own block count
    // Order: helmet, chestplate, leggings, boots, weapon (WB slots 0,1,2,3,8)
    try {
      for (let s = 0; s < 5 && data.length > 0; s++) {
        const numBlocks = wbB64ToInt(data.charAt(0))
        data = data.slice(1)
        const wbSlot = LEGACY_POWDER_WB_SLOTS[s]
        for (let b = 0; b < numBlocks && data.length >= 5; b++) {
          let blockVal = wbB64ToInt(data.substring(0, 5))
          data = data.slice(5)
          const tiersPerElem = isBeta ? 7 : 6
          for (let k = 0; k < 6 && blockVal !== 0; k++) {
            const pid = (blockVal & 0x1F) - 1
            blockVal >>>= 5
            if (pid < 0) continue
            const element = Math.floor(pid / tiersPerElem)
            const tier = (pid % tiersPerElem) + 1
            if (element < 5) {
              wbPowders[wbSlot].push({ element: ELEMENT_REVERSE[element], tier })
            }
          }
        }
      }
    } catch { /* continue with empty powders */ }

    // Tomes (version 6+)
    try {
      if (version >= 6 && data.length > 0) {
        if (version < 8) {
          // V6-7: 1 char per tome, 7 tomes
          const numTomes = Math.min(7, data.length)
          for (let i = 0; i < numTomes; i++) {
            const tomeId = wbB64ToInt(data.charAt(i))
            if (tomeId > 0) wbTomeIds[i] = tomeId
          }
          data = data.slice(numTomes)
        } else {
          // V8+: 2 chars per tome, variable count
          let numTomes = 7
          if (version >= 10) numTomes = 14
          else if (version >= 9) numTomes = 8
          const available = Math.min(numTomes, Math.floor(data.length / 2))
          for (let i = 0; i < available; i++) {
            const tomeId = wbB64ToInt(data.substring(i * 2, i * 2 + 2))
            if (tomeId > 0) wbTomeIds[i] = tomeId
          }
          data = data.slice(available * 2)
        }
      }
    } catch { /* continue without tomes */ }

    // Aspects (version 11+): 3 chars each × 5 aspects
    // Format: 2 chars aspect_id + 1 char aspect_tier
    try {
      const NUM_ASPECTS = 5
      if (version >= 11 && data.length >= NUM_ASPECTS * 3) {
        for (let i = 0; i < NUM_ASPECTS; i++) {
          const aspectId = wbB64ToInt(data.substring(i * 3, i * 3 + 2))
          const aspectTier = wbB64ToInt(data.substring(i * 3 + 2, i * 3 + 3))
          if (aspectId > 0) wbAspectIds[i] = { id: aspectId, tier: aspectTier }
        }
        data = data.slice(NUM_ASPECTS * 3)
      }
    } catch { /* continue without aspects */ }

    // Ability tree (version 7+): remaining data as Base64 → BitVector → DFS bits
    try {
      if (version >= 7 && data.length > 0) {
        // Convert remaining Base64 to bits (same as WB's BitVector constructor from string)
        for (let i = 0; i < data.length; i++) {
          const val = WB_B64_MAP[data[i]] ?? 0
          for (let bit = 0; bit < 6; bit++) {
            atreeBits.push((val >> bit) & 1)
          }
        }
      }
    } catch { /* partial tree is fine */ }
  } catch {
    // Outer catch — hash was barely parseable, return defaults with whatever items we got
  }

  // Remap from WB slot order to our slot order
  const itemIds: (number | null)[] = new Array(9).fill(null)
  const craftedSourceData: (CraftedSourceData | null)[] = new Array(9).fill(null)
  const powders: PowderAssignment[][] = new Array(9).fill(null).map(() => [])
  for (let wbI = 0; wbI < 9; wbI++) {
    const ourI = wbSlotToOurSlot(wbI)
    itemIds[ourI] = wbItemIds[wbI]
    craftedSourceData[ourI] = wbCraftedData[wbI]
    powders[ourI] = wbPowders[wbI]
  }

  return {
    itemIds,
    craftedSourceData,
    powders,
    skillPoints,
    level,
    aspectIds: wbAspectIds,
    tomeIds: wbTomeIds,
    atreeBits: atreeBits.length > 0 ? atreeBits : undefined,
    dataSource: isBeta ? 'production' : 'legacy',
  }
}

// Decode crafted item from legacy CR- hash (simplified — just extract the source data)
function decodeCraftedFromLegacy(): CraftedSourceData | null {
  // Legacy crafted items use a 17-char hash after "CR-"
  // Full reconstruction requires the recipe/ingredient databases
  // For now, return null — crafted items in legacy hashes are rare
  return null
}

// ============================================================
// WynnBuilder binary format ENCODER (for cross-compatibility)
// ============================================================

class BitWriter {
  private bits: number[] = []

  write(value: number, numBits: number): void {
    for (let i = 0; i < numBits; i++) {
      this.bits.push((value >> i) & 1)
    }
  }

  get bitCount(): number {
    return this.bits.length
  }

  toBase64(): string {
    // Pad to multiple of 6
    const padded = [...this.bits]
    while (padded.length % 6 !== 0) padded.push(0)
    let result = ''
    for (let i = 0; i < padded.length; i += 6) {
      let val = 0
      for (let j = 0; j < 6; j++) {
        val |= (padded[i + j] || 0) << j
      }
      result += WB_B64[val]
    }
    return result
  }
}

// Map our slot order to WB slot order
// Our: helmet(0), chestplate(1), leggings(2), boots(3), weapon(4), ring1(5), ring2(6), bracelet(7), necklace(8)
// WB:  helmet(0), chestplate(1), leggings(2), boots(3), ring1(4), ring2(5), bracelet(6), necklace(7), weapon(8)
const OUR_TO_WB_SLOT = [0, 1, 2, 3, 8, 4, 5, 6, 7]

// Write crafted item bits into BitWriter (102 bits, matches WB's crafted binary blob format)
function writeCraftedBits(bw: BitWriter, src: CraftedSourceData): void {
  const startBits = bw.bitCount
  bw.write(0, 1)  // legacy flag = BINARY
  bw.write(2, 7)  // encoding version = 2 (CRAFTED_ENCODING_VERSION)
  for (const id of src.ingredientIds) bw.write(id, 12)
  bw.write(src.recipeId, 12)
  bw.write(src.materialTiers[0] - 1, 3)
  bw.write(src.materialTiers[1] - 1, 3)
  bw.write(src.attackSpeedIndex, 4)
  // Pad to 6-bit alignment (WB pads each crafted blob to B64 boundary)
  const used = bw.bitCount - startBits
  const pad = (6 - (used % 6)) % 6
  if (pad > 0) bw.write(0, pad)
}

// ============================================================
// WynnBuilder Custom Item (CI-) Encoding
// ============================================================

// ci_save_order from WynnBuilder custom.js — DO NOT reorder or delete entries
const CI_SAVE_ORDER = [
  'name', 'lore', 'tier', 'set', 'slots', 'type',
  'material', 'drop', 'quest',
  'nDam', 'fDam', 'wDam', 'aDam', 'tDam', 'eDam',
  'atkSpd', 'hp',
  'fDef', 'wDef', 'aDef', 'tDef', 'eDef',
  'lvl', 'classReq',
  'strReq', 'dexReq', 'intReq', 'defReq', 'agiReq',
  'str', 'dex', 'int', 'agi', 'def', 'id',
  'skillpoints', 'reqs',
  'nDam_', 'fDam_', 'wDam_', 'aDam_', 'tDam_', 'eDam_',
  'majorIds', 'hprPct', 'mr',
  'sdPct', 'mdPct',
  'ls', 'ms', 'xpb', 'lb',
  'ref', 'thorns', 'expd', 'spd', 'atkTier', 'poison', 'hpBonus', 'spRegen', 'eSteal', 'hprRaw',
  'sdRaw', 'mdRaw',
  'fDamPct', 'wDamPct', 'aDamPct', 'tDamPct', 'eDamPct',
  'fDefPct', 'wDefPct', 'aDefPct', 'tDefPct', 'eDefPct',
  'spPct1', 'spRaw1', 'spPct2', 'spRaw2', 'spPct3', 'spRaw3', 'spPct4', 'spRaw4',
  'rSdRaw',
  'sprint', 'sprintReg', 'jh', 'lq', 'gXp', 'gSpd', 'durability', 'duration', 'charges', 'maxMana', 'critDamPct',
  'nSdRaw', 'eSdRaw', 'tSdRaw', 'wSdRaw', 'fSdRaw', 'aSdRaw',
  'rSdPct', 'nSdPct', 'eSdPct', 'tSdPct', 'wSdPct', 'fSdPct', 'aSdPct',
  'rMdRaw', 'nMdRaw', 'eMdRaw', 'tMdRaw', 'wMdRaw', 'fMdRaw', 'aMdRaw',
  'rMdPct', 'nMdPct', 'eMdPct', 'tMdPct', 'wMdPct', 'fMdPct', 'aMdPct',
  'damRaw', 'rDamRaw', 'nDamRaw', 'eDamRaw', 'tDamRaw', 'wDamRaw', 'fDamRaw', 'aDamRaw',
  'damPct', 'rDamPct', 'nDamPct',
  'healPct',
  'mainAttackRange', 'kb', 'weakenEnemy', 'slowEnemy',
  'rDefPct',
]

// First rolled ID index in ci_save_order
const CI_FIRST_ROLLED = 44

// WB all_types (case matters — capitalized first letter)
const CI_ALL_TYPES = [
  'Helmet', 'Chestplate', 'Leggings', 'Boots',
  'Ring', 'Bracelet', 'Necklace',
  'Wand', 'Spear', 'Bow', 'Dagger', 'Relik',
]

const CI_TIERS = ['Normal', 'Unique', 'Rare', 'Legendary', 'Fabled', 'Mythic', 'Set', 'Crafted']

const CI_ATK_SPEEDS = ['SUPER_SLOW', 'VERY_SLOW', 'SLOW', 'NORMAL', 'FAST', 'VERY_FAST', 'SUPER_FAST']

const CI_CLASSES = ['Warrior', 'Assassin', 'Mage', 'Archer', 'Shaman']

// Map our human-readable identification names → WB ci_save_order raw names
const ITEM_ID_TO_CI_RAW: Record<string, string> = {
  damageBonus: 'damPct', rawDamage: 'damRaw',
  earthDamage: 'eDamPct', thunderDamage: 'tDamPct', waterDamage: 'wDamPct',
  fireDamage: 'fDamPct', airDamage: 'aDamPct',
  earthDefence: 'eDefPct', thunderDefence: 'tDefPct', waterDefence: 'wDefPct',
  fireDefence: 'fDefPct', airDefence: 'aDefPct',
  spellDamage: 'sdPct', rawSpellDamage: 'sdRaw',
  mainAttackDamage: 'mdPct', rawMainAttackDamage: 'mdRaw',
  manaRegen: 'mr', manaSteal: 'ms', lifeSteal: 'ls',
  healthRegen: 'hprPct', rawHealthRegen: 'hprRaw',
  walkSpeed: 'spd', jumpHeight: 'jh',
  xpBonus: 'xpb', lootBonus: 'lb', lootQuality: 'lq',
  soulPointRegen: 'spRegen', emeraldStealing: 'eSteal',
  exploding: 'expd', poison: 'poison', thorns: 'thorns', reflection: 'ref',
  criticalDamageBonus: 'critDamPct', knockback: 'kb',
  weakenEnemy: 'weakenEnemy', slowEnemy: 'slowEnemy',
  healingBonus: 'healPct', healthBonus: 'hpBonus',
  spellCostPct1: 'spPct1', spellCostRaw1: 'spRaw1',
  spellCostPct2: 'spPct2', spellCostRaw2: 'spRaw2',
  spellCostPct3: 'spPct3', spellCostRaw3: 'spRaw3',
  spellCostPct4: 'spPct4', spellCostRaw4: 'spRaw4',
  sprint: 'sprint', sprintRegen: 'sprintReg',
  rawAttackSpeed: 'atkTier',
  rawNeutralDamage: 'nDamRaw',
  // Rainbow
  rainbowRawSpellDamage: 'rSdRaw', rainbowSpellDamage: 'rSdPct',
  rainbowRawMainAttackDamage: 'rMdRaw', rainbowMainAttackDamage: 'rMdPct',
  rainbowRawDamage: 'rDamRaw', rainbowDamage: 'rDamPct',
  rDefPct: 'rDefPct',
  // Element-specific Sd/Md (pass through untranslated from parser)
  nSdRaw: 'nSdRaw', eSdRaw: 'eSdRaw', tSdRaw: 'tSdRaw', wSdRaw: 'wSdRaw', fSdRaw: 'fSdRaw', aSdRaw: 'aSdRaw',
  nSdPct: 'nSdPct', eSdPct: 'eSdPct', tSdPct: 'tSdPct', wSdPct: 'wSdPct', fSdPct: 'fSdPct', aSdPct: 'aSdPct',
  nMdRaw: 'nMdRaw', eMdRaw: 'eMdRaw', tMdRaw: 'tMdRaw', wMdRaw: 'wMdRaw', fMdRaw: 'fMdRaw', aMdRaw: 'aMdRaw',
  nMdPct: 'nMdPct', eMdPct: 'eMdPct', tMdPct: 'tMdPct', wMdPct: 'wMdPct', fMdPct: 'fMdPct', aMdPct: 'aMdPct',
  nDamPct: 'nDamPct', eDamRaw: 'eDamRaw', tDamRaw: 'tDamRaw', wDamRaw: 'wDamRaw', fDamRaw: 'fDamRaw', aDamRaw: 'aDamRaw',
  // rawStrength/rawDexterity/etc. excluded — skill point bonuses handled separately via item.skillBonuses
}

// ItemType → CI all_types capitalized name
const ITEM_TYPE_TO_CI: Record<string, string> = {
  helmet: 'Helmet', chestplate: 'Chestplate', leggings: 'Leggings', boots: 'Boots',
  ring: 'Ring', bracelet: 'Bracelet', necklace: 'Necklace',
  wand: 'Wand', spear: 'Spear', bow: 'Bow', dagger: 'Dagger', relik: 'Relik',
}

// AttackSpeed → WB SUPER_SLOW format
const ATK_SPD_TO_CI: Record<string, string> = {
  super_slow: 'SUPER_SLOW', very_slow: 'VERY_SLOW', slow: 'SLOW',
  normal: 'NORMAL', fast: 'FAST', very_fast: 'VERY_FAST', super_fast: 'SUPER_FAST',
}

// ClassType → CI capitalized class name
const CLASS_TO_CI: Record<string, string> = {
  warrior: 'Warrior', assassin: 'Assassin', mage: 'Mage', archer: 'Archer', shaman: 'Shaman',
}

/**
 * Encode an Item as a WynnBuilder Custom Item (CI-) hash.
 * Uses version 2 binary format with fixedIDs = FIXED (crafted items have fixed values).
 * The resulting hash can be pasted into WynnBuilder's custom item importer.
 */
export function encodeCustomItemHash(item: Item): string {
  // Build statMap from Item
  const stats: Record<string, string | number> = {}

  // Name
  if (item.name) stats.name = item.name

  // Tier
  stats.tier = item.isCrafted ? 'Crafted' : (capitalize(item.rarity) || 'Normal')

  // Type
  const ciType = ITEM_TYPE_TO_CI[item.type]
  if (ciType) stats.type = ciType

  // Level
  if (item.level) stats.lvl = item.level

  // Attack speed (weapons only)
  if (item.attackSpeed) {
    const ciSpd = ATK_SPD_TO_CI[item.attackSpeed]
    if (ciSpd) stats.atkSpd = ciSpd
  }

  // Class requirement
  if (item.classReq) {
    const ciClass = CLASS_TO_CI[item.classReq]
    if (ciClass) stats.classReq = ciClass
  }

  // HP (armor)
  if (item.health) stats.hp = item.health

  // Defenses
  if (item.fireDefense) stats.fDef = item.fireDefense
  if (item.waterDefense) stats.wDef = item.waterDefense
  if (item.airDefense) stats.aDef = item.airDefense
  if (item.thunderDefense) stats.tDef = item.thunderDefense
  if (item.earthDefense) stats.eDef = item.earthDefense

  // Damage (weapon)
  if (item.damage) {
    const dmgStr = (d: { min: number; max: number } | undefined) => d ? `${d.min}-${d.max}` : '0-0'
    if (item.damage.neutral) stats.nDam = dmgStr(item.damage.neutral)
    if (item.damage.fire) stats.fDam = dmgStr(item.damage.fire)
    if (item.damage.water) stats.wDam = dmgStr(item.damage.water)
    if (item.damage.air) stats.aDam = dmgStr(item.damage.air)
    if (item.damage.thunder) stats.tDam = dmgStr(item.damage.thunder)
    if (item.damage.earth) stats.eDam = dmgStr(item.damage.earth)
  }

  // Skill requirements
  if (item.skillReqs.strength) stats.strReq = item.skillReqs.strength
  if (item.skillReqs.dexterity) stats.dexReq = item.skillReqs.dexterity
  if (item.skillReqs.intelligence) stats.intReq = item.skillReqs.intelligence
  if (item.skillReqs.defense) stats.defReq = item.skillReqs.defense
  if (item.skillReqs.agility) stats.agiReq = item.skillReqs.agility

  // Powder slots
  if (item.powderSlots) stats.slots = item.powderSlots

  // Rolled IDs (identifications) — use fixed values (min = max)
  const rolledIds: Record<string, number> = {}
  for (const id of item.identifications) {
    const rawName = ITEM_ID_TO_CI_RAW[id.name]
    if (rawName) {
      // For crafted items use max value as the fixed value
      rolledIds[rawName] = id.max
    }
  }

  // Skill bonuses — non-rolled numeric fields at ci_save_order indices 29-33
  if (item.skillBonuses.strength) stats.str = item.skillBonuses.strength
  if (item.skillBonuses.dexterity) stats.dex = item.skillBonuses.dexterity
  if (item.skillBonuses.intelligence) stats.int = item.skillBonuses.intelligence
  if (item.skillBonuses.defense) stats.def = item.skillBonuses.defense
  if (item.skillBonuses.agility) stats.agi = item.skillBonuses.agility

  // Build the binary vector
  const bw = new BitWriter()

  // Header: legacy(1) + version(7) + fixedIDs(1) = 9 bits
  bw.write(0, 1) // legacy = 0 (binary format)
  bw.write(2, 7) // version = 2
  bw.write(0, 1) // fixedIDs = FIXED (0) — crafted items have fixed values

  // Encode each field in ci_save_order
  for (let i = 0; i < CI_SAVE_ORDER.length; i++) {
    const key = CI_SAVE_ORDER[i]

    if (i >= CI_FIRST_ROLLED) {
      // Rolled ID
      const val = rolledIds[key]
      if (val === undefined || val === 0) continue

      bw.write(i, 10) // index
      const len = Math.max(1, Math.floor(Math.log2(Math.abs(val))) + 2)
      const clampedLen = Math.min(len, 32)
      const mask = clampedLen === 32 ? 0xFFFFFFFF : ((1 << clampedLen) - 1)
      bw.write(clampedLen - 1, 5) // length - 1
      bw.write(val & mask, clampedLen) // value (sign preserved via 2's complement masking)
      // No max roll needed since fixedIDs = FIXED
    } else {
      // Non-rolled field
      const val = stats[key]
      if (val === undefined || val === '' || val === 0) continue

      if (typeof val === 'string') {
        const damages = ['nDam', 'eDam', 'tDam', 'wDam', 'fDam', 'aDam']
        if (damages.includes(key) && val === '0-0') continue

        bw.write(i, 10) // index

        if (key === 'type') {
          bw.write(CI_ALL_TYPES.indexOf(val), 4)
        } else if (key === 'tier') {
          bw.write(CI_TIERS.indexOf(val), 4)
        } else if (key === 'atkSpd') {
          bw.write(CI_ATK_SPEEDS.indexOf(val), 4)
        } else if (key === 'classReq') {
          bw.write(CI_CLASSES.indexOf(val), 4)
        } else {
          // Text encoding via WB bootstring
          const encoded = encodeTextForCI(val)
          bw.write(encoded.length, 16) // char count
          for (const charVal of encoded) {
            bw.write(charVal, 6)
          }
        }
      } else if (typeof val === 'number' && val !== 0) {
        bw.write(i, 10) // index
        const len = Math.min(32, Math.floor(Math.log2(Math.abs(val))) + 2)
        const mask = len === 32 ? 0xFFFFFFFF : ((1 << len) - 1)
        bw.write(len - 1, 5) // length - 1
        bw.write(val & mask, len) // value
      }
    }
  }

  // Pad to 6-bit alignment
  const padBits = (6 - (bw.bitCount % 6)) % 6
  if (padBits > 0) bw.write(0, padBits)

  return 'CI-' + bw.toBase64()
}

// Bootstring encoder matching WynnBuilder's BootstringEncoder(0, 1, 52, 104, 700, 38, '-')
// Encodes text so WB's decodeCustom can reconstruct it correctly.
const BS_BASE = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const BS_B = BS_BASE.length // 62
const BS_TMIN = 1
const BS_TMAX = 52
const BS_INITIAL_BIAS = 104
const BS_DAMP = 700
const BS_SKEW = 38
const BS_DELIM = '-'

function bsThreshold(i: number, bias: number): number {
  return Math.max(BS_TMIN, Math.min(BS_TMAX, BS_B * (i + 1) - bias))
}

function bsAdaptBias(delta: number, length: number, firstIteration: boolean): number {
  delta = firstIteration ? Math.floor(delta / BS_DAMP) : delta >> 1
  delta = Math.floor(delta / length)
  let k = 0
  const thresh = ((BS_B - BS_TMIN) * BS_TMAX) >> 1
  while (delta > thresh) {
    delta = Math.floor(delta / (BS_B - BS_TMIN))
    k += BS_B
  }
  return k + Math.floor(((BS_B - BS_TMIN + 1) * delta) / (delta + BS_SKEW))
}

function bsEncodeVLI(value: number, bias: number): string {
  let enc = ''
  let i = 0
  for (;;) {
    const t = bsThreshold(i, bias)
    if (value < t) { enc += BS_BASE[value]; break }
    enc += BS_BASE[t + ((value - t) % (BS_B - t))]
    value = Math.floor((value - t) / (BS_B - t))
    i++
  }
  return enc
}

function isWBB64Char(ch: string): boolean {
  const cp = ch.codePointAt(0)!
  return (cp > 47 && cp < 58) || (cp > 96 && cp < 123) || (cp > 64 && cp < 91) || cp === 43 || cp === 45
}

function bootstringEncode(raw: string): string {
  const basicChars: string[] = []
  const nonBasicSet = new Set<number>()
  for (const ch of raw) {
    if (isWBB64Char(ch)) basicChars.push(ch)
    else nonBasicSet.add(ch.codePointAt(0)!)
  }
  const encodedCount0 = basicChars.length
  if (encodedCount0 > 0) basicChars.push(BS_DELIM)
  if (nonBasicSet.size === 0) return basicChars.join('')

  const nonBasic = [...nonBasicSet].sort((a, b) => a - b)
  let delta = 0, n = 0 /* BS_INITIAL_N */, bias = BS_INITIAL_BIAS, encodedCount = encodedCount0
  let firstIteration = true
  for (const codepoint of nonBasic) {
    delta += (codepoint - n) * (encodedCount + 1)
    n = codepoint
    for (const c of raw) {
      const cp = c.codePointAt(0)!
      if (cp < n || isWBB64Char(c)) delta++
      if (cp === n) {
        basicChars.push(bsEncodeVLI(delta, bias))
        encodedCount++
        bias = bsAdaptBias(delta, encodedCount, firstIteration)
        delta = 0
        firstIteration = false
      }
    }
    delta++
    n++
  }
  return basicChars.join('')
}

// Convert text to 6-bit values via bootstring encoding for BitWriter
function encodeTextForCI(text: string): number[] {
  const encoded = bootstringEncode(text)
  return [...encoded].map(ch => WB_B64_MAP[ch] ?? 0)
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// Collect powders element-wise (matching WB's collectPowders algorithm)
// Groups powders by element, preserving order of first appearance
function collectPowdersElementWise(powderList: PowderAssignment[], powderTiers: number): number[] {
  const chunks: number[][] = [[], [], [], [], []] // one per element slot in order of first appearance
  const elementOrder = [-1, -1, -1, -1, -1]       // elementIdx → order slot
  let currOrder = 0
  for (const powder of powderList) {
    const elemIdx = ELEMENT_REVERSE.indexOf(powder.element)
    const pid = elemIdx * powderTiers + (powder.tier - 1)
    if (elementOrder[elemIdx] < 0) {
      chunks[currOrder].push(pid)
      elementOrder[elemIdx] = currOrder
      currOrder++
    } else {
      chunks[elementOrder[elemIdx]].push(pid)
    }
  }
  // Flatten chunks in order
  const result: number[] = []
  for (const chunk of chunks) result.push(...chunk)
  return result
}

// True modulo (always non-negative)
function mod(v: number, m: number): number {
  return ((v % m) + m) % m
}

// Write powder list into BitWriter (WB binary powder encoding with REPEAT/REPEAT_TIER optimization)
function writePowderBits(bw: BitWriter, powderList: PowderAssignment[], powderTiers: number, powderIdBitLen: number): void {
  const NUM_ELEMENTS = 5

  if (powderList.length === 0) {
    bw.write(0, 1) // hasPowders=0
    return
  }
  bw.write(1, 1) // hasPowders=1

  // Collect element-wise (matching WB's collectPowders)
  const collected = collectPowdersElementWise(powderList, powderTiers)

  let i = 0
  let prevPid = -1

  while (i < collected.length) {
    const pid = collected[i]

    if (i === 0) {
      // First powder: write raw ID
      bw.write(pid, powderIdBitLen)
      prevPid = pid
      i++
    } else {
      if (pid === prevPid) {
        // REPEAT: 1 bit = 0
        bw.write(0, 1) // REPEAT
        i++
      } else if (pid % powderTiers === prevPid % powderTiers) {
        // Same tier, different element → REPEAT_TIER
        bw.write(1, 1) // NO_REPEAT
        bw.write(0, 1) // REPEAT_TIER
        const prevElem = Math.floor(prevPid / powderTiers)
        const newElem = Math.floor(pid / powderTiers)
        const elementWrap = mod(newElem - prevElem, NUM_ELEMENTS) - 1
        bw.write(elementWrap, 2) // POWDER_WRAPPER_BITLEN
        prevPid = pid
        i++
      } else {
        // Different powder entirely → NEW_POWDER
        bw.write(1, 1) // NO_REPEAT
        bw.write(1, 1) // CHANGE_POWDER
        bw.write(0, 1) // NEW_POWDER
        bw.write(pid, powderIdBitLen)
        prevPid = pid
        i++
      }
    }
  }

  // Terminate: NO_REPEAT(1) + CHANGE_POWDER(1) + NEW_ITEM(1)
  bw.write(1, 1)
  bw.write(1, 1)
  bw.write(1, 1)
}

export function encodeWynnBuilderHash(data: {
  itemIds: (number | null)[]
  craftedSources?: (CraftedSourceData | null)[]
  powders: PowderAssignment[][]
  skillPoints: SkillPoints
  level: number
  tomeIds?: (number | null)[]
  aspectIds?: (WBRawAspect | null)[]
  atreeBits?: number[]
  dataSource?: DataSource
}): string {
  // Remap from our slot order to WB slot order
  const wbItemIds: (number | null)[] = new Array(9).fill(null)
  const wbCraftedSources: (CraftedSourceData | null)[] = new Array(9).fill(null)
  const wbPowders: PowderAssignment[][] = new Array(9).fill(null).map(() => [])
  for (let ourI = 0; ourI < 9; ourI++) {
    const wbI = OUR_TO_WB_SLOT[ourI]
    wbItemIds[wbI] = data.itemIds[ourI]
    wbCraftedSources[wbI] = data.craftedSources?.[ourI] ?? null
    wbPowders[wbI] = data.powders[ourI] || []
  }

  const encConsts = getGameConstants(data.dataSource)
  const bw = new BitWriter()

  // Header: 6-bit version (12 = binary format indicator) + 10-bit wynn version
  bw.write(12, 6)
  bw.write(encConsts.wynnVersionId, 10)

  // Equipment: 9 slots in WB order
  for (let i = 0; i < 9; i++) {
    const craftedSrc = wbCraftedSources[i]
    if (craftedSrc) {
      // kind=1: CRAFTED (102-bit binary blob)
      bw.write(1, 2)
      writeCraftedBits(bw, craftedSrc)
    } else {
      // kind=0: NORMAL item
      bw.write(0, 2)
      bw.write(wbItemIds[i] === null ? 0 : wbItemIds[i]! + 1, 13)
    }

    // Powders only for powderable slots (armor + weapon)
    if (WB_POWDERABLE.has(i)) {
      writePowderBits(bw, wbPowders[i], encConsts.powderTiers, encConsts.powderIdBitLen)
    }
  }

  // Tomes: 1-bit hasTomes flag, then per slot: 1-bit used + 8-bit ID
  const tomeIds = data.tomeIds
  const hasTomes = tomeIds?.some(id => id !== null) ?? false
  bw.write(hasTomes ? 1 : 0, 1)
  if (hasTomes && tomeIds) {
    for (let i = 0; i < 14; i++) {
      const id = tomeIds[i] ?? null
      bw.write(id !== null ? 1 : 0, 1)
      if (id !== null) bw.write(id & 0xFF, 8)
    }
  }

  // Skill points: AUTOMATIC(1) when all zero, ASSIGNED(0) otherwise
  const skillKeys: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']
  const allZero = skillKeys.every(k => data.skillPoints[k] === 0)
  if (allZero) {
    bw.write(1, 1) // spFlag=1 (AUTOMATIC)
  } else {
    bw.write(0, 1) // spFlag=0 (ASSIGNED)
    for (const skill of skillKeys) {
      const sp = data.skillPoints[skill]
      if (sp === 0) {
        bw.write(0, 1) // elemFlag=0, no data
      } else {
        bw.write(1, 1) // elemFlag=1
        bw.write(sp & 0xFFF, 12) // 12-bit value
      }
    }
  }

  // Level: MAX(0) = version max, OTHER(1) = custom level
  const level = Math.max(1, Math.min(encConsts.maxLevel, data.level))
  if (level === encConsts.maxLevel) {
    bw.write(0, 1) // levelFlag=0 (MAX)
  } else {
    bw.write(1, 1) // levelFlag=1 (OTHER)
    bw.write(level, 7)
  }

  // Aspects: 1-bit hasAspects flag, then per slot: 1-bit used + 5-bit ID + 2-bit tier
  const aspectIds = data.aspectIds
  const hasAspects = aspectIds?.some(a => a !== null) ?? false
  bw.write(hasAspects ? 1 : 0, 1)
  if (hasAspects && aspectIds) {
    for (let i = 0; i < 5; i++) {
      const aspect = aspectIds[i] ?? null
      bw.write(aspect !== null ? 1 : 0, 1)
      if (aspect !== null) {
        bw.write(aspect.id & 0x1F, 5)   // 5-bit ID
        bw.write(aspect.tier & 0x3, 2)  // 2-bit tier
      }
    }
  }

  // Ability tree: write DFS-encoded bits directly
  if (data.atreeBits && data.atreeBits.length > 0) {
    for (const bit of data.atreeBits) {
      bw.write(bit, 1)
    }
  }

  return bw.toBase64()
}

// Encode active ability tree node IDs as WB DFS bits.
// Mirrors decodeWBAtreeBits in reverse: root is always active (not encoded),
// each child gets 1 bit (1=active+recurse, 0=inactive+skip subtree).
export function encodeWBAtreeBits(
  activeNodeIds: number[],
  classType: string,
  atreeData: Record<string, AbilityNode[]>,
): number[] {
  const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
  const nodes = atreeData[classKey]
  if (!nodes || nodes.length === 0 || activeNodeIds.length === 0) return []

  const activeSet = new Set(activeNodeIds)

  // Build children map: parentId → child nodes
  const childrenMap = new Map<number, AbilityNode[]>()
  for (const node of nodes) {
    if (!childrenMap.has(node.id)) childrenMap.set(node.id, [])
    for (const parentId of node.parents) {
      if (!childrenMap.has(parentId)) childrenMap.set(parentId, [])
      childrenMap.get(parentId)!.push(node)
    }
  }

  const root = nodes.find(n => n.parents.length === 0)
  if (!root) return []

  const bits: number[] = []

  function traverse(nodeId: number, visited: Set<number>) {
    for (const child of (childrenMap.get(nodeId) ?? [])) {
      if (visited.has(child.id)) continue
      visited.add(child.id)
      const isActive = activeSet.has(child.id)
      bits.push(isActive ? 1 : 0)
      if (isActive) traverse(child.id, visited)
      // inactive: don't recurse (skip subtree)
    }
  }

  traverse(root.id, new Set([root.id]))
  return bits
}

// Decode ability tree bits (from WynnBuilderImportResult.atreeBits) using DFS traversal.
// Matches WynnBuilder's decodeAtree algorithm: root is always active, each child
// node occupies 1 bit (1=active+recurse, 0=inactive+stop), visited nodes skipped.
export function decodeWBAtreeBits(
  bits: number[],
  classType: string,
  atreeData: Record<string, AbilityNode[]>,
): number[] {
  // Map lowercase class to capitalized key used in atree.json
  const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
  const nodes = atreeData[classKey]
  if (!nodes || nodes.length === 0 || bits.length === 0) return []

  // Build children map: parentId → child nodes ordered by their position in nodes array
  const childrenMap = new Map<number, AbilityNode[]>()
  for (const node of nodes) {
    if (!childrenMap.has(node.id)) childrenMap.set(node.id, [])
    for (const parentId of node.parents) {
      if (!childrenMap.has(parentId)) childrenMap.set(parentId, [])
      childrenMap.get(parentId)!.push(node)
    }
  }

  // Find root: the single node with no parents (WynnBuilder asserts exactly one exists)
  const root = nodes.find(n => n.parents.length === 0)
  if (!root) return []

  // DFS matching WynnBuilder's decodeAtree:
  // root is always active (not encoded in bits), children encoded as 1=active/0=inactive
  const activeIds: number[] = [root.id]
  let bitIndex = 0

  function traverse(nodeId: number, visited: Set<number>) {
    for (const child of (childrenMap.get(nodeId) ?? [])) {
      if (visited.has(child.id)) continue
      visited.add(child.id)
      if (bitIndex >= bits.length) return
      const bit = bits[bitIndex++]
      if (bit === 1) {
        activeIds.push(child.id)
        traverse(child.id, visited)
      }
      // bit=0: inactive, don't recurse (whole subtree treated as off)
    }
  }

  traverse(root.id, new Set([root.id]))
  return activeIds
}

// Main WynnBuilder import function
// isBeta: hint from URL detection — used for legacy format which can't self-detect data source
export function decodeWynnBuilderHash(hash: string, isBeta?: boolean): WynnBuilderImportResult | null {
  if (!hash || hash.length < 2) return null

  // Detect format: first char value > 11 = binary, <= 11 = legacy
  const firstCharVal = WB_B64_MAP[hash[0]] ?? 0
  if (firstCharVal > 11) {
    // Binary decoder returns null only for completely unparseable base64.
    // In that case, try legacy as a fallback — it always returns a result.
    return decodeBinaryFormat(hash) ?? decodeLegacyFormat(hash, isBeta)
  } else {
    return decodeLegacyFormat(hash, isBeta)
  }
}

// Extract hash from a WynnBuilder URL
// Returns { hash, isBeta } where isBeta indicates a beta WynnBuilder URL
export function extractWynnBuilderHash(input: string): { hash: string, isBeta: boolean, solverParams?: string } | null {
  // Accept WynnBuilder URLs (production, beta, alex-guha fork, solver pages)
  // Matches: wynnbuilder.github.io, wynnbuilder-beta.github.io,
  //          alex-guha.github.io/wynnbuilder-beta.github.io,
  //          hppeng-wynn.github.io/builder-beta/
  const wbMatch = input.match(/(?:wynnbuilder(?:-beta)?\.github\.io|alex-guha\.github\.io\/wynnbuilder-beta\.github\.io|hppeng-wynn\.github\.io)\/(?:(?:builder|solver)(?:-beta)?\/)?#(.+)/)
  if (wbMatch) {
    let hash = wbMatch[1]
    let solverParams: string | undefined
    // Split solver params suffix (WB solver URLs use '_' separator)
    const sepIdx = hash.indexOf('_')
    if (sepIdx >= 0) {
      solverParams = hash.substring(sepIdx + 1)
      hash = hash.substring(0, sepIdx)
    }
    const isBeta = /builder-beta|wynnbuilder-beta|alex-guha/.test(input)
    return { hash, isBeta, solverParams }
  }

  // Accept any URL with a # fragment (e.g. WynnExtras Builder URLs)
  const fragmentMatch = input.match(/https?:\/\/[^#]+#(.+)/)
  if (fragmentMatch) {
    let hash = fragmentMatch[1]
    let solverParams: string | undefined
    const sepIdx = hash.indexOf('_')
    if (sepIdx >= 0) {
      solverParams = hash.substring(sepIdx + 1)
      hash = hash.substring(0, sepIdx)
    }
    const isBeta = /\/beta\b|alex-guha/.test(input)
    return { hash, isBeta, solverParams }
  }

  // Accept raw hash starting with a WB Base64 char
  if (input.length > 10 && !input.includes(' ') && !input.includes('/')) {
    let hash = input
    let solverParams: string | undefined
    const sepIdx = hash.indexOf('_')
    if (sepIdx >= 0) {
      solverParams = hash.substring(sepIdx + 1)
      hash = hash.substring(0, sepIdx)
    }
    return { hash, isBeta: false, solverParams }
  }

  return null
}

// Lightweight check: peek at a hash to determine its data source
// without performing a full decode. Works for both WPB1 and WB binary hashes.
// Post-Fruma: v23 = legacy (pre-Fruma), v24+ = production (Fruma).
export function detectHashDataSource(hash: string): DataSource | undefined {
  if (hash.startsWith('WPB1:')) {
    try {
      const json = JSON.parse(wpbBase64Decode(hash.slice(5)))
      if (json.gv >= 24) return 'production'       // new Fruma-era build
      if (json.src === 'beta') return 'production'  // old beta build → now production
      if (json.src === 'legacy') return 'legacy'    // explicitly marked legacy
      return 'legacy'                               // old build without markers → pre-Fruma
    } catch { return undefined }
  }
  // WB binary: chars encode 6 bits each (LSB first via BitVector)
  // Bits 0-5: format flag (char 0), bits 6-15: wynnVersionId (chars 1-2)
  const firstCharVal = WB_B64_MAP[hash[0]] ?? 0
  if (firstCharVal <= 11 || hash.length < 3) return 'legacy' // legacy WB format (pre-binary)
  const c1 = WB_B64_MAP[hash[1]] ?? 0 // bits 6-11
  const c2 = WB_B64_MAP[hash[2]] ?? 0 // bits 12-17
  const wynnVersionId = c1 | ((c2 & 0xF) << 6) // 10-bit value from bits 6-15
  return wynnVersionId >= 24 ? 'production' : 'legacy'
}

// ============================================================
// WPB1 - Our own JSON-based format (supports crafted items)
// ============================================================

const SKILLS_ORDER: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']

interface WPBCraftedItem {
  n: string         // name
  t: string         // item type
  lv: number        // level
  lm?: number       // levelRange.min
  hp?: number       // health
  hb?: number       // healthBonus
  d?: Record<string, [number, number]>  // damage per element {neutral?, earth?, ...}: [min, max]
  spd?: string      // attackSpeed
  rq: [number, number, number, number, number]  // skillReqs [str, dex, int, def, agi]
  sb?: [number, number, number, number, number] // skillBonuses [str, dex, int, def, agi]
  id: Array<[string, number, number]>           // identifications [name, min, max]
  sl?: number       // powderSlots
  ed?: [number, number, number, number, number] // element defenses [earth, thunder, water, fire, air]
}

interface WPBCraftSource {
  r: number         // recipe ID
  i: number[]       // ingredient IDs (6)
  m: [number, number] // material tiers
  s: number         // attack speed index
}

interface WPBData {
  v: 1
  name: string
  level: number
  cls: string
  sp: [number, number, number, number, number]
  items: Array<{ id: number } | { c: WPBCraftedItem } | { cs: WPBCraftSource } | { custom: true } | { crafted: true } | null>
  pw: Array<Array<[number, number]>>
  asp: Array<string | null>
  aspt?: number[]              // aspect tiers (parallel to asp)
  tm?: Array<string | null>  // 14 tome slot names (omitted if all null)
  abn?: number[]             // active ability tree node IDs (omitted if empty)
  src?: 'beta' | 'legacy'     // data source marker (legacy pre-Fruma hashes; 'beta' from old builds, treated as production)
  gv?: number                  // game version (24 = Fruma). Absent in pre-Fruma builds.
}

function wpbBase64Encode(str: string): string {
  const bytes = new TextEncoder().encode(str)
  const binaryStr = Array.from(bytes).map(b => String.fromCharCode(b)).join('')
  return btoa(binaryStr)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function wpbBase64Decode(str: string): string {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64 + '==='.slice(0, (4 - b64.length % 4) % 4)
  const binaryStr = atob(padded)
  const bytes = new Uint8Array(binaryStr.length)
  for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

export interface WPBDecodeResult {
  buildName: string
  classType: ClassType
  level: number
  itemIds: (number | null)[]       // null for crafted or empty
  craftedItems: (Item | null)[]    // reconstructed Item for crafted slots, null otherwise
  craftedSourceData: (CraftedSourceData | null)[]  // compact craft source for reconstruction (from cs entries)
  powders: PowderAssignment[][]
  skillPoints: SkillPoints
  aspects: (string | null)[]
  aspectTiers: number[]            // parallel to aspects (tier per slot, 0 = unset)
  tomes?: (string | null)[]        // 14 tome slot names (undefined = not present in URL)
  activeAbilityNodes?: number[]    // active ability tree node IDs
  dataSource?: DataSource          // 'legacy' for pre-Fruma builds, 'production' or undefined for Fruma+
}

export function encodeWPBHash(data: {
  buildName: string
  classType: ClassType
  level: number
  items: (Item | null)[]       // 9 slots in our order
  powders: PowderAssignment[][] // 9 slots in our order
  skillPoints: SkillPoints
  aspects: (string | null)[]
  aspectTiers?: number[]           // parallel to aspects (tier per slot)
  tomes?: (string | null)[]        // 14 tome slot names
  activeAbilityNodes?: number[]    // active ability tree node IDs
  dataSource?: DataSource          // data source for the build
}): string {
  const wpbData: WPBData = {
    v: 1,
    name: data.buildName,
    level: data.level,
    cls: data.classType,
    sp: SKILLS_ORDER.map(s => data.skillPoints[s]) as [number, number, number, number, number],
    items: data.items.map(item => {
      if (!item) return null
      if (item.isCrafted) {
        // Prefer compact craft source (recipe + ingredient IDs) over full stat blob
        if (item.craftSourceData) {
          return { cs: {
            r: item.craftSourceData.recipeId,
            i: item.craftSourceData.ingredientIds,
            m: item.craftSourceData.materialTiers,
            s: item.craftSourceData.attackSpeedIndex,
          } }
        }
        const c: WPBCraftedItem = {
          n: item.name,
          t: item.type,
          lv: item.level,
          rq: SKILLS_ORDER.map(s => item.skillReqs[s] ?? 0) as [number, number, number, number, number],
          id: item.identifications.map(ident => [ident.name, ident.min, ident.max] as [string, number, number]),
        }
        if (item.levelRange) c.lm = item.levelRange.min
        if (item.health) c.hp = item.health
        if (item.healthBonus) c.hb = item.healthBonus
        if (item.damage && Object.keys(item.damage).length > 0) {
          c.d = {}
          for (const [elem, dmg] of Object.entries(item.damage)) {
            if (dmg) c.d[elem] = [dmg.min, dmg.max]
          }
        }
        if (item.attackSpeed) c.spd = item.attackSpeed
        const sb = SKILLS_ORDER.map(s => item.skillBonuses[s] ?? 0) as [number, number, number, number, number]
        if (sb.some(v => v !== 0)) c.sb = sb
        if (item.powderSlots) c.sl = item.powderSlots
        const ed = [
          item.earthDefense ?? 0, item.thunderDefense ?? 0,
          item.waterDefense ?? 0, item.fireDefense ?? 0, item.airDefense ?? 0,
        ] as [number, number, number, number, number]
        if (ed.some(v => v !== 0)) c.ed = ed
        return { c }
      }
      return { id: item.id }
    }),
    pw: data.powders.map(slotPw =>
      slotPw.map(p => [ELEMENT_MAP[p.element], p.tier] as [number, number])
    ),
    asp: data.aspects,
  }
  if (data.aspectTiers?.some(t => t > 0)) wpbData.aspt = data.aspectTiers
  if (data.tomes?.some(t => t !== null)) wpbData.tm = data.tomes
  if (data.activeAbilityNodes?.length) wpbData.abn = data.activeAbilityNodes
  if (data.dataSource === 'legacy') {
    wpbData.src = 'legacy'
  } else {
    wpbData.gv = 24 // stamp Fruma-era builds with game version
  }
  return 'WPB1:' + wpbBase64Encode(JSON.stringify(wpbData))
}

/** Compress a WPB1 hash to WPB2 (deflate-raw + base64url). Returns WPB1 as fallback if compression fails. */
export async function compressWPBHash(wpb1: string): Promise<string> {
  if (!wpb1.startsWith('WPB1:')) return wpb1
  try {
    const json = wpbBase64Decode(wpb1.slice(5))
    const bytes = new TextEncoder().encode(json)
    const cs = new CompressionStream('deflate-raw')
    const writer = cs.writable.getWriter()
    writer.write(bytes)
    writer.close()
    const reader = cs.readable.getReader()
    const chunks: Uint8Array[] = []
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
    }
    const totalLen = chunks.reduce((s, c) => s + c.length, 0)
    const compressed = new Uint8Array(totalLen)
    let offset = 0
    for (const chunk of chunks) { compressed.set(chunk, offset); offset += chunk.length }
    // base64url encoding (no padding)
    let b64 = ''
    const binStr = Array.from(compressed, b => String.fromCharCode(b)).join('')
    b64 = btoa(binStr).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    return 'WPB2:' + b64
  } catch {
    return wpb1
  }
}

// NEVER returns null for a valid WPB1: prefix — decodes as much as possible,
// uses safe defaults for anything it can't parse.
/** Decompress a WPB2 deflate-raw base64 payload to JSON string */
async function wpb2Decompress(b64: string): Promise<string> {
  const raw = b64.replace(/-/g, '+').replace(/_/g, '/')
  const padded = raw + '==='.slice(0, (4 - raw.length % 4) % 4)
  const binaryStr = atob(padded)
  const bytes = new Uint8Array(binaryStr.length)
  for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i)
  const ds = new DecompressionStream('deflate-raw')
  const writer = ds.writable.getWriter()
  writer.write(bytes)
  writer.close()
  const reader = ds.readable.getReader()
  const chunks: Uint8Array[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
  }
  const totalLen = chunks.reduce((s, c) => s + c.length, 0)
  const result = new Uint8Array(totalLen)
  let offset = 0
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length }
  return new TextDecoder().decode(result)
}

/** Async version that handles both WPB1 (uncompressed) and WPB2 (deflate-compressed) */
export async function decodeWPBHashAsync(hash: string): Promise<WPBDecodeResult | null> {
  if (hash.startsWith('WPB2:')) {
    try {
      const json = await wpb2Decompress(hash.slice(5))
      // Parse as WPB1 format (same JSON structure, just compressed)
      return decodeWPBHashFromJson(json)
    } catch (e) {
      if (import.meta.env.DEV) console.error('[WPB2] Decompression failed:', e)
      return null
    }
  }
  return decodeWPBHash(hash)
}

/** Parse WPBData JSON string into WPBDecodeResult */
function decodeWPBHashFromJson(json: string): WPBDecodeResult {
  const wpbData = JSON.parse(json) as WPBData
  return decodeWPBDataToResult(wpbData)
}

export function decodeWPBHash(hash: string): WPBDecodeResult | null {
  if (!hash.startsWith('WPB1:')) return null

  try {
    const json = wpbBase64Decode(hash.slice(5))
    const wpbData = JSON.parse(json) as WPBData
    return decodeWPBDataToResult(wpbData)
  } catch {
    return null
  }
}

function decodeWPBDataToResult(wpbData: WPBData): WPBDecodeResult {
  // Defaults — returned even if JSON parsing completely fails
  let buildName = 'My Build'
  let classType: ClassType = 'warrior'
  let level = 121
  const skillPoints: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
  const itemIds: (number | null)[] = []
  const craftedItems: (Item | null)[] = []
  const craftedSourceData: (CraftedSourceData | null)[] = []
  let powders: PowderAssignment[][] = []
  let aspects: (string | null)[] = []
  let aspectTiers: number[] = []
  let tomes: (string | null)[] | undefined
  let activeAbilityNodes: number[] | undefined
  let dataSource: DataSource | undefined

  try {
    buildName = wpbData.name || 'My Build'
    classType = (wpbData.cls as ClassType) || 'warrior'
    level = wpbData.level || 121

    try {
      skillPoints.strength = wpbData.sp[0] ?? 0
      skillPoints.dexterity = wpbData.sp[1] ?? 0
      skillPoints.intelligence = wpbData.sp[2] ?? 0
      skillPoints.defense = wpbData.sp[3] ?? 0
      skillPoints.agility = wpbData.sp[4] ?? 0
    } catch { /* keep zero defaults */ }

    try {
      for (const itemData of (wpbData.items || [])) {
        if (!itemData) {
          itemIds.push(null)
          craftedItems.push(null)
          craftedSourceData.push(null)
        } else if ('id' in itemData) {
          itemIds.push(itemData.id)
          craftedItems.push(null)
          craftedSourceData.push(null)
        } else if ('cs' in itemData && itemData.cs) {
          // Compact craft source — reconstruct later in BuildShareBar with recipe/ingredient data
          const cs = itemData.cs as WPBCraftSource
          itemIds.push(null)
          craftedItems.push(null)
          craftedSourceData.push({
            ingredientIds: cs.i,
            recipeId: cs.r,
            materialTiers: cs.m,
            attackSpeedIndex: cs.s,
          })
        } else if ('c' in itemData && itemData.c) {
          const c = itemData.c
          const craftedItem: Item = {
            name: c.n,
            type: c.t as ItemType,
            category: getItemCategory(c.t as ItemType),
            rarity: 'crafted',
            level: c.lv,
            levelRange: c.lm !== undefined ? { min: c.lm, max: c.lv } : undefined,
            health: c.hp,
            healthBonus: c.hb,
            damage: c.d
              ? Object.fromEntries(Object.entries(c.d).map(([k, v]) => [k, { min: v[0], max: v[1] }]))
              : undefined,
            attackSpeed: c.spd as AttackSpeed | undefined,
            skillReqs: Object.fromEntries(SKILLS_ORDER.map((s, i) => [s, c.rq[i] ?? 0])),
            skillBonuses: c.sb ? Object.fromEntries(SKILLS_ORDER.map((s, i) => [s, c.sb![i] ?? 0])) : {},
            identifications: c.id.map(([name, min, max]) => ({ name, min, max })),
            powderSlots: c.sl ?? 0,
            earthDefense: c.ed?.[0],
            thunderDefense: c.ed?.[1],
            waterDefense: c.ed?.[2],
            fireDefense: c.ed?.[3],
            airDefense: c.ed?.[4],
            id: -1,
            isCrafted: true,
          }
          itemIds.push(null)
          craftedItems.push(craftedItem)
          craftedSourceData.push(null)
        } else if ('custom' in itemData || 'crafted' in itemData) {
          // Custom/crafted item from mod: {custom: true, name, type, level, identifications: {stat: value}, damages: {element: [min,max]}, defences: {element: value}, ...}
          const raw = itemData as Record<string, unknown>
          const idObj = (raw.identifications ?? {}) as Record<string, number>
          const defObj = (raw.defences ?? {}) as Record<string, number>
          const dmgObj = (raw.damages ?? {}) as Record<string, [number, number]>
          const craftedItem: Item = {
            name: (raw.name as string) || '',
            type: (raw.type as string as ItemType) || 'helmet',
            category: getItemCategory((raw.type as string as ItemType) || 'helmet'),
            rarity: 'crafted',
            level: (raw.level as number) || 1,
            health: raw.health as number | undefined,
            healthBonus: raw.healthBonus as number | undefined,
            damage: Object.keys(dmgObj).length > 0
              ? Object.fromEntries(Object.entries(dmgObj).map(([k, v]) => [k, { min: v[0], max: v[1] }]))
              : undefined,
            attackSpeed: raw.attackSpeed as AttackSpeed | undefined,
            earthDefense: defObj.earth,
            thunderDefense: defObj.thunder,
            waterDefense: defObj.water,
            fireDefense: defObj.fire,
            airDefense: defObj.air,
            skillReqs: {},
            skillBonuses: {},
            identifications: Object.entries(idObj).map(([name, value]) => ({ name, min: value, max: value })),
            powderSlots: (raw.powderSlots as number) ?? 0,
            id: -1,
            isCrafted: true,
          }
          itemIds.push(null)
          craftedItems.push(craftedItem)
          craftedSourceData.push(null)
        } else {
          itemIds.push(null)
          craftedItems.push(null)
          craftedSourceData.push(null)
        }
      }
    } catch { /* keep whatever items we parsed */ }

    try {
      powders = (wpbData.pw || []).map(slotPw =>
        slotPw.map(([elemIdx, tier]) => ({
          element: ELEMENT_REVERSE[elemIdx],
          tier,
        }))
      )
    } catch { /* keep empty powders */ }

    // Extract embedded powders from custom/crafted item format
    // (e.g. {custom: true, powders: ["WATER","WATER","WATER"]})
    try {
      const ELEM_NAME_MAP: Record<string, Element> = {
        EARTH: 'earth', THUNDER: 'thunder', WATER: 'water', FIRE: 'fire', AIR: 'air',
        earth: 'earth', thunder: 'thunder', water: 'water', fire: 'fire', air: 'air',
      }
      for (let i = 0; i < (wpbData.items || []).length && i < 9; i++) {
        const raw = wpbData.items[i] as Record<string, unknown> | null
        if (!raw || (!('custom' in raw) && !('crafted' in raw)) || !Array.isArray(raw.powders)) continue
        if (powders[i] && powders[i].length > 0) continue // already set from pw
        powders[i] = (raw.powders as string[]).map(name => ({
          element: ELEM_NAME_MAP[name] || 'earth',
          tier: 6, // assume T6 if not specified
        }))
      }
    } catch { /* ignore */ }

    aspects = wpbData.asp || []
    aspectTiers = wpbData.aspt || []
    tomes = wpbData.tm
    activeAbilityNodes = wpbData.abn
    // Post-Fruma data source detection:
    if (wpbData.gv && wpbData.gv >= 24) {
      dataSource = 'production'
    } else if (wpbData.src === 'beta') {
      dataSource = 'production'  // old beta builds are now production
    } else if (wpbData.src === 'legacy') {
      dataSource = 'legacy'
    } else {
      dataSource = 'legacy'      // old builds without markers are pre-Fruma
    }
  } catch {
    // field parsing failed — return whatever we got
  }

  // Normalize arrays to exact expected lengths (pad short, truncate long)
  while (itemIds.length < 9) { itemIds.push(null); craftedItems.push(null); craftedSourceData.push(null) }
  while (powders.length < 9) powders.push([])
  while (aspects.length < 5) aspects.push(null)
  while (aspectTiers.length < 5) aspectTiers.push(0)
  itemIds.length = 9; craftedItems.length = 9; craftedSourceData.length = 9; powders.length = 9
  aspects.length = 5; aspectTiers.length = 5

  return {
    buildName,
    classType,
    level,
    itemIds,
    craftedItems,
    craftedSourceData,
    powders,
    skillPoints,
    aspects,
    aspectTiers,
    tomes,
    activeAbilityNodes,
    dataSource,
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SOLVER URL ENCODING / DECODING
// Ported from WynnBuilder Beta: js/core/build_encode.js (encodeSolverParams)
// and js/core/build_decode.js (decodeSolverParams)
// ═══════════════════════════════════════════════════════════════════════════

export const SOLVER_HASH_SEP = '_'

// ── Restriction stats index list (must match reference RESTRICTION_STATS) ──
// The index in this array is the `stat_index` encoded in the binary URL.
const RESTRICTION_STAT_KEYS = [
  'ehp', 'ehp_no_agi', 'ehpr', 'hpr', 'total_hp',
  'hprRaw', 'hprPct', 'healPct', 'ls',
  'mr', 'ms',
  'str', 'dex', 'int', 'def', 'agi',
  'sdRaw', 'sdPct', 'mdRaw', 'mdPct', 'damRaw', 'damPct', 'critDamPct',
  'nDamPct', 'nDamRaw', 'nSdPct', 'nSdRaw', 'nMdPct', 'nMdRaw',
  'eDamPct', 'tDamPct', 'wDamPct', 'fDamPct', 'aDamPct',
  'eDamRaw', 'tDamRaw', 'wDamRaw', 'fDamRaw', 'aDamRaw',
  'eSdPct', 'tSdPct', 'wSdPct', 'fSdPct', 'aSdPct',
  'eSdRaw', 'tSdRaw', 'wSdRaw', 'fSdRaw', 'aSdRaw',
  'eMdPct', 'tMdPct', 'wMdPct', 'fMdPct', 'aMdPct',
  'eMdRaw', 'tMdRaw', 'wMdRaw', 'fMdRaw', 'aMdRaw',
  'rDamPct', 'rDamRaw', 'rSdRaw', 'rSdPct', 'rMdPct', 'rMdRaw',
  'spRaw1', 'spRaw2', 'spRaw3', 'spRaw4',
  'spPct1', 'spPct2', 'spPct3', 'spPct4',
  'spd', 'atkTier', 'mainAttackRange',
  'poison', 'thorns', 'expd', 'ref', 'spRegen', 'eSteal',
  'sprint', 'sprintReg', 'jh', 'kb', 'weakenEnemy', 'slowEnemy',
  'lb', 'lq', 'xpb', 'gXp', 'gSpd',
  'finalSpellCost1', 'finalSpellCost2', 'finalSpellCost3', 'finalSpellCost4',
  'maxMana',
]

const RESTR_VALUE_BITS = [6, 8, 16, 26]
const RESTR_VALUE_SIGNED = [false, true, true, true]
const TIMING_BITS = [3, 5, 6, 10]
const TIMING_DIVISOR = [20, 1, 20, 100]

const SOLVER_DEFAULTS = {
  roll_groups: { damage: 85, mana: 100, healing: 85, misc: 85 },
  sfree: 0,
  dir_enabled: 0x1F,
  lvl_min: 1,
  nomaj: false,
  gtome: 0,
  dtime: false,
  mana_disabled: false,
}

// Default max level — callers should use getGameConstants(source).maxLevel when available
const MAX_PLAYER_LEVEL = 121

// ── Helper: size class selection ──

function restrSizeClass(value: number): number {
  if (value >= 0 && value <= 63) return 0
  if (value >= -127 && value <= 127) return 1
  if (value >= -32767 && value <= 32767) return 2
  return 3
}

function timingSizeClass(seconds: number): number {
  const v20 = Math.round(seconds * 20)
  if (v20 >= 0 && v20 <= 7) return 0
  const vi = Math.round(seconds)
  if (vi >= 0 && vi <= 31) return 1
  if (v20 >= 0 && v20 <= 63) return 2
  return 3
}

function decodeSigned(cursor: BitCursor, bits: number): number {
  const raw = cursor.read(bits)
  const signBit = 1 << (bits - 1)
  if (raw & signBit) return raw - (1 << bits)
  return raw
}

function encodeSigned(bw: BitWriter, value: number, bits: number): void {
  const mask = (1 << bits) - 1
  bw.write(value & mask, bits)
}

function encodeTiming(bw: BitWriter, seconds: number, sc: number): void {
  const div = TIMING_DIVISOR[sc]
  const bits = TIMING_BITS[sc]
  const raw = Math.min((1 << bits) - 1, Math.max(0, Math.round(seconds * div)))
  bw.write(raw, bits)
}

function decodeTiming(cursor: BitCursor, sc: number): number {
  const raw = cursor.read(TIMING_BITS[sc])
  return raw / TIMING_DIVISOR[sc]
}

// ── Decoded solver params interface ──

export interface DecodedSolverParams {
  rollGroups: { damage: number; mana: number; healing: number; misc: number }
  sfree: number
  dirEnabled: number  // 5-bit bitmask: bit0=str, bit1=dex, bit2=int, bit3=def, bit4=agi
  lvlMin: number
  lvlMax: number
  nomaj: boolean
  gtome: number  // 0=off, 1=standard, 2=rainbow
  dtime: boolean
  manaDisabled: boolean
  restrictions: { statIndex: number; op: number; value: number }[]
  comboRows: DecodedComboRow[]
  blacklistIds: number[]
}

export interface DecodedComboRow {
  spellNodeId: number
  qty: number
  manaExcl: boolean
  dmgExcl: boolean
  hasHits: boolean
  hits: number
  boosts: { nodeId: number; effectPos: number; hasValue: boolean; value: number }[]
  castTime?: number
  delay?: number
  meleeCd?: number
}

// ── Decode ──

export function decodeSolverParams(b64Str: string): DecodedSolverParams | null {
  if (!b64Str) return null
  try {
    const bv = BitVector.fromBase64(b64Str)
    const cursor = new BitCursor(bv)

    // Version: 3 bits. 0 = extension signal → read 4 more bits.
    let version = cursor.read(3)
    if (version === 0) {
      version = cursor.read(4) // extended version (8-15)
    }
    if (version > 8) return null

    // Presence bitmask (10 bits)
    const presence = cursor.read(10)

    // Conditional fixed fields
    let rollGroups: { damage: number; mana: number; healing: number; misc: number }
    if (presence & (1 << 0)) {
      if (version <= 2) {
        const r = cursor.read(7)
        rollGroups = { damage: r, mana: r, healing: r, misc: r }
      } else {
        rollGroups = {
          damage: cursor.read(7),
          mana: cursor.read(7),
          healing: cursor.read(7),
          misc: cursor.read(7),
        }
      }
    } else {
      rollGroups = { ...SOLVER_DEFAULTS.roll_groups }
    }

    const sfree = (presence & (1 << 1)) ? cursor.read(8) : SOLVER_DEFAULTS.sfree
    const dirEnabled = (presence & (1 << 2)) ? cursor.read(5) : SOLVER_DEFAULTS.dir_enabled
    const lvlMin = (presence & (1 << 3)) ? cursor.read(7) + 1 : SOLVER_DEFAULTS.lvl_min
    const lvlMax = (presence & (1 << 4)) ? cursor.read(7) + 1 : MAX_PLAYER_LEVEL
    const nomaj = (presence & (1 << 5)) ? cursor.read(1) === 1 : SOLVER_DEFAULTS.nomaj
    const gtome = (presence & (1 << 6)) ? cursor.read(2) : SOLVER_DEFAULTS.gtome
    const dtime = (presence & (1 << 7)) ? cursor.read(1) === 1 : SOLVER_DEFAULTS.dtime

    let manaDisabled: boolean
    if (version >= 5) {
      manaDisabled = !!(presence & (1 << 8))
    } else {
      if (presence & (1 << 8)) cursor.read(10) // v3/v4: discard ctime payload
      manaDisabled = false
    }
    // v5 and earlier: bit 9 was flat_mana — discard
    if (version <= 5 && (presence & (1 << 9))) decodeSigned(cursor, 10)

    // Restrictions
    const restrictionCount = cursor.read(4)
    const restrictions: DecodedSolverParams['restrictions'] = []
    for (let i = 0; i < restrictionCount; i++) {
      const statIndex = cursor.read(7)
      const op = cursor.read(1)
      const sc = cursor.read(2)
      const bits = RESTR_VALUE_BITS[sc]
      const value = RESTR_VALUE_SIGNED[sc] ? decodeSigned(cursor, bits) : cursor.read(bits)
      restrictions.push({ statIndex, op, value })
    }

    // Combo rows
    const comboRowCount = cursor.read(8)
    const comboRows: DecodedComboRow[] = []
    const ADD_FLAT_MANA_NID = 117
    for (let i = 0; i < comboRowCount; i++) {
      const spellNodeId = cursor.read(7)

      // v7: Add Flat Mana short row
      if (version >= 7 && spellNodeId === ADD_FLAT_MANA_NID) {
        const absQty = cursor.read(7)
        const manaExcl = cursor.read(1) === 1
        const sign = cursor.read(1)
        comboRows.push({
          spellNodeId, qty: sign ? -absQty : absQty,
          manaExcl, dmgExcl: false, hasHits: false, hits: 0,
          boosts: [],
        })
        continue
      }

      const qty = cursor.read(7)
      const manaExcl = cursor.read(1) === 1
      const dmgExcl = cursor.read(1) === 1

      let hasHits = false, hits = 0
      if (version >= 2) {
        hasHits = cursor.read(1) === 1
        if (hasHits) hits = cursor.read(16) / 100
      }

      const boostCount = cursor.read(4)
      const boosts: DecodedComboRow['boosts'] = []
      for (let j = 0; j < boostCount; j++) {
        const nodeId = cursor.read(7)
        const effectPos = cursor.read(2)
        const hasValue = cursor.read(1) === 1
        const value = hasValue ? cursor.read(version >= 4 ? 10 : 7) : 0
        boosts.push({ nodeId, effectPos, hasValue, value })
      }

      let castTime: number | undefined
      let delay: number | undefined
      if (version >= 5) {
        const hasTiming = cursor.read(1) === 1
        if (hasTiming) {
          const ctSc = cursor.read(2)
          castTime = decodeTiming(cursor, ctSc)
          const dlSc = cursor.read(2)
          delay = decodeTiming(cursor, dlSc)
        }
      }

      let meleeCd: number | undefined
      if (version >= 8) {
        const hasMcd = cursor.read(1) === 1
        if (hasMcd) {
          const mcdSc = cursor.read(2)
          meleeCd = decodeTiming(cursor, mcdSc)
        }
      }

      comboRows.push({ spellNodeId, qty, manaExcl, dmgExcl, hasHits, hits, boosts, castTime, delay, meleeCd })
    }

    // Blacklist
    const blacklistCount = cursor.read(4)
    const blacklistIds: number[] = []
    for (let i = 0; i < blacklistCount; i++) {
      blacklistIds.push(cursor.read(14))
    }

    return {
      rollGroups, sfree, dirEnabled, lvlMin, lvlMax, nomaj, gtome, dtime, manaDisabled,
      restrictions, comboRows, blacklistIds,
    }
  } catch {
    return null
  }
}

// ── Encode ──

export interface SolverEncodeParams {
  rollGroups?: { damage: number; mana: number; healing: number; misc: number }
  sfree?: number
  dirEnabled?: number
  lvlMin?: number
  lvlMax?: number
  nomaj?: boolean
  gtome?: number
  dtime?: boolean
  manaDisabled?: boolean
  restrictions?: { statIndex: number; op: number; value: number }[]
  comboRows?: {
    spellNodeId: number; qty: number; manaExcl?: boolean; dmgExcl?: boolean
    hasHits?: boolean; hits?: number
    boosts?: { nodeId: number; effectPos: number; hasValue: boolean; value: number }[]
    castTime?: number; delay?: number; meleeCd?: number
  }[]
  blacklistIds?: number[]
}

export function encodeSolverParams(params: SolverEncodeParams): string {
  const bw = new BitWriter()

  const comboRowsArr = params.comboRows ?? []
  const needsV8 = comboRowsArr.some(r => r.meleeCd !== undefined)

  // Version
  if (needsV8) {
    bw.write(0, 3)   // extension signal
    bw.write(8, 4)   // extended version = 8
  } else {
    bw.write(7, 3)   // v7
  }

  // Presence bitmask
  const rg = params.rollGroups ?? SOLVER_DEFAULTS.roll_groups
  const rollDmg = Math.max(0, Math.min(100, rg.damage ?? 85))
  const rollMana = Math.max(0, Math.min(100, rg.mana ?? 100))
  const rollHeal = Math.max(0, Math.min(100, rg.healing ?? 85))
  const rollMisc = Math.max(0, Math.min(100, rg.misc ?? 85))
  const sfree = (params.sfree ?? 0) & 0xFF
  const dir = (params.dirEnabled ?? 0x1F) & 0x1F
  const lvlMin = Math.max(0, Math.min(MAX_PLAYER_LEVEL - 1, (params.lvlMin ?? 1) - 1))
  const lvlMax = Math.max(0, Math.min(MAX_PLAYER_LEVEL - 1, (params.lvlMax ?? MAX_PLAYER_LEVEL) - 1))
  const nomaj = params.nomaj ? 1 : 0
  const gtome = (params.gtome ?? 0) & 0x3
  const dtime = params.dtime ? 1 : 0
  const manaDisabled = params.manaDisabled ?? false

  let presence = 0
  const rd = SOLVER_DEFAULTS.roll_groups
  if (rollDmg !== rd.damage || rollMana !== rd.mana || rollHeal !== rd.healing || rollMisc !== rd.misc) presence |= (1 << 0)
  if (sfree !== SOLVER_DEFAULTS.sfree) presence |= (1 << 1)
  if (dir !== SOLVER_DEFAULTS.dir_enabled) presence |= (1 << 2)
  if (lvlMin !== (SOLVER_DEFAULTS.lvl_min - 1)) presence |= (1 << 3)
  if (lvlMax !== (MAX_PLAYER_LEVEL - 1)) presence |= (1 << 4)
  if (nomaj !== 0) presence |= (1 << 5)
  if (gtome !== SOLVER_DEFAULTS.gtome) presence |= (1 << 6)
  if (dtime !== 0) presence |= (1 << 7)
  if (manaDisabled) presence |= (1 << 8)

  bw.write(presence, 10)

  // Conditional fixed fields
  if (presence & (1 << 0)) {
    bw.write(rollDmg, 7); bw.write(rollMana, 7); bw.write(rollHeal, 7); bw.write(rollMisc, 7)
  }
  if (presence & (1 << 1)) bw.write(sfree, 8)
  if (presence & (1 << 2)) bw.write(dir, 5)
  if (presence & (1 << 3)) bw.write(lvlMin, 7)
  if (presence & (1 << 4)) bw.write(lvlMax, 7)
  if (presence & (1 << 5)) bw.write(nomaj, 1)
  if (presence & (1 << 6)) bw.write(gtome, 2)
  if (presence & (1 << 7)) bw.write(dtime, 1)

  // Restrictions
  const restrictions = params.restrictions ?? []
  bw.write(Math.min(15, restrictions.length), 4)
  for (let i = 0; i < Math.min(15, restrictions.length); i++) {
    const r = restrictions[i]
    bw.write(r.statIndex & 0x7F, 7)
    bw.write(r.op & 1, 1)
    const sc = restrSizeClass(r.value)
    bw.write(sc, 2)
    if (RESTR_VALUE_SIGNED[sc]) {
      encodeSigned(bw, r.value, RESTR_VALUE_BITS[sc])
    } else {
      bw.write(Math.max(0, r.value), RESTR_VALUE_BITS[sc])
    }
  }

  // Combo rows
  const comboRows = params.comboRows ?? []
  bw.write(Math.min(255, comboRows.length), 8)
  const ADD_FLAT_MANA_NID = 117
  for (let i = 0; i < Math.min(255, comboRows.length); i++) {
    const row = comboRows[i]
    const nodeId = row.spellNodeId & 0x7F
    bw.write(nodeId, 7)

    // v7: Add Flat Mana short row
    if (nodeId === ADD_FLAT_MANA_NID) {
      const rawQty = row.qty || 0
      bw.write(Math.min(127, Math.abs(rawQty)), 7)
      bw.write(row.manaExcl ? 1 : 0, 1)
      bw.write(rawQty < 0 ? 1 : 0, 1) // sign bit
      continue
    }

    bw.write(Math.min(127, Math.max(0, row.qty || 0)), 7)
    bw.write(row.manaExcl ? 1 : 0, 1)
    bw.write(row.dmgExcl ? 1 : 0, 1)

    // Has hits
    const hasHits = row.hasHits ?? false
    bw.write(hasHits ? 1 : 0, 1)
    if (hasHits) bw.write(Math.round((row.hits ?? 0) * 100), 16)

    // Boosts
    const boosts = row.boosts ?? []
    bw.write(Math.min(15, boosts.length), 4)
    for (let j = 0; j < Math.min(15, boosts.length); j++) {
      const b = boosts[j]
      bw.write(b.nodeId & 0x7F, 7)
      bw.write(b.effectPos & 0x3, 2)
      bw.write(b.hasValue ? 1 : 0, 1)
      if (b.hasValue) bw.write(Math.min(1023, b.value), 10) // v4+ = 10 bits
    }

    // Timing (v5+)
    const hasTiming = row.castTime !== undefined && row.delay !== undefined
    bw.write(hasTiming ? 1 : 0, 1)
    if (hasTiming) {
      const ctSc = timingSizeClass(row.castTime!)
      bw.write(ctSc, 2)
      encodeTiming(bw, row.castTime!, ctSc)
      const dlSc = timingSizeClass(row.delay!)
      bw.write(dlSc, 2)
      encodeTiming(bw, row.delay!, dlSc)
    }

    // Melee CD (v8+)
    if (needsV8) {
      const hasMcd = row.meleeCd !== undefined
      bw.write(hasMcd ? 1 : 0, 1)
      if (hasMcd) {
        const mcdSc = timingSizeClass(row.meleeCd!)
        bw.write(mcdSc, 2)
        encodeTiming(bw, row.meleeCd!, mcdSc)
      }
    }
  }

  // Blacklist
  const blacklistIds = params.blacklistIds ?? []
  bw.write(Math.min(15, blacklistIds.length), 4)
  for (let i = 0; i < Math.min(15, blacklistIds.length); i++) {
    bw.write(blacklistIds[i] & 0x3FFF, 14)
  }

  return bw.toBase64()
}

/** Get the stat key for a restriction stat index. */
export function getRestrictionStatKey(index: number): string | undefined {
  return RESTRICTION_STAT_KEYS[index]
}

/** Get the restriction stat index for a stat key. Returns -1 if not found. */
export function getRestrictionStatIndex(key: string): number {
  return RESTRICTION_STAT_KEYS.indexOf(key)
}

/**
 * Split a WynnBuilder/solver URL hash into build hash and solver params.
 * Returns [buildHash, solverParamsB64 | null].
 */
export function splitSolverHash(hash: string): [string, string | null] {
  const sep = hash.indexOf(SOLVER_HASH_SEP)
  if (sep < 0) return [hash, null]
  return [hash.substring(0, sep), hash.substring(sep + 1)]
}
