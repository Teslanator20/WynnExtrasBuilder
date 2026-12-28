import { colors } from '../theme/colors';

export type Rarity =
	'mythic' | 'fabled' | 'legendary' | 'rare' | 'unique' | 'set' | 'normal' | 'crafted';

export function getRarityColor(rarity: Rarity): string {
	switch (rarity) {
		case 'mythic':
			return colors.rarity.mythic;
		case 'fabled':
			return colors.rarity.fabled;
		case 'legendary':
			return colors.rarity.legendary;
		case 'rare':
			return colors.rarity.rare;
		case 'unique':
			return colors.rarity.unique;
		case 'set':
			return colors.rarity.setItem;
		case 'crafted':
			return colors.rarity.crafted;
		default:
			return colors.rarity.normal;
	}
}

export function getRarityBgClass(rarity: Rarity): string {
	switch (rarity) {
		case 'mythic':
			return 'bg-mythic/20 border-mythic/40';
		case 'fabled':
			return 'bg-fabled/20 border-fabled/40';
		case 'legendary':
			return 'bg-legendary/20 border-legendary/40';
		case 'rare':
			return 'bg-rare/20 border-rare/40';
		case 'unique':
			return 'bg-unique/20 border-unique/40';
		case 'set':
			return 'bg-set-item/20 border-set-item/40';
		case 'crafted':
			return 'bg-crafted/20 border-crafted/40';
		default:
			return 'bg-white/5 border-white/10';
	}
}

export type Element = 'earth' | 'thunder' | 'water' | 'fire' | 'air';

export function getElementColor(element: Element): string {
	return colors.element[element];
}

export function getElementSymbol(element: Element): string {
	switch (element) {
		case 'earth':
			return '\u2726'; // diamond
		case 'thunder':
			return '\u26A1'; // lightning
		case 'water':
			return '\u2756'; // drop
		case 'fire':
			return '\u2738'; // fire
		case 'air':
			return '\u2727'; // star
	}
}
