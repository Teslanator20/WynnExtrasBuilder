// Wynncraft tome data

export type TomeType =
  | 'guild_tome'
  | 'dungeon_tome'
  | 'gathering_tome'
  | 'slaying_tome'
  | 'weapon_tome'
  | 'armor_tome'

export type TomeSlot =
  | 'weapon_tome_1'
  | 'armor_tome_1'
  | 'guild_tome_1'
  | 'guild_tome_2'
  | 'guild_tome_3'
  | 'guild_tome_4'
  | 'guild_tome_5'
  | 'guild_tome_6'
  | 'guild_tome_7'
  | 'guild_tome_8'
  | 'guild_tome_9'
  | 'guild_tome_10'
  | 'guild_tome_11'
  | 'guild_tome_12'

export interface Tome {
  name: string
  type: TomeType
  rarity: string
  stats: Record<string, number>
  id: number
}

export const TOME_SLOTS: TomeSlot[] = [
  'weapon_tome_1',
  'armor_tome_1',
  'guild_tome_1',
  'guild_tome_2',
  'guild_tome_3',
  'guild_tome_4',
  'guild_tome_5',
  'guild_tome_6',
  'guild_tome_7',
  'guild_tome_8',
  'guild_tome_9',
  'guild_tome_10',
  'guild_tome_11',
  'guild_tome_12',
]

export function getTomeSlotLabel(slot: TomeSlot): string {
  if (slot === 'weapon_tome_1') return 'Weapon Tome (×2)'
  if (slot === 'armor_tome_1') return 'Armor Tome (×4)'
  if (slot === 'guild_tome_1') return 'Guild Tome'
  if (slot === 'guild_tome_2') return 'Mob XP Tome'
  if (slot === 'guild_tome_3') return 'Dungeon XP Tome'
  if (slot === 'guild_tome_4') return 'Gather XP Tome'
  if (slot === 'guild_tome_5') return 'Lootrun Tome'
  const num = slot.replace('guild_tome_', '')
  return `Guild Tome ${num}`
}
