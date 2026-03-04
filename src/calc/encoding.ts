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
  return map[wbIndex]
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
  dataSource?: DataSource               // 'beta' if detected from version header, undefined for production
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

  // First powder
  const firstId = cursor.read(powderIdBitLen)
  const element = Math.floor(firstId / powderTiers)
  const tier = (firstId % powderTiers) + 1
  powders.push({ element: ELEMENT_REVERSE[element], tier })

  // Subsequent powders
  while (true) {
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
    // Known versions: 23 = production (2.1.6.0), 24 = beta (2.2.0.0).
    // Unknown future versions (≥25) fall back to the highest known constants
    // so decoding still attempts a best-effort result rather than failing.
    const decSource: DataSource = wynnVersionId >= 24 ? 'beta' : 'production'
    detectedSource = decSource === 'beta' ? 'beta' : undefined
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
          cursor.read(customLenChars * 6)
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
              if (skillKeys[i]) skillPoints[skillKeys[i]] = Math.max(0, sp)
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

  return { itemIds, craftedSourceData, powders, skillPoints, level, aspectIds: wbAspectIds, tomeIds: wbTomeIds, atreeBits, dataSource: detectedSource }
}

// Decode legacy format (version <= 11)
// NEVER returns null — decodes as much as possible, uses safe defaults for the rest.
function decodeLegacyFormat(hash: string): WynnBuilderImportResult {
  const wbItemIds: (number | null)[] = new Array(9).fill(null)
  const skillPoints: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
  let level = 106
  const wbPowders: PowderAssignment[][] = new Array(9).fill(null).map(() => [])

  try {
    const parts = hash.split('_')
    const version = parts.length >= 2 ? wbB64ToInt(parts[0]) : 0
    const data = parts.length >= 2 ? parts.slice(1).join('_') : hash

    // Items: 3 chars each, 9 slots
    try {
      for (let i = 0; i < 9 && i * 3 + 3 <= data.length; i++) {
        const id = wbB64ToInt(data.substring(i * 3, i * 3 + 3))
        wbItemIds[i] = id === 0 ? null : id - 1
      }
    } catch { /* keep what we parsed */ }

    let pos = 27

    // Skill points (version 3+): 2 chars each, 5 skills
    const skillKeys: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']
    try {
      if (version >= 3 && pos + 10 <= data.length) {
        for (let i = 0; i < 5; i++) {
          skillPoints[skillKeys[i]] = wbB64ToInt(data.substring(pos, pos + 2))
          pos += 2
        }
      }
    } catch { /* continue with defaults */ }

    // Level (version 3+): 2 chars
    try {
      if (version >= 3 && pos + 2 <= data.length) {
        level = wbB64ToInt(data.substring(pos, pos + 2))
        pos += 2
      }
    } catch { /* continue with default 106 */ }

    // Powders (legacy): 1 char count, then blocks of 5 chars
    try {
      if (pos < data.length) {
        const numBlocks = wbB64ToInt(data.substring(pos, pos + 1))
        pos += 1
        for (let b = 0; b < numBlocks && pos + 5 <= data.length; b++) {
          const blockStr = data.substring(pos, pos + 5)
          pos += 5
          let blockVal = wbB64ToInt(blockStr)
          const slotIdx = blockVal & 0xF
          blockVal = Math.floor(blockVal / 16)
          if (slotIdx < 9) {
            for (let p = 0; p < 6; p++) {
              const pid = blockVal & 0x1F
              if (pid === 0) break
              const adjPid = pid - 1
              const element = Math.floor(adjPid / 6)
              const tier = (adjPid % 6) + 1
              if (element < 5) {
                wbPowders[slotIdx].push({ element: ELEMENT_REVERSE[element], tier })
              }
              blockVal = Math.floor(blockVal / 32)
            }
          }
        }
      }
    } catch { /* continue with empty powders */ }
  } catch {
    // Outer catch — hash was barely parseable, return defaults with whatever items we got
  }

  // Remap from WB slot order to our slot order
  const itemIds: (number | null)[] = new Array(9).fill(null)
  const powders: PowderAssignment[][] = new Array(9).fill(null).map(() => [])
  for (let wbI = 0; wbI < 9; wbI++) {
    const ourI = wbSlotToOurSlot(wbI)
    itemIds[ourI] = wbItemIds[wbI]
    powders[ourI] = wbPowders[wbI]
  }

  return {
    itemIds,
    craftedSourceData: new Array(9).fill(null),
    powders,
    skillPoints,
    level,
    aspectIds: new Array(5).fill(null),
    tomeIds: new Array(14).fill(null),
  }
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
export function decodeWynnBuilderHash(hash: string): WynnBuilderImportResult | null {
  if (!hash || hash.length < 2) return null

  // Detect format: first char value > 11 = binary, <= 11 = legacy
  const firstCharVal = WB_B64_MAP[hash[0]] ?? 0
  if (firstCharVal > 11) {
    // Binary decoder returns null only for completely unparseable base64.
    // In that case, try legacy as a fallback — it always returns a result.
    return decodeBinaryFormat(hash) ?? decodeLegacyFormat(hash)
  } else {
    return decodeLegacyFormat(hash)
  }
}

// Extract hash from a WynnBuilder URL
export function extractWynnBuilderHash(input: string): string | null {
  // Accept full URLs or just the hash (including beta WynnBuilder)
  const urlMatch = input.match(/wynnbuilder(?:-beta)?\.github\.io\/(?:builder\/)?#(.+)/)
  if (urlMatch) return urlMatch[1]

  // Accept any URL with a # fragment (e.g. WynnPalace URLs like localhost:5957/builder/#HASH)
  const fragmentMatch = input.match(/https?:\/\/[^#]+#(.+)/)
  if (fragmentMatch) return fragmentMatch[1]

  // Accept raw hash starting with a WB Base64 char
  if (input.length > 10 && !input.includes(' ') && !input.includes('/')) {
    return input
  }

  return null
}

// Lightweight check: peek at a hash to determine its data source
// without performing a full decode. Works for both WPB1 and WB binary hashes.
export function detectHashDataSource(hash: string): DataSource | undefined {
  if (hash.startsWith('WPB1:')) {
    try {
      const json = JSON.parse(wpbBase64Decode(hash.slice(5)))
      return json.src === 'beta' ? 'beta' : undefined
    } catch { return undefined }
  }
  // WB binary: chars encode 6 bits each (LSB first via BitVector)
  // Bits 0-5: format flag (char 0), bits 6-15: wynnVersionId (chars 1-2)
  const firstCharVal = WB_B64_MAP[hash[0]] ?? 0
  if (firstCharVal <= 11 || hash.length < 3) return undefined // legacy format, not binary
  const c1 = WB_B64_MAP[hash[1]] ?? 0 // bits 6-11
  const c2 = WB_B64_MAP[hash[2]] ?? 0 // bits 12-17
  const wynnVersionId = c1 | ((c2 & 0xF) << 6) // 10-bit value from bits 6-15
  return wynnVersionId >= 24 ? 'beta' : undefined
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

interface WPBData {
  v: 1
  name: string
  level: number
  cls: string
  sp: [number, number, number, number, number]
  items: Array<{ id: number } | { c: WPBCraftedItem } | null>
  pw: Array<Array<[number, number]>>
  asp: Array<string | null>
  aspt?: number[]              // aspect tiers (parallel to asp)
  tm?: Array<string | null>  // 14 tome slot names (omitted if all null)
  abn?: number[]             // active ability tree node IDs (omitted if empty)
  src?: 'beta'               // data source — omitted for production (backward compat)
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
  powders: PowderAssignment[][]
  skillPoints: SkillPoints
  aspects: (string | null)[]
  aspectTiers: number[]            // parallel to aspects (tier per slot, 0 = unset)
  tomes?: (string | null)[]        // 14 tome slot names (undefined = not present in URL)
  activeAbilityNodes?: number[]    // active ability tree node IDs
  dataSource?: DataSource          // 'beta' if build was created on beta, undefined for production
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
  dataSource?: DataSource          // 'beta' or undefined for production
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
  if (data.dataSource === 'beta') wpbData.src = 'beta'
  return 'WPB1:' + wpbBase64Encode(JSON.stringify(wpbData))
}

// NEVER returns null for a valid WPB1: prefix — decodes as much as possible,
// uses safe defaults for anything it can't parse.
export function decodeWPBHash(hash: string): WPBDecodeResult | null {
  if (!hash.startsWith('WPB1:')) return null

  // Defaults — returned even if JSON parsing completely fails
  let buildName = 'My Build'
  let classType: ClassType = 'warrior'
  let level = 106
  const skillPoints: SkillPoints = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
  const itemIds: (number | null)[] = []
  const craftedItems: (Item | null)[] = []
  let powders: PowderAssignment[][] = []
  let aspects: (string | null)[] = []
  let aspectTiers: number[] = []
  let tomes: (string | null)[] | undefined
  let activeAbilityNodes: number[] | undefined
  let dataSource: DataSource | undefined

  try {
    const json = wpbBase64Decode(hash.slice(5))
    const wpbData = JSON.parse(json) as WPBData

    buildName = wpbData.name || 'My Build'
    classType = (wpbData.cls as ClassType) || 'warrior'
    level = wpbData.level || 106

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
        } else if ('id' in itemData) {
          itemIds.push(itemData.id)
          craftedItems.push(null)
        } else {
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

    aspects = wpbData.asp || []
    aspectTiers = wpbData.aspt || []
    tomes = wpbData.tm
    activeAbilityNodes = wpbData.abn
    dataSource = wpbData.src
  } catch {
    // JSON parsing failed entirely — return defaults (empty build)
  }

  // Pad itemIds/craftedItems to 9 slots if items parsing was partial
  while (itemIds.length < 9) { itemIds.push(null); craftedItems.push(null) }
  while (powders.length < 9) powders.push([])

  return {
    buildName,
    classType,
    level,
    itemIds,
    craftedItems,
    powders,
    skillPoints,
    aspects,
    aspectTiers,
    tomes,
    activeAbilityNodes,
    dataSource,
  }
}
