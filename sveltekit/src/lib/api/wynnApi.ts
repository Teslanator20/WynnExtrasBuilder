const WYNN_PLAYER = import.meta.env.DEV ? '/wynncraft/v3/player' : '/api/wynn-player';

export interface WynnGuild {
	name: string;
	prefix: string;
	rank?: string;
}

export interface WynnPvp {
	kills: number;
	deaths: number;
}

export interface WynnRaids {
	total: number;
	list: Record<string, number>;
}

export interface WynnDungeons {
	total: number;
	list: Record<string, number>;
}

export interface WynnProfession {
	level: number;
	xpPercent: number;
}

export interface WynnCharacter {
	type: string;
	nickname?: string;
	level: number;
	xp: number;
	xpPercent: number;
	wars: number;
	playtime: number;
	mobsKilled: number;
	chestsFound: number;
	blocksWalked: number;
	dungeons: WynnDungeons;
	raids: WynnRaids;
	professions: Record<string, WynnProfession>;
	skillPoints?: {
		strength: number;
		dexterity: number;
		intelligence: number;
		defence: number;
		agility: number;
	};
}

export interface WynnGlobalData {
	wars: number;
	totalLevel: number;
	killedMobs: number;
	chestsFound: number;
	dungeons: WynnDungeons;
	raids: WynnRaids;
	completedQuests: number;
	pvp: WynnPvp;
	playtime?: number;
}

export interface WynnPlayer {
	username: string;
	online: boolean;
	server?: string;
	uuid: string;
	rank?: string;
	rankBadge?: string;
	legacyRankColour?: { main: string; sub: string };
	shortenedRank?: string;
	supportRank?: string;
	firstJoin: string;
	lastJoin: string;
	playtime: number;
	guild?: WynnGuild;
	globalData: WynnGlobalData;
	ranking: Record<string, number | Record<string, number>>;
	publicProfile: boolean;
	characters: Record<string, WynnCharacter>;
}

export async function fetchPlayer(usernameOrUuid: string): Promise<WynnPlayer> {
	const res = await fetch(
		`${WYNN_PLAYER}/${encodeURIComponent(usernameOrUuid)}${import.meta.env.DEV ? '?fullResult' : ''}`,
		{ signal: AbortSignal.timeout(10_000) }
	);
	if (res.status === 404) throw new Error('Player not found');
	if (!res.ok) throw new Error(`Wynncraft API error: ${res.status}`);
	return res.json();
}
