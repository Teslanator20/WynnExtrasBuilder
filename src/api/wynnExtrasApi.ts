// In dev, route through Vite proxy to avoid CORS (/wynnextras → https://wynnextras.com)
// In production, direct requests require CORS headers on the wynnextras server
const WYNNEXTRAS_BASE = import.meta.env.DEV ? '/wynnextras' : 'https://wynnextras.com'

export interface Gambit {
  name: string
  description: string
}

export interface RaidAspect {
  name: string
  rarity: 'Mythic' | 'Fabled' | 'Legendary'
}

export interface LootrunItem {
  name: string
  rarity: string
  shiny?: boolean
}

export interface PlayerAspect {
  name: string
  amount: number
}

export type RaidType = 'NOTG' | 'NOL' | 'TCC' | 'TNA'
export type LootrunType = 'SE' | 'SI' | 'MH' | 'CORK' | 'COTL'

export async function fetchGambits(): Promise<Gambit[]> {
  const res = await fetch(`${WYNNEXTRAS_BASE}/gambit`)
  if (!res.ok) throw new Error(`Failed to fetch gambits: ${res.status}`)
  const data = await res.json()
  // API returns { gambits: [...] } wrapper
  return Array.isArray(data) ? data : (data.gambits ?? [])
}

export async function fetchRaidPool(raidType: RaidType): Promise<{ aspects: RaidAspect[] }> {
  const res = await fetch(`${WYNNEXTRAS_BASE}/raid/loot-pool?raidType=${raidType}`)
  if (!res.ok) throw new Error(`Failed to fetch raid pool: ${res.status}`)
  return res.json()
}

export async function fetchLootrunPool(lootrunType: LootrunType): Promise<{ items: LootrunItem[] }> {
  const res = await fetch(`${WYNNEXTRAS_BASE}/lootrun/loot-pool?lootrunType=${lootrunType}`)
  if (!res.ok) throw new Error(`Failed to fetch lootrun pool: ${res.status}`)
  return res.json()
}

export async function fetchPlayerAspects(uuid: string): Promise<{ aspects: PlayerAspect[] }> {
  const cleanUuid = uuid.replace(/-/g, '')
  const res = await fetch(`${WYNNEXTRAS_BASE}/aspects?playerUuid=${cleanUuid}`)
  if (!res.ok) throw new Error(`Failed to fetch player aspects: ${res.status}`)
  return res.json()
}
