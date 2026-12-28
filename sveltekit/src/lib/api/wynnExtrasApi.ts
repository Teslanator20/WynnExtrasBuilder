// In dev, Vite proxies /wynnextras → https://wynnextras.com (vite.config.ts)
// In production, requests go through /api/wynnextras Vercel serverless proxy
const WYNNEXTRAS_BASE = import.meta.env.DEV ? '/wynnextras' : '/api/wynnextras';

// Module-level cache — survives component mount/unmount, cleared only on hard refresh
const cache = new Map<string, Promise<unknown>>();

export interface Gambit {
	name: string;
	description: string;
}

export interface RaidAspect {
	name: string;
	rarity: 'Mythic' | 'Fabled' | 'Legendary';
}

export interface LootrunItem {
	name: string;
	rarity: string;
	shiny?: boolean;
}

export interface PlayerAspect {
	name: string;
	amount: number;
	rarity?: string; // Some API versions include rarity
}

export type RaidType = 'NOTG' | 'NOL' | 'TCC' | 'TNA';
export type LootrunType = 'SE' | 'SI' | 'MH' | 'CORK' | 'COTL';

export function fetchGambits(): Promise<Gambit[]> {
	const key = 'gambits';
	if (!cache.has(key)) {
		cache.set(
			key,
			fetch(`${WYNNEXTRAS_BASE}/gambit`)
				.then((res) => {
					if (!res.ok) throw new Error(`Failed to fetch gambits: ${res.status}`);
					return res.json();
				})
				.then((data) => (Array.isArray(data) ? data : (data.gambits ?? [])))
				.catch((err) => {
					cache.delete(key);
					throw err;
				})
		);
	}
	return cache.get(key) as Promise<Gambit[]>;
}

export function fetchRaidPool(raidType: RaidType): Promise<{ aspects: RaidAspect[] }> {
	const key = `raid-${raidType}`;
	if (!cache.has(key)) {
		cache.set(
			key,
			fetch(`${WYNNEXTRAS_BASE}/raid/loot-pool?raidType=${raidType}`)
				.then((res) => {
					if (!res.ok) throw new Error(`Failed to fetch raid pool: ${res.status}`);
					return res.json();
				})
				.catch((err) => {
					cache.delete(key);
					throw err;
				})
		);
	}
	return cache.get(key) as Promise<{ aspects: RaidAspect[] }>;
}

export function fetchLootrunPool(lootrunType: LootrunType): Promise<{ items: LootrunItem[] }> {
	const key = `lootrun-${lootrunType}`;
	if (!cache.has(key)) {
		cache.set(
			key,
			fetch(`${WYNNEXTRAS_BASE}/lootrun/loot-pool?lootrunType=${lootrunType}`)
				.then((res) => {
					if (!res.ok) throw new Error(`Failed to fetch lootrun pool: ${res.status}`);
					return res.json();
				})
				.catch((err) => {
					cache.delete(key);
					throw err;
				})
		);
	}
	return cache.get(key) as Promise<{ items: LootrunItem[] }>;
}

export async function fetchPlayerAspects(uuid: string): Promise<{ aspects: PlayerAspect[] }> {
	const cleanUuid = uuid.replace(/-/g, '');
	if (!/^[0-9a-f]{32}$/i.test(cleanUuid)) throw new Error('Invalid UUID format');
	const res = await fetch(
		`${WYNNEXTRAS_BASE}/aspects?playerUuid=${encodeURIComponent(cleanUuid)}`,
		{ signal: AbortSignal.timeout(10_000) }
	);
	if (!res.ok) throw new Error(`Failed to fetch player aspects: ${res.status}`);
	return res.json();
}
