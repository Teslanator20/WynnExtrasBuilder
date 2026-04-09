// Wynncraft item type definitions

export type ItemCategory = 'weapon' | 'armor' | 'accessory'

export type WeaponType = 'spear' | 'wand' | 'dagger' | 'bow' | 'relik'

export type ArmorType = 'helmet' | 'chestplate' | 'leggings' | 'boots'

export type AccessoryType = 'ring' | 'bracelet' | 'necklace'

export type ItemType = WeaponType | ArmorType | AccessoryType

export type Rarity = 'mythic' | 'fabled' | 'legendary' | 'rare' | 'unique' | 'set' | 'normal' | 'crafted'

export type ClassType = 'warrior' | 'archer' | 'mage' | 'assassin' | 'shaman'

export type AttackSpeed = 'super_slow' | 'very_slow' | 'slow' | 'normal' | 'fast' | 'very_fast' | 'super_fast'

export type Element = 'earth' | 'thunder' | 'water' | 'fire' | 'air'

// Skill point requirements/bonuses
export interface SkillPoints {
  strength: number
  dexterity: number
  intelligence: number
  defense: number
  agility: number
}

// Damage values per element
export interface DamageRange {
  min: number
  max: number
}

export interface ElementalDamage {
  neutral?: DamageRange
  earth?: DamageRange
  thunder?: DamageRange
  water?: DamageRange
  fire?: DamageRange
  air?: DamageRange
}

// Item identifications (stat bonuses)
export interface Identification {
  name: string
  min: number
  max: number
  raw?: boolean // true = flat value, false = percentage
  base?: number // The original unrolled base value (for calculations)
}

// Powder slot info
export interface PowderSlots {
  count: number
}

export type ItemIconFormat = 'attribute' | 'legacy' | 'skin'

export interface AttributeItemIconValue {
  name?: string
  id?: string
}

export type ItemIconValue = string | AttributeItemIconValue

export interface ItemIcon {
  format: ItemIconFormat
  value: ItemIconValue
}

// Main item interface
export interface Item {
  name: string
  displayName?: string
  type: ItemType
  category: ItemCategory
  rarity: Rarity
  level: number
  levelRange?: { min: number; max: number }

  // Requirements
  quest?: string
  classReq?: ClassType
  skillReqs: Partial<SkillPoints>

  // Base stats (armor)
  health?: number
  healthBonus?: number

  // Base stats (weapon)
  damage?: ElementalDamage
  attackSpeed?: AttackSpeed

  // Defense bonuses
  earthDefense?: number
  thunderDefense?: number
  waterDefense?: number
  fireDefense?: number
  airDefense?: number

  // Skill point bonuses
  skillBonuses: Partial<SkillPoints>

  // Identifications (variable stats)
  identifications: Identification[]

  // Powder
  powderSlots: number

  // Set membership
  set?: string

  // Restrictions
  restriction?: 'untradable' | 'quest'

  // Lore
  lore?: string

  // Major IDs
  majorIds?: string[]

  // Raw icon metadata from Wynn item data (normalized for UI resolution)
  icon?: ItemIcon

  // Fixed identifications (no rolling variance)
  fixedID?: boolean

  // Internal ID for encoding
  id: number

  // Remap: old items point to their replacement
  remapID?: number
  // Persistent stub (remap placeholder, hidden from search)
  persistent?: boolean

  // Crafted items flag
  isCrafted?: boolean

  // WynnBuilder crafted encoding source data (ingredient IDs, recipe ID, etc.)
  craftSourceData?: {
    ingredientIds: number[]          // 6 ingredient WB-DB IDs (4000 = empty slot)
    recipeId: number                 // WB recipe DB ID
    materialTiers: [number, number]  // 1-3 for each of the 2 materials
    attackSpeedIndex: number         // 0=SLOW 1=NORMAL 2=FAST (weapon only, else 0)
  }
}

// Parsed item database
export interface ItemDatabase {
  items: Map<string, Item>
  byType: Map<ItemType, Item[]>
  byRarity: Map<Rarity, Item[]>
  weapons: Item[]
  helmets: Item[]
  chestplates: Item[]
  leggings: Item[]
  boots: Item[]
  rings: Item[]
  bracelets: Item[]
  necklaces: Item[]
}

// All known identification names
export const IDENTIFICATION_NAMES = [
  'rawStrength', 'rawDexterity', 'rawIntelligence', 'rawDefence', 'rawAgility',
  'healthRegen', 'rawHealthRegen', 'healthRegenRaw',
  'manaRegen', 'manaSteal',
  'lifeSteal', 'rawLifeSteal',
  'walkSpeed', 'sprint', 'sprintRegen', 'rawSprint',
  'exploding', 'poison', 'thorns', 'reflection',
  'stealing',
  'xpBonus', 'lootBonus', 'lootQuality', 'emeraldStealing',
  'rawHealth', 'healthBonus',
  'earthDamage', 'thunderDamage', 'waterDamage', 'fireDamage', 'airDamage',
  'earthDefence', 'thunderDefence', 'waterDefence', 'fireDefence', 'airDefence',
  'spellDamage', 'rawSpellDamage',
  'mainAttackDamage', 'rawMainAttackDamage',
  'spellCostPct1', 'spellCostRaw1', 'spellCostPct2', 'spellCostRaw2',
  'spellCostPct3', 'spellCostRaw3', 'spellCostPct4', 'spellCostRaw4',
  'attackSpeed',
  'rawAttackSpeed',
  'jumpHeight',
  'soulPointRegen',
  'knockback',
  'slowEnemy',
  'weakenEnemy',
] as const

export type IdentificationName = typeof IDENTIFICATION_NAMES[number]

// Categorize item type
export function getItemCategory(type: ItemType): ItemCategory {
  if (['spear', 'wand', 'dagger', 'bow', 'relik'].includes(type)) return 'weapon'
  if (['helmet', 'chestplate', 'leggings', 'boots'].includes(type)) return 'armor'
  return 'accessory'
}

// Get display name for attack speed
export function getAttackSpeedDisplay(speed: AttackSpeed): string {
  return speed.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

// Empty skill points
export function emptySkillPoints(): SkillPoints {
  return { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
}
