// Classic Minecraft §-code color palette, shared across the /profile pv-ingame
// replica so the same hex is never redefined per component (see DESIGN.md's
// /profile exception — this stays inside the pixel-GUI aesthetic, it just
// centralizes it instead of duplicating it three times).

export const MC_COLORS = {
	red: '#FF5555',
	gold: '#FFAA00',
	yellow: '#FFFF55',
	green: '#55FF55',
	aqua: '#55FFFF',
	blue: '#5599FF',
	lightPurple: '#FF55FF',
	darkPurple: '#AA00AA',
	white: '#FFFFFF',
	gray: '#AAAAAA',
	darkGray: '#555555'
} as const;

export const RANK_COLORS: Record<string, string> = {
	administrator: MC_COLORS.red,
	moderator: MC_COLORS.gold,
	champion: MC_COLORS.yellow,
	hero: MC_COLORS.gold,
	vipplus: MC_COLORS.aqua,
	vip: MC_COLORS.green
};

export function getRankColor(rank?: string) {
	return RANK_COLORS[rank?.toLowerCase() ?? ''] ?? MC_COLORS.gray;
}

export const GUILD_STARS: Record<string, number> = {
	owner: 5,
	chief: 4,
	strategist: 3,
	captain: 2,
	recruiter: 1,
	recruit: 0
};

export const CLASS_COLORS: Record<string, string> = {
	WARRIOR: MC_COLORS.red,
	ARCHER: MC_COLORS.green,
	MAGE: MC_COLORS.blue,
	ASSASSIN: MC_COLORS.gray,
	SHAMAN: MC_COLORS.lightPurple
};

/**
 * Profession level color, tiered by progress toward the cap. Yellow is deliberately
 * not used here — it's reserved for "character is at the level cap" in GeneralTab,
 * so the same color doesn't mean two different things a few pixels apart.
 */
export function getProfessionLevelColor(
	level: number,
	maxLevel: number,
	nearMax = 110,
	started = 50
): string {
	if (level >= maxLevel) return MC_COLORS.lightPurple;
	if (level >= nearMax) return MC_COLORS.gold;
	if (level >= started) return MC_COLORS.white;
	if (level > 0) return MC_COLORS.gray;
	return MC_COLORS.darkGray;
}
