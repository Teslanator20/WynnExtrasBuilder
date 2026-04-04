// Wynncraft crafting calculation engine
// 1:1 port from WynnBuilder's craft.js (wynnbuilder.github.io/js/craft.js)

import type { CraftingRecipe, CraftingIngredient, CraftedSourceData } from '../data/crafting'
import type { Item, Identification, AttackSpeed } from '../data/items'

export type AttackSpeedCraft = 'SLOW' | 'NORMAL' | 'FAST'
export type CraftCategory = 'weapon' | 'armor' | 'accessory' | 'consumable'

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
  hpBonus: 'healthBonus',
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
  atkTier: 'rawAttackSpeed',
  rDamPct: 'rainbowDamage',
  rDefPct: 'rDefPct',
  rSdPct: 'rainbowSpellDamage',
  nDamPct: 'nDamPct',
  mainAttackRange: 'mainAttackRange',
  maxMana: 'maxMana',
  gSpd: 'gatherSpeed',
  gXp: 'gatherXpBonus',
}

const RAW_IDS = new Set([
  'sdRaw', 'mdRaw', 'mr', 'ms', 'ls', 'hprRaw', 'poison', 'jh', 'spRaw1', 'spRaw2', 'spRaw3', 'spRaw4',
  'nDamRaw', 'str', 'dex', 'int', 'def', 'agi', 'hpBonus', 'atkTier',
  'aDamRaw', 'eDamRaw', 'fDamRaw', 'tDamRaw', 'wDamRaw',
  'aMdRaw', 'eMdRaw', 'fMdRaw', 'nMdRaw', 'tMdRaw', 'wMdRaw',
  'aSdRaw', 'eSdRaw', 'fSdRaw', 'tSdRaw', 'wSdRaw',
  'maxMana',
])

const WEAPON_TYPES = new Set(['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK'])
const ARMOR_TYPES = new Set(['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'])
const CONSUMABLE_TYPES = new Set(['POTION', 'SCROLL', 'FOOD'])
const ACCESSORY_TYPES = new Set(['RING', 'BRACELET', 'NECKLACE'])

export interface CraftingSlot {
  ingredient: CraftingIngredient | null
}

export interface CraftedItemResult {
  type: string
  category: CraftCategory
  level: { min: number; max: number }
  // durability [min, max] — only meaningful for non-consumables
  durability: { min: number; max: number }
  // duration [min, max] — only for consumables (replaces durability)
  duration: { min: number; max: number }
  // charges — only for consumables
  charges: number
  // Armor: hp (high) and hpLow (low). Weapon: nDam (high ±10%). Accessory/Consumable: 0
  hp: number
  hpLow: number
  // Weapon: nDam high ±10% range
  nDam: { min: number; max: number }
  // Weapon: nDamLow low ±10% range
  nDamLow: { min: number; max: number }
  attackSpeed: AttackSpeedCraft
  skillReqs: { str: number; dex: number; int: number; def: number; agi: number }
  identifications: Identification[]
  powderSlots: number
}

/**
 * Compute per-slot ingredient effectiveness for the 3×2 ingredient grid.
 * 1:1 port of the effectiveness loop in WynnBuilder's Craft.initCraftStats().
 */
function calcEffectiveness(slots: CraftingSlot[]): number[] {
  const eff: number[][] = [[100, 100], [100, 100], [100, 100]]

  for (let n = 0; n < 6; n++) {
    const ing = slots[n]?.ingredient
    if (!ing) continue

    const i = Math.floor(n / 2)
    const j = n % 2

    const { above, under, left, right, touching, notTouching } = ing.posMods

    if (above !== 0) {
      for (let k = i - 1; k > -1; k--) eff[k][j] += above
    }
    if (under !== 0) {
      for (let k = i + 1; k < 3; k++) eff[k][j] += under
    }
    if (left !== 0 && j === 1) eff[i][0] += left
    if (right !== 0 && j === 0) eff[i][1] += right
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

  return [eff[0][0], eff[0][1], eff[1][0], eff[1][1], eff[2][0], eff[2][1]]
}

/**
 * Calculate crafted item stats — 1:1 port of WynnBuilder Craft.initCraftStats().
 */
export function calculateCraft(
  recipe: CraftingRecipe,
  slots: CraftingSlot[],
  materialTiers: [number, number] = [1, 1],
  attackSpeed: AttackSpeedCraft = 'NORMAL',
  durabilityBonus: number = 0,
): CraftedItemResult {
  const effFlat = calcEffectiveness(slots)

  const isWeapon = WEAPON_TYPES.has(recipe.type)
  const isArmor = ARMOR_TYPES.has(recipe.type)
  const isConsumable = CONSUMABLE_TYPES.has(recipe.type)
  const isAccessory = ACCESSORY_TYPES.has(recipe.type)

  // Determine category exactly like WynnBuilder
  let category: CraftCategory = 'armor'
  if (isWeapon) category = 'weapon'
  else if (isConsumable) category = 'consumable'
  else if (isAccessory) category = 'accessory'

  // Material multiplier: weighted average by material amounts
  const amounts = recipe.materials.map(m => m.amount)
  const totalAmount = amounts[0] + amounts[1]
  const matmult = (TIER_TO_MULT[materialTiers[0]] * amounts[0] +
                   TIER_TO_MULT[materialTiers[1]] * amounts[1]) / totalAmount

  // Check if all slots are empty (allNone) — used for consumable special case
  const allNone = slots.every(s => s.ingredient === null)

  // Initialize durability from recipe (both consumable and non-consumable have this initially)
  let durability = { min: recipe.durability.minimum, max: recipe.durability.maximum }

  // Initialize duration from recipe (only consumables have this data)
  let duration = { min: recipe.duration.minimum, max: recipe.duration.maximum }

  // Charges: based on recipe level, consumables with no ingredients always get 3
  let charges = 0
  if (isConsumable) {
    if (allNone) {
      charges = 3
    } else if (recipe.level.minimum < 30) {
      charges = 1
    } else if (recipe.level.minimum < 70) {
      charges = 2
    } else {
      charges = 3
    }
  }

  // Powder slots: only weapons and armor
  let powderSlots = 0
  if (isWeapon || isArmor) {
    if (recipe.level.minimum < 30) powderSlots = 1
    else if (recipe.level.minimum < 70) powderSlots = 2
    else powderSlots = 3
  }

  // hp and nDam: initialized to 0, set per category below
  let hp = 0
  let hpLow = 0
  let nDam = { min: 0, max: 0 }
  let nDamLow = { min: 0, max: 0 }

  const low = recipe.healthOrDamage.minimum
  const high = recipe.healthOrDamage.maximum

  // --- Apply matmult to durability/duration and set hp/nDam per category ---
  // WynnBuilder: consumables get duration scaled, non-consumables get durability scaled
  if (isConsumable) {
    if (allNone) {
      // allNone: use basicDuration as base (matches WynnBuilder), show hp from recipe
      hp = Math.floor(high * matmult)
      hpLow = Math.floor(low * matmult)
      duration = { min: recipe.basicDuration.minimum, max: recipe.basicDuration.maximum }
    }
    // Duration always scaled by matmult
    duration = {
      min: Math.round(duration.min * matmult),
      max: Math.round(duration.max * matmult),
    }
    // Consumable durability is NOT matmult-scaled
  } else {
    // Non-consumable: durability scaled by matmult
    durability = {
      min: Math.round(durability.min * matmult),
      max: Math.round(durability.max * matmult),
    }
  }

  if (isWeapon) {
    // Weapon: attack speed ratio then ±10% spread
    let ratio = 2.05
    if (attackSpeed === 'SLOW') ratio /= 1.5
    else if (attackSpeed === 'NORMAL') ratio = 1
    else if (attackSpeed === 'FAST') ratio /= 2.5

    const nDamBaseLow = Math.floor(Math.floor(low * matmult) * ratio)
    const nDamBaseHigh = Math.floor(Math.floor(high * matmult) * ratio)

    nDamLow = {
      min: Math.floor(nDamBaseLow * 0.9),
      max: Math.floor(nDamBaseLow * 1.1),
    }
    nDam = {
      min: Math.floor(nDamBaseHigh * 0.9),
      max: Math.floor(nDamBaseHigh * 1.1),
    }
  } else if (isArmor) {
    // Armor: hp = floor(high*matmult), hpLow = floor(low*matmult)
    hp = Math.floor(high * matmult)
    hpLow = Math.floor(low * matmult)
  }
  // Accessory: no hp, no damage (stays 0)
  // Consumable with ingredients: no hp (stays 0, already handled above for allNone)

  // --- Apply ingredient effects ---
  const skillReqs = { str: 0, dex: 0, int: 0, def: 0, agi: 0 }
  const minRolls: Record<string, number> = {}
  const maxRolls: Record<string, number> = {}

  for (let n = 0; n < 6; n++) {
    const ing = slots[n]?.ingredient
    if (!ing) continue

    const effMult = parseFloat((effFlat[n] / 100).toFixed(2))

    // itemIDs: WynnBuilder logic —
    // if key !== "dura" AND not consumable → apply as skill req (scaled by effectiveness)
    // else → add to durability FLAT (no effectiveness)
    // For consumables, ALL itemIDs go to durability (including req keys, though they're 0)
    if (!isConsumable) {
      skillReqs.str = Math.round(skillReqs.str + ing.itemIDs.strReq * effMult)
      skillReqs.dex = Math.round(skillReqs.dex + ing.itemIDs.dexReq * effMult)
      skillReqs.int = Math.round(skillReqs.int + ing.itemIDs.intReq * effMult)
      skillReqs.def = Math.round(skillReqs.def + ing.itemIDs.defReq * effMult)
      skillReqs.agi = Math.round(skillReqs.agi + ing.itemIDs.agiReq * effMult)
    }
    // dura always goes to durability (flat, no effectiveness)
    durability.min += ing.itemIDs.dura
    durability.max += ing.itemIDs.dura

    // consumableIDs: dura → duration, charges → charges (no effectiveness)
    duration.min += ing.consumableIDs.dura
    duration.max += ing.consumableIDs.dura
    charges += ing.consumableIDs.charges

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

  // Apply flat durability bonus (e.g. beta level 115 = +60)
  if (durabilityBonus !== 0) {
    durability.min += durabilityBonus
    durability.max += durabilityBonus
  }

  // Clamp durability: floor and ≥ 1
  durability.min = Math.max(1, Math.floor(durability.min))
  durability.max = Math.max(1, Math.floor(durability.max))

  // Clamp duration: min 10 (unless allNone)
  if (!allNone) {
    if (duration.min < 10) duration.min = 10
    if (duration.max < 10) duration.max = 10
  }

  // Clamp charges: min 1
  if (isConsumable && charges < 1) charges = 1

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
    category,
    level: { min: recipe.level.minimum, max: recipe.level.maximum },
    durability,
    duration,
    charges,
    hp,
    hpLow,
    nDam,
    nDamLow,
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

// Default icon names for crafted items (armor → local textures, others → CDN)
const CRAFTED_ICON_NAMES: Record<string, string> = {
  helmet: 'helmet.iron', chestplate: 'chestplate.iron',
  leggings: 'leggings.iron', boots: 'boots.iron',
  spear: 'spear.basicWood', bow: 'bow.basicWood',
  wand: 'wand.basicWood', dagger: 'dagger.basicWood', relik: 'relik.basicWood',
  ring: 'ring.basicGold', bracelet: 'bracelet.basicGold', necklace: 'necklace.basicIron',
}

/** Convert a CraftedItemResult into an Item for use in the builder. */
export function craftedResultToItem(result: CraftedItemResult, name: string, craftSourceData?: CraftedSourceData): Item {
  const typeMap: Record<string, Item['type']> = {
    HELMET: 'helmet', CHESTPLATE: 'chestplate', LEGGINGS: 'leggings', BOOTS: 'boots',
    SPEAR: 'spear', BOW: 'bow', WAND: 'wand', DAGGER: 'dagger', RELIK: 'relik',
    RING: 'ring', BRACELET: 'bracelet', NECKLACE: 'necklace',
  }

  const itemType = typeMap[result.type] || 'helmet'
  const isWeapon = result.category === 'weapon'
  const category = isWeapon ? 'weapon'
    : (['ring', 'bracelet', 'necklace'].includes(itemType) ? 'accessory' : 'armor')

  const iconName = CRAFTED_ICON_NAMES[itemType]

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
    skillBonuses: (() => {
      const get = (n: string) => { const id = result.identifications.find(i => i.name === n); return id ? id.max : undefined }
      return {
        strength: get('rawStrength'),
        dexterity: get('rawDexterity'),
        intelligence: get('rawIntelligence'),
        defense: get('rawDefence'),
        agility: get('rawAgility'),
      }
    })(),
    health: result.category === 'armor' ? result.hp : undefined,
    damage: isWeapon ? {
      neutral: { min: result.nDam.min, max: result.nDam.max },
    } : undefined,
    attackSpeed: isWeapon ? CRAFT_SPD_TO_ITEM_SPD[result.attackSpeed] : undefined,
    identifications: result.identifications,
    powderSlots: result.powderSlots,
    icon: iconName ? { format: 'attribute', value: { name: iconName } } : undefined,
    id: -1,
    isCrafted: true,
    craftSourceData,
  }
}

const CRAFT_SPD_INDEX_TO_CRAFT_SPD: AttackSpeedCraft[] = ['SLOW', 'NORMAL', 'FAST']

/**
 * Reconstruct a crafted Item from WynnBuilder source data (e.g. decoded from a CR- hash).
 * Returns null if the recipe or any required ingredient can't be found.
 */
export function reconstructCraftedItem(
  data: CraftedSourceData,
  recipes: CraftingRecipe[],
  ingredients: CraftingIngredient[],
  namePrefix?: string,
): Item | null {
  const recipe = recipes.find(r => r.id === data.recipeId)
  if (!recipe) return null

  const ingredById = new Map(ingredients.map(i => [i.id, i]))
  const slots: CraftingSlot[] = data.ingredientIds.map(id => ({
    ingredient: id === 4000 ? null : (ingredById.get(id) ?? null),
  }))

  const attackSpeed = CRAFT_SPD_INDEX_TO_CRAFT_SPD[data.attackSpeedIndex] ?? 'NORMAL'
  const result = calculateCraft(recipe, slots, data.materialTiers, attackSpeed)
  const ingredientName = namePrefix ?? slots.find(s => s.ingredient !== null)?.ingredient?.name
  // When no ingredient name is available, fall back to stat-based naming from the calculated result
  const name = craftedItemName(recipe, ingredientName, ingredientName === undefined ? result.identifications : undefined)
  return craftedResultToItem(result, name, data)
}

// Short display names for crafted item auto-naming when no ingredient is found
const STAT_SHORT: Record<string, string> = {
  spellDamage:         'SpD%',
  rawSpellDamage:      'SpD+',
  mainAttackDamage:    'MAD%',
  rawMainAttackDamage: 'MAD+',
  walkSpeed:           'Spd',
  manaRegen:           'MR',
  manaSteal:           'MS',
  lifeSteal:           'LS',
  healthRegen:         'HR%',
  rawHealthRegen:      'HR+',
  healthBonus:         'HP',
  xpBonus:             'XP',
  lootBonus:           'Loot',
  exploding:           'Expl',
  poison:              'Psn',
  thorns:              'Thrn',
  reflection:          'Refl',
  criticalDamageBonus: 'Crit',
  healingBonus:        'Heal',
  rawNeutralDamage:    'NDmg',
  rawStrength:         'Str',
  rawDexterity:        'Dex',
  rawIntelligence:     'Int',
  rawDefence:          'Def',
  rawAgility:          'Agi',
  earthDamage:         'EDmg',
  thunderDamage:       'TDmg',
  waterDamage:         'WDmg',
  fireDamage:          'FDmg',
  airDamage:           'ADmg',
  damageBonus:         'Dmg%',
}

/**
 * Generate a crafted item name.
 * - If `firstIngredientName` is provided: "{ingredient} {Type}" e.g. "Divzer Ring"
 * - If `identifications` is provided (no ingredient): top 2 stats + type e.g. "SpD% Int Wand"
 * - Fallback: "Crafted {Type}"
 */
export function craftedItemName(
  recipe: CraftingRecipe,
  firstIngredientName?: string,
  identifications?: import('../data/items').Identification[],
): string {
  const type = recipe.type.charAt(0) + recipe.type.slice(1).toLowerCase()
  if (firstIngredientName) return `${firstIngredientName} ${type}`
  if (identifications && identifications.length > 0) {
    const top = [...identifications]
      .filter(id => Math.abs(id.max) > 0)
      .sort((a, b) => Math.abs(b.max) - Math.abs(a.max))
      .slice(0, 2)
      .map(id => STAT_SHORT[id.name])
      .filter(Boolean)
    if (top.length > 0) return `${top.join(' ')} ${type}`
  }
  return `Crafted ${type}`
}

// Ingredient tier XP multipliers (t0–t3): from prof calculator spreadsheet
const ING_TIER_XP_MULT = [1.0, 1.25, 1.75, 2.5]

// Material tier XP multipliers (index = tier 1–3)
const MAT_TIER_XP_MULT = [0, 1.0, 2.0, 4.0]

/**
 * Two decay schedules from the prof calculator spreadsheet:
 *   'dernic' — lv 103–105 recipes (Dernic materials): decay starts at level 114
 *   'sky'    — lv 100–103 recipes (Voidstone/Sky materials): decay starts at level 111
 * Both drop 0.04 per level and floor at 0.60.
 */
export type CraftMaterialType = 'dernic' | 'sky'

function xpDecayMultiplier(professionLevel: number, matType: CraftMaterialType): number {
  const decayStart = matType === 'sky' ? 110 : 113
  if (professionLevel <= decayStart) return 1.0
  return Math.max(0.6, 1.0 - (professionLevel - decayStart) * 0.04)
}

/** Auto-detect material type from recipe materials. */
export function detectCraftMaterialType(recipe: CraftingRecipe): CraftMaterialType {
  const mat = recipe.materials[0]?.item ?? ''
  return mat.includes('Dernic') ? 'dernic' : 'sky'
}

/** Weighted material tier multiplier (matches spreadsheet E11). */
export function computeMatMult(materialTiers: [number, number], recipe: CraftingRecipe | null): number {
  const m1 = MAT_TIER_XP_MULT[materialTiers[0]] ?? 1.0
  if (!recipe || recipe.materials.length < 2) return m1
  const m2 = MAT_TIER_XP_MULT[materialTiers[1]] ?? 1.0
  const a1 = recipe.materials[0].amount
  const a2 = recipe.materials[1].amount
  return (m1 * a1 + m2 * a2) / (a1 + a2)
}

/** Sum of per-slot XP base contributions (no decay / mat / bonus applied). */
export function computeIngBase(slots: CraftingSlot[]): number {
  let base = 0
  for (const slot of slots) {
    if (!slot.ingredient) continue
    base += (slot.ingredient.level * 648.5 + 19700) / 7.2 * ING_TIER_XP_MULT[slot.ingredient.tier ?? 0]
  }
  return base
}

/** ingBase for 6 full slots all at the same level and tier (for t2/t3 estimates). */
export function computeIngBaseFullTier(recipeMaxLevel: number, tier: number): number {
  return 6 * (recipeMaxLevel * 648.5 + 19700) / 7.2 * ING_TIER_XP_MULT[tier]
}

// Cumulative effective XP tables (from prof calculator spreadsheet, column F/I).
// cumul_effxp[L] = total effxp accumulated through level L (i.e. cost to reach L+1 from level 1).
// To go from level A to level B: crafts = ceil((cumul[B] - cumul[A]) / (ingBase * 0.6 * matMult * bonus))
const CUMUL_EFFXP: Record<CraftMaterialType, Record<number, number>> = {
  dernic: {
    99: 10617864, 100: 11839054.2, 101: 13200682.2, 102: 14718898.8,
    103: 16411711.2, 104: 18299198.4, 105: 20403747.6, 106: 22750321.2,
    107: 25366752, 108: 28284073.8, 109: 31536888.6, 110: 35163778.2,
    111: 39207761.4, 112: 43716804, 113: 48744387.6, 114: 54583717.6,
    115: 61377652.6, 116: 69297220.33, 117: 78548031.04, 118: 89378418.79,
    119: 102089875.9, 120: 117050556.7, 121: 134712961.4, 122: 155637394.2,
    123: 180523521.2, 124: 208271555.2, 125: 239210614.2, 126: 273707667.2,
    127: 312171883.2, 128: 355059486.2, 129: 402879166.2, 130: 456198111.2,
    131: 515648736.2, 132: 581936185.2,
  },
  sky: {
    99: 6370718.4, 100: 7591908.6, 101: 8953536.6, 102: 10471753.2,
    103: 12164565.6, 104: 14052052.8, 105: 16156602, 106: 18503175.6,
    107: 21119606.4, 108: 24036928.2, 109: 27289743, 110: 30916632.6,
    111: 35129115.1, 112: 40030248.36, 113: 45743411.54, 114: 52416931.54,
    115: 60229956.79, 116: 69399982.58, 117: 80192595.08, 118: 92934227.73,
    119: 108029083, 120: 125981900, 121: 145999292, 122: 168318687,
    123: 193204814, 124: 220952848, 125: 251891907, 126: 286388960,
    127: 324853176, 128: 367740779, 129: 415560459, 130: 468879404,
    131: 528330029, 132: 594617478,
  },
}

/**
 * Estimate number of crafts needed to go from fromLevel to toLevel.
 * Uses the same formula as the prof calculator spreadsheet:
 *   crafts = ceil((cumul_effxp[to] - cumul_effxp[from]) / (ingBase × 0.6 × matMult × bonus))
 */
export function estimateCraftsToLevel(
  fromLevel: number,
  toLevel: number,
  ingBase: number,
  matMult: number,
  bonusMult: number,
  matType: CraftMaterialType,
): number | null {
  if (fromLevel >= toLevel || toLevel > 132 || ingBase <= 0) return null
  const table = CUMUL_EFFXP[matType]
  const cumFrom = table[fromLevel]
  const cumTo = table[toLevel]
  if (cumFrom == null || cumTo == null) return null
  const maxDecayXpPerCraft = ingBase * 0.6 * matMult * bonusMult
  if (maxDecayXpPerCraft <= 0) return null
  return Math.ceil((cumTo - cumFrom) / maxDecayXpPerCraft)
}

/**
 * Estimate profession XP gained from a craft.
 * Formula from the Wynncraft prof calculator spreadsheet (exact for 6 same-level ingredients;
 * linear scaling assumed for mixed levels — accurate within server-side randomness ~±10%).
 */
export function estimateCraftXp(
  slots: CraftingSlot[],
  professionLevel = 1,
  recipe: CraftingRecipe | null = null,
  materialTiers: [number, number] = [1, 1],
  matType: CraftMaterialType = 'dernic',
  bonusMult = 1.0,
): number {
  const ingBase = computeIngBase(slots)
  if (ingBase === 0) return 0
  const decay = xpDecayMultiplier(professionLevel, matType)
  const matMult = computeMatMult(materialTiers, recipe)
  return Math.round(ingBase * decay * matMult * bonusMult)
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
