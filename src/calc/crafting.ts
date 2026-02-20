// Wynncraft crafting calculation engine
// Based on WynnBuilder's crafting formula

import type { CraftingRecipe, CraftingIngredient } from '../data/crafting'
import type { Item, Identification } from '../data/items'

// Effectiveness per position in the 6-slot grid (row-major, 2 columns):
// [0] [1]
// [2] [3]
// [4] [5]
// Slots: left/right/above/under adjacency
// For simplicity: position effectiveness is 100% by default (no position mods applied)

// Tier effectiveness bonuses applied to ingredient stats
const TIER_EFFECTIVENESS = [100, 103, 107, 110] // tier 0, 1, 2, 3

// Map ingredient stat IDs to item identification names
const INGRED_ID_TO_ITEM_ID: Record<string, string> = {
  damPct: 'damageBonus',
  eDamPct: 'earthDamage',
  tDamPct: 'thunderDamage',
  wDamPct: 'waterDamage',
  fDamPct: 'fireDamage',
  aDamPct: 'airDamage',
  eDefPct: 'earthDefence',
  tDefPct: 'thunderDefence',
  wDefPct: 'waterDefence',
  fDefPct: 'fireDefence',
  aDefPct: 'airDefence',
  sdPct: 'spellDamage',
  sdRaw: 'rawSpellDamage',
  mdPct: 'mainAttackDamage',
  mdRaw: 'rawMainAttackDamage',
  mr: 'manaRegen',
  ms: 'manaSteal',
  ls: 'lifeSteal',
  hprPct: 'healthRegen',
  hprRaw: 'rawHealthRegen',
  spd: 'walkSpeed',
  xpb: 'xpBonus',
  lb: 'lootBonus',
  lq: 'lootQuality',
  spRegen: 'soulPointRegen',
  eSteal: 'emeraldStealing',
  expd: 'exploding',
  poison: 'poison',
  thorns: 'thorns',
  ref: 'reflection',
  critDamPct: 'criticalDamageBonus',
  kb: 'knockback',
  weakenEnemy: 'weakenEnemy',
  slowEnemy: 'slowEnemy',
  healPct: 'healingBonus',
  spPct1: 'spellCostPct1',
  spRaw1: 'spellCostRaw1',
  spPct2: 'spellCostPct2',
  spRaw2: 'spellCostRaw2',
  spPct3: 'spellCostPct3',
  spRaw3: 'spellCostRaw3',
  spPct4: 'spellCostPct4',
  spRaw4: 'spellCostRaw4',
  sprint: 'sprint',
  sprintReg: 'sprintRegen',
  jh: 'jumpHeight',
  // Neutral damage raw
  nDamRaw: 'rawNeutralDamage',
  // Skill point bonuses (raw values, not percentages)
  str: 'rawStrength',
  dex: 'rawDexterity',
  int: 'rawIntelligence',
  def: 'rawDefence',
  agi: 'rawAgility',
}

// Raw IDs (no % suffix in display)
const RAW_IDS = new Set([
  'sdRaw', 'mdRaw', 'mr', 'ms', 'ls', 'hprRaw', 'poison', 'jh', 'spRaw1', 'spRaw2', 'spRaw3', 'spRaw4',
  'nDamRaw', 'str', 'dex', 'int', 'def', 'agi',
])

export interface CraftingSlot {
  ingredient: CraftingIngredient | null
}

export interface CraftedItemResult {
  type: string
  level: { min: number; max: number }
  durability: number // remaining durability (out of max)
  maxDurability: number
  healthOrDamage: { min: number; max: number }
  skillReqs: { str: number; dex: number; int: number; def: number; agi: number }
  identifications: Identification[]
}

// Compute adjacency for a 2-column, 3-row grid (slots 0-5)
// Slot layout:
// [0][1]
// [2][3]
// [4][5]
function getAdjacentSlots(slotIdx: number): { left?: number; right?: number; above?: number; under?: number } {
  const col = slotIdx % 2
  const row = Math.floor(slotIdx / 2)
  const result: { left?: number; right?: number; above?: number; under?: number } = {}
  if (col > 0) result.left = slotIdx - 1
  if (col < 1) result.right = slotIdx + 1
  if (row > 0) result.above = slotIdx - 2
  if (row < 2) result.under = slotIdx + 2
  return result
}

// Calculate effectiveness for each ingredient slot (0-100+ %)
// Effectiveness is 100% base, modified by adjacent ingredient's posMods
function calcEffectiveness(slots: CraftingSlot[]): number[] {
  const eff = new Array(6).fill(100)

  for (let i = 0; i < 6; i++) {
    const ing = slots[i]?.ingredient
    if (!ing) continue

    const adj = getAdjacentSlots(i)
    const touchingCount = [adj.left, adj.right, adj.above, adj.under].filter(
      (j) => j !== undefined && slots[j]?.ingredient !== null
    ).length
    const notTouchingCount = 4 - touchingCount // rough approximation

    // Apply this ingredient's posMods to adjacent slots
    if (adj.left !== undefined && slots[adj.left]?.ingredient) eff[adj.left] += ing.posMods.left
    if (adj.right !== undefined && slots[adj.right]?.ingredient) eff[adj.right] += ing.posMods.right
    if (adj.above !== undefined && slots[adj.above]?.ingredient) eff[adj.above] += ing.posMods.above
    if (adj.under !== undefined && slots[adj.under]?.ingredient) eff[adj.under] += ing.posMods.under

    // touching/notTouching apply to THIS ingredient based on its filled neighbours
    eff[i] += ing.posMods.touching * touchingCount
    eff[i] += ing.posMods.notTouching * notTouchingCount
  }

  return eff
}

export function calculateCraft(recipe: CraftingRecipe, slots: CraftingSlot[]): CraftedItemResult {
  const effectivenessArr = calcEffectiveness(slots)

  // Skill reqs from itemIDs
  const skillReqs = { str: 0, dex: 0, int: 0, def: 0, agi: 0 }

  // Durability modification
  let duraMod = 0
  for (let i = 0; i < 6; i++) {
    const ing = slots[i]?.ingredient
    if (!ing) continue
    const eff = Math.max(0, effectivenessArr[i]) / 100
    duraMod += Math.round(ing.itemIDs.dura * eff)
    skillReqs.str = Math.max(skillReqs.str, Math.round(ing.itemIDs.strReq * eff))
    skillReqs.dex = Math.max(skillReqs.dex, Math.round(ing.itemIDs.dexReq * eff))
    skillReqs.int = Math.max(skillReqs.int, Math.round(ing.itemIDs.intReq * eff))
    skillReqs.def = Math.max(skillReqs.def, Math.round(ing.itemIDs.defReq * eff))
    skillReqs.agi = Math.max(skillReqs.agi, Math.round(ing.itemIDs.agiReq * eff))
  }

  const maxDurability = recipe.durability.maximum
  const remainingDurability = Math.max(0, maxDurability + duraMod)

  // Collect stat contributions from all ingredients
  const statSums: Record<string, { min: number; max: number }> = {}

  for (let i = 0; i < 6; i++) {
    const ing = slots[i]?.ingredient
    if (!ing) continue
    const eff = Math.max(0, effectivenessArr[i]) / 100
    const tierMult = TIER_EFFECTIVENESS[ing.tier] / 100

    for (const [statKey, range] of Object.entries(ing.ids)) {
      const scaledMin = Math.round(range.minimum * eff * tierMult)
      const scaledMax = Math.round(range.maximum * eff * tierMult)
      if (!statSums[statKey]) statSums[statKey] = { min: 0, max: 0 }
      statSums[statKey].min += scaledMin
      statSums[statKey].max += scaledMax
    }
  }

  // Convert to identifications
  const identifications: Identification[] = []
  for (const [statKey, range] of Object.entries(statSums)) {
    if (range.min === 0 && range.max === 0) continue
    const name = INGRED_ID_TO_ITEM_ID[statKey] || statKey
    identifications.push({
      name,
      min: range.min,
      max: range.max,
      raw: RAW_IDS.has(statKey),
    })
  }

  // Health or damage from recipe (scaled by durability ratio)
  const durabilityRatio = maxDurability > 0 ? remainingDurability / maxDurability : 0
  const healthOrDamage = {
    min: Math.round(recipe.healthOrDamage.minimum * durabilityRatio),
    max: Math.round(recipe.healthOrDamage.maximum * durabilityRatio),
  }

  return {
    type: recipe.type,
    level: { min: recipe.level.minimum, max: recipe.level.maximum },
    durability: remainingDurability,
    maxDurability,
    healthOrDamage,
    skillReqs,
    identifications,
  }
}

// Convert crafted result into an Item-like object for use in the builder
export function craftedResultToItem(result: CraftedItemResult, name: string): Item {
  const typeMap: Record<string, string> = {
    HELMET: 'helmet', CHESTPLATE: 'chestplate', LEGGINGS: 'leggings', BOOTS: 'boots',
    SPEAR: 'spear', BOW: 'bow', WAND: 'wand', DAGGER: 'dagger', RELIK: 'relik',
    RING: 'ring', BRACELET: 'bracelet', NECKLACE: 'necklace',
  }

  const isWeapon = ['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK'].includes(result.type)

  return {
    name,
    type: (typeMap[result.type] || 'helmet') as Item['type'],
    category: isWeapon ? 'weapon' : ['RING', 'BRACELET', 'NECKLACE'].includes(result.type) ? 'accessory' : 'armor',
    rarity: 'crafted',
    level: result.level.max,
    levelRange: { min: result.level.min, max: result.level.max },
    skillReqs: {
      strength: result.skillReqs.str || undefined,
      dexterity: result.skillReqs.dex || undefined,
      intelligence: result.skillReqs.int || undefined,
      defense: result.skillReqs.def || undefined,
      agility: result.skillReqs.agi || undefined,
    },
    skillBonuses: {},
    health: !isWeapon ? result.healthOrDamage.max : undefined,
    identifications: result.identifications,
    powderSlots: 0,
    id: -1,
    isCrafted: true,
  }
}

const CRAFTED_PREFIX = 'crafted:'

export function encodeCraftedId(item: Item): string {
  return CRAFTED_PREFIX + btoa(JSON.stringify(item))
}

export function decodeCraftedId(id: string): Item | null {
  if (!id.startsWith(CRAFTED_PREFIX)) return null
  try {
    return JSON.parse(atob(id.slice(CRAFTED_PREFIX.length))) as Item
  } catch {
    return null
  }
}
