// Wynncraft crafting calculation engine — ported from WynnBuilder's craft.js

import type { CraftingRecipe, CraftingIngredient } from '../data/crafting'
import type { Item, Identification } from '../data/items'

// Consumable skills use consumableIDs.dura instead of itemIDs.dura
const CONSUMABLE_SKILLS = new Set(['COOKING', 'ALCHEMISM', 'SCRIBING'])

// Material tier multipliers: T1=×1.0, T2=×1.25, T3=×1.4
export const MAT_TIER_MULT = [0, 1.0, 1.25, 1.4]
export const MAT_TIER_LABELS = ['', 'T1', 'T2', 'T3']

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
  durability: number
  healthOrDamage: { min: number; max: number }
  skillReqs: { str: number; dex: number; int: number; def: number; agi: number }
  identifications: Identification[]
  powderSlots: number
}

/**
 * Calculate ingredient effectiveness for each slot.
 * Ported directly from WynnBuilder's craft.js initCraftStats().
 *
 * Grid layout (row, col):
 *   [0,0][0,1]   slots 0,1
 *   [1,0][1,1]   slots 2,3
 *   [2,0][2,1]   slots 4,5
 *
 * Each ingredient's posMods modify OTHER slots' effectiveness:
 * - above/under: all slots in the same column above/below (not just immediate)
 * - left/right: only the immediately adjacent slot
 * - touching: all orthogonally adjacent slots
 * - notTouching: all non-adjacent slots (diagonal or 2+ rows away)
 */
function calcEffectiveness(slots: CraftingSlot[]): number[] {
  const eff = [[100, 100], [100, 100], [100, 100]]

  for (let n = 0; n < 6; n++) {
    const ing = slots[n]?.ingredient
    if (!ing) continue

    const row = Math.floor(n / 2)
    const col = n % 2

    // above: all rows above in same column
    if (ing.posMods.above !== 0) {
      for (let k = row - 1; k >= 0; k--) eff[k][col] += ing.posMods.above
    }
    // under: all rows below in same column
    if (ing.posMods.under !== 0) {
      for (let k = row + 1; k < 3; k++) eff[k][col] += ing.posMods.under
    }
    // left: immediately left (only when col==1)
    if (ing.posMods.left !== 0 && col === 1) eff[row][0] += ing.posMods.left
    // right: immediately right (only when col==0)
    if (ing.posMods.right !== 0 && col === 0) eff[row][1] += ing.posMods.right

    // touching: all orthogonally adjacent slots
    if (ing.posMods.touching !== 0) {
      for (let k = 0; k < 3; k++) {
        for (let l = 0; l < 2; l++) {
          const rd = Math.abs(k - row), cd = Math.abs(l - col)
          if ((rd === 1 && cd === 0) || (rd === 0 && cd === 1)) eff[k][l] += ing.posMods.touching
        }
      }
    }
    // notTouching: diagonal + 2+ rows away
    if (ing.posMods.notTouching !== 0) {
      for (let k = 0; k < 3; k++) {
        for (let l = 0; l < 2; l++) {
          const rd = Math.abs(k - row), cd = Math.abs(l - col)
          if (rd > 1 || (rd === 1 && cd === 1)) eff[k][l] += ing.posMods.notTouching
        }
      }
    }
  }

  // Flatten row-major: slot 0=eff[0][0], 1=eff[0][1], 2=eff[1][0], etc.
  return [eff[0][0], eff[0][1], eff[1][0], eff[1][1], eff[2][0], eff[2][1]]
}

/**
 * Calculate craft result matching WynnBuilder exactly.
 * @param matTiers - tier (1-3) for each of the recipe's 2 materials
 */
export function calculateCraft(
  recipe: CraftingRecipe,
  slots: CraftingSlot[],
  matTiers: [number, number] = [1, 1],
): CraftedItemResult {
  // Material tier multiplier: weighted average by amount
  const amounts = [
    recipe.materials[0]?.amount ?? 1,
    recipe.materials[1]?.amount ?? 1,
  ]
  const totalAmount = amounts[0] + amounts[1]
  const t0 = MAT_TIER_MULT[Math.max(1, Math.min(3, matTiers[0]))]
  const t1 = MAT_TIER_MULT[Math.max(1, Math.min(3, matTiers[1]))]
  const matmult = (t0 * amounts[0] + t1 * amounts[1]) / totalAmount

  const effFlat = calcEffectiveness(slots)
  const isConsumable = CONSUMABLE_SKILLS.has(recipe.skill)

  // Base durability scaled by matmult
  let durMin = Math.round(recipe.durability.minimum * matmult)
  let durMax = Math.round(recipe.durability.maximum * matmult)

  const skillReqs = { str: 0, dex: 0, int: 0, def: 0, agi: 0 }
  const idSums: Record<string, [number, number]> = {}

  for (let n = 0; n < 6; n++) {
    const ing = slots[n]?.ingredient
    if (!ing) continue

    const effMult = effFlat[n] / 100

    // Durability: flat add, NOT affected by effectiveness
    const durAdd = isConsumable ? ing.consumableIDs.dura : ing.itemIDs.dura
    durMin += durAdd
    durMax += durAdd

    // Skill reqs: affected by effectiveness, take max across all ingredients
    skillReqs.str = Math.max(skillReqs.str, Math.round(ing.itemIDs.strReq * effMult))
    skillReqs.dex = Math.max(skillReqs.dex, Math.round(ing.itemIDs.dexReq * effMult))
    skillReqs.int = Math.max(skillReqs.int, Math.round(ing.itemIDs.intReq * effMult))
    skillReqs.def = Math.max(skillReqs.def, Math.round(ing.itemIDs.defReq * effMult))
    skillReqs.agi = Math.max(skillReqs.agi, Math.round(ing.itemIDs.agiReq * effMult))

    // Stat IDs: use Math.floor (not round), sort so min<=max
    for (const [key, range] of Object.entries(ing.ids)) {
      const a = Math.floor(range.minimum * effMult)
      const b = Math.floor(range.maximum * effMult)
      if (!idSums[key]) idSums[key] = [0, 0]
      idSums[key][0] += Math.min(a, b)
      idSums[key][1] += Math.max(a, b)
    }
  }

  // Clamp durability to minimum 1, floor
  const durability = Math.max(1, Math.floor(durMax))

  // Health/damage: from recipe scaled by matmult only (NOT durability ratio)
  const healthOrDamage = {
    min: Math.floor(recipe.healthOrDamage.minimum * matmult),
    max: Math.floor(recipe.healthOrDamage.maximum * matmult),
  }

  // Convert IDs to identifications
  const identifications: Identification[] = []
  for (const [key, [lo, hi]] of Object.entries(idSums)) {
    if (lo === 0 && hi === 0) continue
    identifications.push({
      name: INGRED_ID_TO_ITEM_ID[key] || key,
      min: lo,
      max: hi,
      raw: RAW_IDS.has(key),
    })
  }

  // Powder slots based on recipe minimum level
  const powderSlots = recipe.level.minimum < 30 ? 1 : recipe.level.minimum < 70 ? 2 : 3

  return {
    type: recipe.type,
    level: { min: recipe.level.minimum, max: recipe.level.maximum },
    durability,
    healthOrDamage,
    skillReqs,
    identifications,
    powderSlots,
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
    health: !isWeapon && result.healthOrDamage.max > 0 ? result.healthOrDamage.max : undefined,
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
