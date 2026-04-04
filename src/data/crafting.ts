// Wynncraft crafting types

// Source data required to reconstruct a crafted item from WynnBuilder binary encoding
export interface CraftedSourceData {
  ingredientIds: number[]          // 6 ingredient WB-DB IDs (4000 = empty)
  recipeId: number                 // WB recipe DB ID
  materialTiers: [number, number]  // 1-3 for each of 2 materials
  attackSpeedIndex: number         // 0=SLOW 1=NORMAL 2=FAST (last 4 bits; use only for weapons)
}

export type CraftingSkill =
  | 'ARMOURING'
  | 'TAILORING'
  | 'WEAPONSMITHING'
  | 'WOODWORKING'
  | 'JEWELING'
  | 'COOKING'
  | 'ALCHEMISM'
  | 'SCRIBING'

export type CraftingType =
  | 'HELMET' | 'CHESTPLATE' | 'LEGGINGS' | 'BOOTS'
  | 'SPEAR' | 'BOW' | 'WAND' | 'DAGGER' | 'RELIK'
  | 'RING' | 'BRACELET' | 'NECKLACE'
  | 'FOOD' | 'POTION' | 'SCROLL'

export interface CraftingRecipe {
  id: number
  name: string
  type: CraftingType
  skill: CraftingSkill
  materials: { item: string; amount: number }[]
  healthOrDamage: { minimum: number; maximum: number }
  durability: { minimum: number; maximum: number }
  duration: { minimum: number; maximum: number }
  basicDuration: { minimum: number; maximum: number }
  level: { minimum: number; maximum: number }
}

export interface IngredientStatRange {
  minimum: number
  maximum: number
}

export interface CraftingIngredient {
  id: number
  name: string
  displayName: string
  level: number
  skills: CraftingSkill[]
  tier: 0 | 1 | 2 | 3
  ids: Record<string, IngredientStatRange>
  itemIDs: {
    dura: number
    strReq: number
    dexReq: number
    intReq: number
    defReq: number
    agiReq: number
  }
  consumableIDs: {
    dura: number
    charges: number
  }
  posMods: {
    left: number
    right: number
    above: number
    under: number
    touching: number
    notTouching: number
  }
}

// Which crafting types map to equipment builder slots
export const EQUIPPABLE_TYPES = new Set<CraftingType>([
  'HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS',
  'SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK',
  'RING', 'BRACELET', 'NECKLACE',
])

export const SKILL_LABELS: Record<CraftingSkill, string> = {
  ARMOURING: 'Armouring',
  TAILORING: 'Tailoring',
  WEAPONSMITHING: 'Weaponsmithing',
  WOODWORKING: 'Woodworking',
  JEWELING: 'Jeweling',
  COOKING: 'Cooking',
  ALCHEMISM: 'Alchemism',
  SCRIBING: 'Scribing',
}

export const TYPE_LABELS: Record<CraftingType, string> = {
  HELMET: 'Helmet',
  CHESTPLATE: 'Chestplate',
  LEGGINGS: 'Leggings',
  BOOTS: 'Boots',
  SPEAR: 'Spear',
  BOW: 'Bow',
  WAND: 'Wand',
  DAGGER: 'Dagger',
  RELIK: 'Relik',
  RING: 'Ring',
  BRACELET: 'Bracelet',
  NECKLACE: 'Necklace',
  FOOD: 'Food',
  POTION: 'Potion',
  SCROLL: 'Scroll',
}

// Stat display names for ingredient IDs — keys MUST match the raw API keys in ing.ids
export const INGRED_STAT_LABELS: Record<string, string> = {
  hpBonus: 'HP',
  hprPct: 'HP Regen %',
  hprRaw: 'HP Regen Raw',
  mr: 'Mana Regen',
  ms: 'Mana Steal',
  ls: 'Life Steal',
  spd: 'Walk Speed',
  poison: 'Poison',
  thorns: 'Thorns %',
  ref: 'Reflection %',
  expd: 'Exploding %',
  jh: 'Jump Height',
  sprint: 'Sprint',
  sprintReg: 'Sprint Regen',
  spRegen: 'Soul Point Regen',
  lb: 'Loot Bonus %',
  lq: 'Loot Quality %',
  eSteal: 'Emerald Stealing %',
  xpb: 'XP Bonus %',
  damPct: 'Damage %',
  nDamRaw: 'Neutral Damage Raw',
  eDamPct: 'Earth Damage %',
  tDamPct: 'Thunder Damage %',
  wDamPct: 'Water Damage %',
  fDamPct: 'Fire Damage %',
  aDamPct: 'Air Damage %',
  eDefPct: 'Earth Defence %',
  tDefPct: 'Thunder Defence %',
  wDefPct: 'Water Defence %',
  fDefPct: 'Fire Defence %',
  aDefPct: 'Air Defence %',
  str: 'Strength',
  dex: 'Dexterity',
  int: 'Intelligence',
  def: 'Defence',
  agi: 'Agility',
  sdPct: 'Spell Damage %',
  sdRaw: 'Spell Damage Raw',
  mdPct: 'Main Attack Damage %',
  mdRaw: 'Main Attack Damage Raw',
  critDamPct: 'Crit Damage %',
  kb: 'Knockback %',
  weakenEnemy: 'Weaken Enemy %',
  slowEnemy: 'Slow Enemy %',
  healPct: 'Healing Bonus %',
  spRaw1: 'Spell 1 Cost',
  spRaw2: 'Spell 2 Cost',
  spRaw3: 'Spell 3 Cost',
  spRaw4: 'Spell 4 Cost',
  spPct1: 'Spell 1 Cost %',
  spPct2: 'Spell 2 Cost %',
  spPct3: 'Spell 3 Cost %',
  spPct4: 'Spell 4 Cost %',
  atkTier: 'Attack Speed',
  maxMana: 'Max Mana',
  gSpd: 'Gather Speed',
  gXp: 'Gather XP',
  rDamPct: 'Rainbow Damage %',
  rDefPct: 'Rainbow Defence %',
  aDamRaw: 'Air Damage Raw',
  tDamRaw: 'Thunder Damage Raw',
  wDamRaw: 'Water Damage Raw',
  fDamRaw: 'Fire Damage Raw',
  nMdRaw: 'Neutral Main Attack Raw',
  eMdRaw: 'Earth Main Attack Raw',
  tMdRaw: 'Thunder Main Attack Raw',
  wMdRaw: 'Water Main Attack Raw',
  fMdRaw: 'Fire Main Attack Raw',
  eSdPct: 'Earth Spell Damage %',
  eSdRaw: 'Earth Spell Damage Raw',
  aSdPct: 'Air Spell Damage %',
  fSdPct: 'Fire Spell Damage %',
  fSdRaw: 'Fire Spell Damage Raw',
  wSdPct: 'Water Spell Damage %',
  wSdRaw: 'Water Spell Damage Raw',
  aMdRaw: 'Air Main Attack Raw',
  aSdRaw: 'Air Spell Damage Raw',
  eDamRaw: 'Earth Damage Raw',
  tSdRaw: 'Thunder Spell Damage Raw',
  nDamPct: 'Neutral Damage %',
  rSdPct: 'Elemental Spell Dmg %',
  mainAttackRange: 'Main Attack Range',
}
