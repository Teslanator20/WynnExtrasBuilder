// Number formatting utilities
import { idRound } from '../data/parser';

export function formatNumber(n: number): string {
	if (Math.abs(n) >= 1_000_000) {
		return (n / 1_000_000).toFixed(1) + 'M';
	}
	if (Math.abs(n) >= 1_000) {
		return (n / 1_000).toFixed(1) + 'K';
	}
	return n.toString();
}

export function formatStat(value: number, suffix = ''): string {
	const sign = value > 0 ? '+' : '';
	return `${sign}${value}${suffix}`;
}

export function formatPercent(value: number): string {
	return formatStat(value, '%');
}

// Relative time from a millisecond timestamp, e.g. "5m ago", "2d ago".
export function timeAgo(ts: number): string {
	const d = Date.now() - ts;
	if (d < 60_000) return 'just now';
	if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
	if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
	return `${Math.floor(d / 86_400_000)}d ago`;
}

export function formatRange(min: number, max: number): string {
	return `${min}-${max}`;
}

export function formatDamage(min: number, max: number): string {
	return `${formatNumber(min)}-${formatNumber(max)}`;
}

// Compact chart-axis formatter: single k-suffix threshold, no M tier.
// Distinct on purpose from formatNumber (which has an M tier and uses
// uppercase K) — this is what the history-chart y-axes render.
export function formatCompactNumber(n: number): string {
	if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}k`;
	return String(n);
}

// ID reroll cost by rarity — exact WynnBuilder formulas
// Returns cost in emeralds (LE = Liquid Emeralds)
const REROLL_FORMULAS: Record<string, { mult: number; base: number }> = {
	unique: { mult: 0.5, base: 3 },
	rare: { mult: 1.2, base: 8 },
	legendary: { mult: 4.5, base: 12 },
	fabled: { mult: 12, base: 26 },
	mythic: { mult: 18, base: 90 },
	set: { mult: 1.5, base: 8 }
};

export function getRerollCost(rarity: string, level: number): number | null {
	const formula = REROLL_FORMULAS[rarity];
	if (!formula) return null;
	return Math.round(formula.mult * level + formula.base);
}

// Corkian Amplifier — modifies ID min roll multiplier
// amp: 0 = none, 1 = Corkian I, 2 = Corkian II, 3 = Corkian III
// Returns the min roll multiplier (default 0.3 without amplifier)
export function getAmplifierMinMultiplier(ampLevel: number): number {
	return 0.3 + 0.05 * Math.max(0, Math.min(3, ampLevel));
}

// Recalculate an identification's min roll with Corkian Amplifier
// Only affects positive non-fixed IDs. For reversed IDs, modifies max instead.
export function applyAmplifierToId(
	base: number,
	isReversed: boolean,
	ampLevel: number
): { min: number; max: number } {
	const minMult = getAmplifierMinMultiplier(ampLevel);
	const isPositive = base > 0 !== isReversed;
	if (isPositive) {
		return {
			min: Math.max(1, idRound(base * minMult)),
			max: Math.max(1, idRound(base * 1.3))
		};
	}
	return {
		min: idRound(base * 1.3),
		max: idRound(base * 0.7)
	};
}
