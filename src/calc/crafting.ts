// Wynncraft crafting calculation engine
// 1:1 port from WynnBuilder's craft.js (wynnbuilder.github.io/js/craft.js)

import type { CraftingRecipe, CraftingIngredient } from '../data/crafting'
import type { Item, Identification, AttackSpeed } from '../data/items'

export type AttackSpeedCraft = 'SLOW' | 'NORMAL' | 'FAST'

// Material tier → multiplier (index = tier 0-3; tiers 1-3 are user-selectable)
const TIER_TO_MULT = [0, 1, 1.25, 1.4]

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
  nDamRaw: 'rawNeutralDamage',
  str: 'rawStrength',
  dex: 'rawDexterity',
  int: 'rawIntelligence',
  def: 'rawDefence',
  agi: 'rawAgility',
}

const RAW_IDS = new Set([
  'sdRaw', 'mdRaw', 'mr', 'ms', 'ls', 'hprRaw', 'poison', 'jh', 'spRaw1', 'spRaw2', 'spRaw3', 'spRaw4',
  'nDamRaw', 'str', 'dex', 'int', 'def', 'agi',
])

const WEAPON_TYPES = new Set(['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK'])
const ARMOR_TYPES = new Set(['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'])
const CONSUMABLE_TYPES = new Set(['POTION', 'SCROLL', 'FOOD'])

export interface CraftingSlot {
  ingredient: CraftingIngredient | null
}

export interface CraftedItemResult {
  type: string
  level: { min: number; max: number }
  // durability is [min, max] matching WynnBuilder
  durability: { min: number; max: number }
  // For armor/accessory: health range. For weapon: high damage range (nDam = high ±10%)
  healthOrDamage: { min: number; max: number }
  // For weapons: low damage range (nDamLow = low ±10%)
  healthOrDamageLow: { min: number; max: number }
  isWeapon: boolean
  attackSpeed: AttackSpeedCraft
  skillReqs: { str: number; dex: number; int: number; def: number; agi: number }
  identifications: Identification[]
  powderSlots: number
}

/**
 * Compute per-slot ingredient effectiveness for the 3×2 ingredient grid.
 *
 * Slot layout (row, col):
 *   [0,0] [0,1]   → flat indices 0, 1
 *   [1,0] [1,1]   → flat indices 2, 3
 *   [2,0] [2,1]   → flat indices 4, 5
 *
 * 1:1 port of the effectiveness loop in WynnBuilder's Craft.initCraftStats().
 */
function calcEffectiveness(slots: CraftingSlot[]): number[] {
  // 3×2 matrix, all start at 100
  const eff: number[][] = [[100, 100], [100, 100], [100, 100]]

  for (let n = 0; n < 6; n++) {
    const ing = slots[n]?.ingredient
    if (!ing) continue

    const i = Math.floor(n / 2) // row 0-2
    const j = n % 2             // col 0-1

    const { above, under, left, right, touching, notTouching } = ing.posMods

    // "above": propagates to ALL rows above in the same column
    if (above !== 0) {
      for (let k = i - 1; k > -1; k--) eff[k][j] += above
    }
    // "under": propagates to ALL rows below in the same column
    if (under !== 0) {
      for (let k = i + 1; k < 3; k++) eff[k][j] += under
    }
    // "left": affects the slot to the left (only if this ingredient is in col 1)
    if (left !== 0 && j === 1) eff[i][0] += left
    // "right": affects the slot to the right (only if this ingredient is in col 0)
    if (right !== 0 && j === 0) eff[i][1] += right
    // "touching": affects all orthogonally adjacent slots
    if (touching !== 0) {
      for (let k = 0; k < 3; k++) {
        for (let l = 0; l < 2; l++) {
          if ((Math.abs(k - i) === 1 && Math.abs(l - j) === 0) ||
              (Math.abs(k - i) === 0 && Math.abs(l - j) === 1)) {
            eff[k][l] += touching
          }
        }
      }
    }
    // "notTouching": affects all non-orthogonally-adjacent slots
    if (notTouching !== 0) {
      for (let k = 0; k < 3; k++) {
        for (let l = 0; l < 2; l++) {
          if ((Math.abs(k - i) > 1) ||
              (Math.abs(k - i) === 1 && Math.abs(l - j) === 1)) {
            eff[k][l] += notTouching
          }
        }
      }
    }
  }

  // Flatten row-major: [eff[0][0], eff[0][1], eff[1][0], eff[1][1], eff[2][0], eff[2][1]]
  return [eff[0][0], eff[0][1], eff[1][0], eff[1][1], eff[2][0], eff[2][1]]
}

/**
 * Calculate crafted item stats.
 *
 * @param recipe        - Selected recipe
 * @param slots         - 6 ingredient slots
 * @param materialTiers - Two material tiers [1-3, 1-3] (default [1,1])
 * @param attackSpeed   - Weapon attack speed (default 'NORMAL', only used for weapons)
 */
export function calculateCraft(
  recipe: CraftingRecipe,
  slots: CraftingSlot[],
  materialTiers: [number, number] = [1, 1],
  attackSpeed: AttackSpeedCraft = 'NORMAL',
): CraftedItemResult {
  const effFlat = calcEffectiveness(slots)

  const isWeapon = WEAPON_TYPES.has(recipe.type)
  const isArmor = ARMOR_TYPES.has(recipe.type)
  const isConsumable = CONSUMABLE_TYPES.has(recipe.type)

  // Material multiplier: weighted average by material amounts, matching WynnBuilder
  const amounts = recipe.materials.map(m => m.amount)
  const totalAmount = amounts[0] + amounts[1]
  const matmult = (TIER_TO_MULT[materialTiers[0]] * amounts[0] +
                   TIER_TO_MULT[materialTiers[1]] * amounts[1]) / totalAmount

  // Durability: scale recipe min/max by matmult, then add ingredient dura FLAT
  let durMin = Math.round(recipe.durability.minimum * matmult)
  let durMax = Math.round(recipe.durability.maximum * matmult)

  // Skill reqs: accumulated as SUM (scaled by effectiveness)
  const skillReqs = { str: 0, dex: 0, int: 0, def: 0, agi: 0 }

  // IDs: min/max rolls accumulated per stat key
  const minRolls: Record<string, number> = {}
  const maxRolls: Record<string, number> = {}

  for (let n = 0; n < 6; n++) {
    const ing = slots[n]?.ingredient
    if (!ing) continue

    // Match WynnBuilder: round eff_mult to 2 decimal places (toFixed(2) coerced to number)
    const effMult = parseFloat((effFlat[n] / 100).toFixed(2))

    // itemIDs: dura is FLAT (no effectiveness), skill reqs SUM scaled by effectiveness
    // Consumables never get skill reqs
    durMin += ing.itemIDs.dura
    durMax += ing.itemIDs.dura

    if (!isConsumable) {
      skillReqs.str = Math.round(skillReqs.str + ing.itemIDs.strReq * effMult)
      skillReqs.dex = Math.round(skillReqs.dex + ing.itemIDs.dexReq * effMult)
      skillReqs.int = Math.round(skillReqs.int + ing.itemIDs.intReq * effMult)
      skillReqs.def = Math.round(skillReqs.def + ing.itemIDs.defReq * effMult)
      skillReqs.agi = Math.round(skillReqs.agi + ing.itemIDs.agiReq * effMult)
    }

    // IDs: Math.floor × effMult, sort so min ≤ max, accumulate
    for (const [key, range] of Object.entries(ing.ids)) {
      if (range.maximum === 0 && range.minimum === 0) continue
      const rolls = [
        Math.floor(range.minimum * effMult),
        Math.floor(range.maximum * effMult),
      ].sort((a, b) => a - b)
      minRolls[key] = (minRolls[key] ?? 0) + rolls[0]
      maxRolls[key] = (maxRolls[key] ?? 0) + rolls[1]
    }
  }

  // Clamp durability: floor and ≥ 1
  durMin = Math.max(1, Math.floor(durMin))
  durMax = Math.max(1, Math.floor(durMax))

  // Health / damage: scale by matmult
  const low = recipe.healthOrDamage.minimum
  const high = recipe.healthOrDamage.maximum

  let healthOrDamage = { min: 0, max: 0 }
  let healthOrDamageLow = { min: 0, max: 0 }

  if (isArmor || (!isWeapon && !isConsumable)) {
    // Armor and accessories: health is matmult-scaled high/low
    healthOrDamage = {
      min: Math.floor(low * matmult),
      max: Math.floor(high * matmult),
    }
    healthOrDamageLow = healthOrDamage
  } else if (isWeapon) {
    // Weapon: apply attack speed ratio, then ±10% spread
    // ratio: SLOW = 2.05/1.5, NORMAL = 1, FAST = 2.05/2.5
    let ratio = 2.05
    if (attackSpeed === 'SLOW') ratio /= 1.5
    else if (attackSpeed === 'NORMAL') ratio = 1
    else if (attackSpeed === 'FAST') ratio /= 2.5

    const nDamBaseLow = Math.floor(Math.floor(low * matmult) * ratio)
    const nDamBaseHigh = Math.floor(Math.floor(high * matmult) * ratio)

    // nDamLow = low ±10%, nDam = high ±10%
    healthOrDamageLow = {
      min: Math.floor(nDamBaseLow * 0.9),
      max: Math.floor(nDamBaseLow * 1.1),
    }
    healthOrDamage = {
      min: Math.floor(nDamBaseHigh * 0.9),
      max: Math.floor(nDamBaseHigh * 1.1),
    }
  } else if (isConsumable) {
    healthOrDamage = {
      min: Math.floor(low * matmult),
      max: Math.floor(high * matmult),
    }
    healthOrDamageLow = healthOrDamage
  }

  // Powder slots: 1/2/3 based on recipe level range
  let powderSlots = 0
  if (isWeapon || isArmor) {
    if (recipe.level.minimum < 30) powderSlots = 1
    else if (recipe.level.minimum < 70) powderSlots = 2
    else powderSlots = 3
  }

  // Convert rolled IDs to Identification array
  const identifications: Identification[] = []
  for (const [statKey, maxVal] of Object.entries(maxRolls)) {
    const minVal = minRolls[statKey] ?? 0
    if (minVal === 0 && maxVal === 0) continue
    const name = INGRED_ID_TO_ITEM_ID[statKey] || statKey
    identifications.push({
      name,
      min: minVal,
      max: maxVal,
      raw: RAW_IDS.has(statKey),
    })
  }

  return {
    type: recipe.type,
    level: { min: recipe.level.minimum, max: recipe.level.maximum },
    durability: { min: durMin, max: durMax },
    healthOrDamage,
    healthOrDamageLow,
    isWeapon,
    attackSpeed,
    skillReqs,
    identifications,
    powderSlots,
  }
}

// Map crafter attack speed to Item AttackSpeed
const CRAFT_SPD_TO_ITEM_SPD: Record<AttackSpeedCraft, AttackSpeed> = {
  SLOW: 'slow',
  NORMAL: 'normal',
  FAST: 'fast',
}

/** Convert a CraftedItemResult into an Item for use in the builder. */
export function craftedResultToItem(result: CraftedItemResult, name: string): Item {
  const typeMap: Record<string, Item['type']> = {
    HELMET: 'helmet', CHESTPLATE: 'chestplate', LEGGINGS: 'leggings', BOOTS: 'boots',
    SPEAR: 'spear', BOW: 'bow', WAND: 'wand', DAGGER: 'dagger', RELIK: 'relik',
    RING: 'ring', BRACELET: 'bracelet', NECKLACE: 'necklace',
  }

  const itemType = typeMap[result.type] || 'helmet'
  const isWeapon = WEAPON_TYPES.has(result.type)
  const category = isWeapon ? 'weapon'
    : (['ring', 'bracelet', 'necklace'].includes(itemType) ? 'accessory' : 'armor')

  return {
    name,
    type: itemType,
    category,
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
    damage: isWeapon ? {
      neutral: { min: result.healthOrDamage.min, max: result.healthOrDamage.max },
    } : undefined,
    attackSpeed: isWeapon ? CRAFT_SPD_TO_ITEM_SPD[result.attackSpeed] : undefined,
    identifications: result.identifications,
    powderSlots: result.powderSlots,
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
