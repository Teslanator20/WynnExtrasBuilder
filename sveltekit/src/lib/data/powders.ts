// Wynncraft powder data — exact values from WynnBuilder's powders.js

import type { Element } from './items';
import type { DataSource } from '../stores/dataStore.svelte';

export interface PowderTier {
	element: Element;
	tier: number; // 1-6 (production) or 1-7 (beta)
	name: string;
	// Weapon effects
	minDamage: number;
	maxDamage: number;
	convert: number; // conversion % (neutral → elemental)
	// Armor effects
	defense: number; // defPlus: added to this element
	defMinus: number; // subtracted from previous element in ETWFA cycle
	// Special effect at tier 4+
	specialMin?: number;
	specialMax?: number;
}

export interface PowderSpecialEffect {
	label: string;
	values: number[]; // 5 values (production) or 7 values (beta), one per power level
	suffix?: string; // e.g. '%', 'sec', 'blocks'
}

export interface PowderSpecialFull {
	weaponName: string;
	weaponEffects: PowderSpecialEffect[];
	armorName: string;
	armorEffects: PowderSpecialEffect[];
	armorDescription?: string; // flavor text for armor special trigger
	cap: number; // max damage cap
}

export interface PowderSpecial {
	name: string;
	element: Element;
	description: string;
}

// Element cycle for defense penalties: Earth→Air, Thunder→Earth, Water→Thunder, Fire→Water, Air→Fire
// i.e. previous element = ELEMENT_ORDER[(idx + 4) % 5]
export const POWDER_PREV_ELEMENT: Record<Element, Element> = {
	earth: 'air',
	thunder: 'earth',
	water: 'thunder',
	fire: 'water',
	air: 'fire'
};

// ============================================================
// Production powder data (WynnBuilder 2.1.6.0 — 6 tiers)
// ============================================================

export const POWDER_DATA: Record<Element, PowderTier[]> = {
	earth: [
		{
			element: 'earth',
			tier: 1,
			name: 'Earth I',
			minDamage: 3,
			maxDamage: 6,
			convert: 17,
			defense: 2,
			defMinus: 1
		},
		{
			element: 'earth',
			tier: 2,
			name: 'Earth II',
			minDamage: 5,
			maxDamage: 8,
			convert: 21,
			defense: 4,
			defMinus: 2
		},
		{
			element: 'earth',
			tier: 3,
			name: 'Earth III',
			minDamage: 6,
			maxDamage: 10,
			convert: 25,
			defense: 8,
			defMinus: 3
		},
		{
			element: 'earth',
			tier: 4,
			name: 'Earth IV',
			minDamage: 7,
			maxDamage: 10,
			convert: 31,
			defense: 14,
			defMinus: 5,
			specialMin: 50,
			specialMax: 120
		},
		{
			element: 'earth',
			tier: 5,
			name: 'Earth V',
			minDamage: 9,
			maxDamage: 11,
			convert: 38,
			defense: 22,
			defMinus: 9,
			specialMin: 80,
			specialMax: 160
		},
		{
			element: 'earth',
			tier: 6,
			name: 'Earth VI',
			minDamage: 11,
			maxDamage: 13,
			convert: 46,
			defense: 30,
			defMinus: 13,
			specialMin: 100,
			specialMax: 200
		}
	],
	thunder: [
		{
			element: 'thunder',
			tier: 1,
			name: 'Thunder I',
			minDamage: 1,
			maxDamage: 8,
			convert: 9,
			defense: 3,
			defMinus: 1
		},
		{
			element: 'thunder',
			tier: 2,
			name: 'Thunder II',
			minDamage: 1,
			maxDamage: 12,
			convert: 11,
			defense: 5,
			defMinus: 1
		},
		{
			element: 'thunder',
			tier: 3,
			name: 'Thunder III',
			minDamage: 2,
			maxDamage: 15,
			convert: 13,
			defense: 9,
			defMinus: 2
		},
		{
			element: 'thunder',
			tier: 4,
			name: 'Thunder IV',
			minDamage: 3,
			maxDamage: 15,
			convert: 17,
			defense: 14,
			defMinus: 4,
			specialMin: 60,
			specialMax: 140
		},
		{
			element: 'thunder',
			tier: 5,
			name: 'Thunder V',
			minDamage: 4,
			maxDamage: 17,
			convert: 22,
			defense: 20,
			defMinus: 7,
			specialMin: 100,
			specialMax: 180
		},
		{
			element: 'thunder',
			tier: 6,
			name: 'Thunder VI',
			minDamage: 5,
			maxDamage: 20,
			convert: 28,
			defense: 28,
			defMinus: 10,
			specialMin: 120,
			specialMax: 220
		}
	],
	water: [
		{
			element: 'water',
			tier: 1,
			name: 'Water I',
			minDamage: 3,
			maxDamage: 4,
			convert: 13,
			defense: 3,
			defMinus: 1
		},
		{
			element: 'water',
			tier: 2,
			name: 'Water II',
			minDamage: 4,
			maxDamage: 6,
			convert: 15,
			defense: 6,
			defMinus: 1
		},
		{
			element: 'water',
			tier: 3,
			name: 'Water III',
			minDamage: 5,
			maxDamage: 8,
			convert: 17,
			defense: 11,
			defMinus: 2
		},
		{
			element: 'water',
			tier: 4,
			name: 'Water IV',
			minDamage: 6,
			maxDamage: 8,
			convert: 21,
			defense: 18,
			defMinus: 4,
			specialMin: 40,
			specialMax: 100
		},
		{
			element: 'water',
			tier: 5,
			name: 'Water V',
			minDamage: 7,
			maxDamage: 10,
			convert: 26,
			defense: 28,
			defMinus: 7,
			specialMin: 70,
			specialMax: 140
		},
		{
			element: 'water',
			tier: 6,
			name: 'Water VI',
			minDamage: 9,
			maxDamage: 11,
			convert: 32,
			defense: 40,
			defMinus: 10,
			specialMin: 90,
			specialMax: 180
		}
	],
	fire: [
		{
			element: 'fire',
			tier: 1,
			name: 'Fire I',
			minDamage: 2,
			maxDamage: 5,
			convert: 14,
			defense: 3,
			defMinus: 1
		},
		{
			element: 'fire',
			tier: 2,
			name: 'Fire II',
			minDamage: 4,
			maxDamage: 8,
			convert: 16,
			defense: 5,
			defMinus: 2
		},
		{
			element: 'fire',
			tier: 3,
			name: 'Fire III',
			minDamage: 5,
			maxDamage: 9,
			convert: 19,
			defense: 9,
			defMinus: 3
		},
		{
			element: 'fire',
			tier: 4,
			name: 'Fire IV',
			minDamage: 6,
			maxDamage: 9,
			convert: 24,
			defense: 16,
			defMinus: 5,
			specialMin: 70,
			specialMax: 130
		},
		{
			element: 'fire',
			tier: 5,
			name: 'Fire V',
			minDamage: 8,
			maxDamage: 10,
			convert: 30,
			defense: 25,
			defMinus: 9,
			specialMin: 110,
			specialMax: 170
		},
		{
			element: 'fire',
			tier: 6,
			name: 'Fire VI',
			minDamage: 10,
			maxDamage: 12,
			convert: 37,
			defense: 36,
			defMinus: 13,
			specialMin: 130,
			specialMax: 210
		}
	],
	air: [
		{
			element: 'air',
			tier: 1,
			name: 'Air I',
			minDamage: 2,
			maxDamage: 6,
			convert: 11,
			defense: 3,
			defMinus: 1
		},
		{
			element: 'air',
			tier: 2,
			name: 'Air II',
			minDamage: 3,
			maxDamage: 10,
			convert: 14,
			defense: 6,
			defMinus: 2
		},
		{
			element: 'air',
			tier: 3,
			name: 'Air III',
			minDamage: 4,
			maxDamage: 11,
			convert: 17,
			defense: 10,
			defMinus: 3
		},
		{
			element: 'air',
			tier: 4,
			name: 'Air IV',
			minDamage: 5,
			maxDamage: 11,
			convert: 22,
			defense: 16,
			defMinus: 5,
			specialMin: 50,
			specialMax: 120
		},
		{
			element: 'air',
			tier: 5,
			name: 'Air V',
			minDamage: 7,
			maxDamage: 12,
			convert: 28,
			defense: 24,
			defMinus: 9,
			specialMin: 80,
			specialMax: 160
		},
		{
			element: 'air',
			tier: 6,
			name: 'Air VI',
			minDamage: 8,
			maxDamage: 14,
			convert: 35,
			defense: 34,
			defMinus: 13,
			specialMin: 100,
			specialMax: 200
		}
	]
};

// ============================================================
// Beta powder data (WynnBuilder-Beta 2.2.0.0 — 7 tiers, different stat values)
// ============================================================

export const POWDER_DATA_BETA: Record<Element, PowderTier[]> = {
	earth: [
		{
			element: 'earth',
			tier: 1,
			name: 'Earth I',
			minDamage: 4,
			maxDamage: 5,
			convert: 17,
			defense: 2,
			defMinus: 1
		},
		{
			element: 'earth',
			tier: 2,
			name: 'Earth II',
			minDamage: 6,
			maxDamage: 7,
			convert: 21,
			defense: 5,
			defMinus: 2
		},
		{
			element: 'earth',
			tier: 3,
			name: 'Earth III',
			minDamage: 7,
			maxDamage: 9,
			convert: 25,
			defense: 9,
			defMinus: 3
		},
		{
			element: 'earth',
			tier: 4,
			name: 'Earth IV',
			minDamage: 8,
			maxDamage: 9,
			convert: 31,
			defense: 14,
			defMinus: 4
		},
		{
			element: 'earth',
			tier: 5,
			name: 'Earth V',
			minDamage: 9,
			maxDamage: 11,
			convert: 38,
			defense: 22,
			defMinus: 7
		},
		{
			element: 'earth',
			tier: 6,
			name: 'Earth VI',
			minDamage: 11,
			maxDamage: 12,
			convert: 46,
			defense: 29,
			defMinus: 7
		},
		{
			element: 'earth',
			tier: 7,
			name: 'Earth VII',
			minDamage: 12,
			maxDamage: 14,
			convert: 52,
			defense: 37,
			defMinus: 12
		}
	],
	thunder: [
		{
			element: 'thunder',
			tier: 1,
			name: 'Thunder I',
			minDamage: 1,
			maxDamage: 8,
			convert: 9,
			defense: 2,
			defMinus: 1
		},
		{
			element: 'thunder',
			tier: 2,
			name: 'Thunder II',
			minDamage: 1,
			maxDamage: 12,
			convert: 11,
			defense: 4,
			defMinus: 1
		},
		{
			element: 'thunder',
			tier: 3,
			name: 'Thunder III',
			minDamage: 2,
			maxDamage: 14,
			convert: 13,
			defense: 8,
			defMinus: 2
		},
		{
			element: 'thunder',
			tier: 4,
			name: 'Thunder IV',
			minDamage: 2,
			maxDamage: 15,
			convert: 17,
			defense: 13,
			defMinus: 3
		},
		{
			element: 'thunder',
			tier: 5,
			name: 'Thunder V',
			minDamage: 3,
			maxDamage: 17,
			convert: 22,
			defense: 20,
			defMinus: 5
		},
		{
			element: 'thunder',
			tier: 6,
			name: 'Thunder VI',
			minDamage: 4,
			maxDamage: 19,
			convert: 28,
			defense: 28,
			defMinus: 6
		},
		{
			element: 'thunder',
			tier: 7,
			name: 'Thunder VII',
			minDamage: 5,
			maxDamage: 21,
			convert: 32,
			defense: 36,
			defMinus: 11
		}
	],
	water: [
		{
			element: 'water',
			tier: 1,
			name: 'Water I',
			minDamage: 3,
			maxDamage: 4,
			convert: 13,
			defense: 3,
			defMinus: 1
		},
		{
			element: 'water',
			tier: 2,
			name: 'Water II',
			minDamage: 5,
			maxDamage: 6,
			convert: 15,
			defense: 6,
			defMinus: 1
		},
		{
			element: 'water',
			tier: 3,
			name: 'Water III',
			minDamage: 6,
			maxDamage: 8,
			convert: 17,
			defense: 11,
			defMinus: 3
		},
		{
			element: 'water',
			tier: 4,
			name: 'Water IV',
			minDamage: 7,
			maxDamage: 8,
			convert: 21,
			defense: 16,
			defMinus: 4
		},
		{
			element: 'water',
			tier: 5,
			name: 'Water V',
			minDamage: 8,
			maxDamage: 10,
			convert: 26,
			defense: 23,
			defMinus: 6
		},
		{
			element: 'water',
			tier: 6,
			name: 'Water VI',
			minDamage: 10,
			maxDamage: 13,
			convert: 32,
			defense: 32,
			defMinus: 10
		},
		{
			element: 'water',
			tier: 7,
			name: 'Water VII',
			minDamage: 11,
			maxDamage: 15,
			convert: 38,
			defense: 40,
			defMinus: 15
		}
	],
	fire: [
		{
			element: 'fire',
			tier: 1,
			name: 'Fire I',
			minDamage: 2,
			maxDamage: 5,
			convert: 14,
			defense: 3,
			defMinus: 1
		},
		{
			element: 'fire',
			tier: 2,
			name: 'Fire II',
			minDamage: 4,
			maxDamage: 7,
			convert: 16,
			defense: 6,
			defMinus: 1
		},
		{
			element: 'fire',
			tier: 3,
			name: 'Fire III',
			minDamage: 5,
			maxDamage: 9,
			convert: 19,
			defense: 10,
			defMinus: 2
		},
		{
			element: 'fire',
			tier: 4,
			name: 'Fire IV',
			minDamage: 6,
			maxDamage: 9,
			convert: 24,
			defense: 15,
			defMinus: 3
		},
		{
			element: 'fire',
			tier: 5,
			name: 'Fire V',
			minDamage: 7,
			maxDamage: 11,
			convert: 30,
			defense: 22,
			defMinus: 5
		},
		{
			element: 'fire',
			tier: 6,
			name: 'Fire VI',
			minDamage: 9,
			maxDamage: 14,
			convert: 37,
			defense: 31,
			defMinus: 9
		},
		{
			element: 'fire',
			tier: 7,
			name: 'Fire VII',
			minDamage: 10,
			maxDamage: 16,
			convert: 44,
			defense: 39,
			defMinus: 14
		}
	],
	air: [
		{
			element: 'air',
			tier: 1,
			name: 'Air I',
			minDamage: 2,
			maxDamage: 6,
			convert: 11,
			defense: 3,
			defMinus: 1
		},
		{
			element: 'air',
			tier: 2,
			name: 'Air II',
			minDamage: 3,
			maxDamage: 9,
			convert: 14,
			defense: 6,
			defMinus: 2
		},
		{
			element: 'air',
			tier: 3,
			name: 'Air III',
			minDamage: 4,
			maxDamage: 11,
			convert: 17,
			defense: 10,
			defMinus: 3
		},
		{
			element: 'air',
			tier: 4,
			name: 'Air IV',
			minDamage: 5,
			maxDamage: 11,
			convert: 22,
			defense: 16,
			defMinus: 5
		},
		{
			element: 'air',
			tier: 5,
			name: 'Air V',
			minDamage: 7,
			maxDamage: 12,
			convert: 28,
			defense: 23,
			defMinus: 7
		},
		{
			element: 'air',
			tier: 6,
			name: 'Air VI',
			minDamage: 8,
			maxDamage: 15,
			convert: 35,
			defense: 30,
			defMinus: 8
		},
		{
			element: 'air',
			tier: 7,
			name: 'Air VII',
			minDamage: 9,
			maxDamage: 17,
			convert: 42,
			defense: 38,
			defMinus: 13
		}
	]
};

// Weapon powder specials (activated from weapon slot)
export const POWDER_SPECIALS_WEAPON: PowderSpecial[] = [
	{ name: 'Quake', element: 'earth', description: 'Deals earth damage in an area around you.' },
	{
		name: 'Chain Lightning',
		element: 'thunder',
		description: 'Bounces lightning between nearby enemies.'
	},
	{ name: 'Curse', element: 'water', description: 'Slows enemies and reduces their damage.' },
	{ name: 'Courage', element: 'fire', description: 'Deals fire damage and ignites enemies.' },
	{ name: 'Wind Prison', element: 'air', description: 'Traps enemies in a wind vortex.' }
];

// Armor powder specials (activated from armor slots)
export const POWDER_SPECIALS_ARMOR: PowderSpecial[] = [
	{ name: 'Bash', element: 'earth', description: 'Knocks back nearby enemies.' },
	{
		name: 'Static',
		element: 'thunder',
		description: 'Electrifies you, dealing thunder damage to attackers.'
	},
	{ name: 'Concentration', element: 'water', description: 'Restores mana over time.' },
	{ name: 'Endurance', element: 'fire', description: 'Temporarily reduces damage taken.' },
	{ name: 'Dodge', element: 'air', description: 'Grants a chance to dodge incoming attacks.' }
];

// Legacy export (weapon specials for backwards compat)
export const POWDER_SPECIALS = POWDER_SPECIALS_WEAPON;

// Full WynnBuilder powder special data with numeric effects per power level
// Production: 5 power levels (0-4). Beta: 7 power levels (0-6).
// Indexed by element order: [earth, thunder, water, fire, air]
export const POWDER_SPECIAL_DATA: PowderSpecialFull[] = [
	{
		// Earth
		weaponName: 'Quake',
		weaponEffects: [
			{ label: 'Radius', values: [4.5, 5, 5.5, 6, 6.5], suffix: ' blocks' },
			{ label: 'Damage', values: [240, 280, 320, 360, 400], suffix: '%' }
		],
		armorName: 'Rage',
		armorEffects: [{ label: 'Damage', values: [0.2, 0.4, 0.6, 0.8, 1.0], suffix: '%' }],
		armorDescription: '% \u2764 Missing below 75%',
		cap: 240
	},
	{
		// Thunder
		weaponName: 'Chain Lightning',
		weaponEffects: [
			{ label: 'Chains', values: [5, 6, 7, 8, 9] },
			{ label: 'Damage', values: [200, 225, 250, 275, 300], suffix: '%' }
		],
		armorName: 'Kill Streak',
		armorEffects: [
			{ label: 'Damage', values: [3, 4.5, 6, 7.5, 9], suffix: '%' },
			{ label: 'Duration', values: [5, 5, 5, 5, 5], suffix: ' sec' }
		],
		armorDescription: 'Mob Killed',
		cap: 150
	},
	{
		// Water
		weaponName: 'Curse',
		weaponEffects: [
			{ label: 'Duration', values: [4, 4, 4, 4, 4], suffix: ' sec' },
			{ label: 'Damage Boost', values: [10, 12.5, 15, 17.5, 20], suffix: '%' }
		],
		armorName: 'Concentration',
		armorEffects: [
			{ label: 'Damage', values: [0.05, 0.1, 0.15, 0.2, 0.25] },
			{ label: 'Duration', values: [1, 1, 1, 1, 1], suffix: ' sec' }
		],
		armorDescription: 'Mana Used',
		cap: 100
	},
	{
		// Fire
		weaponName: 'Courage',
		weaponEffects: [
			{ label: 'Duration', values: [4, 4, 4, 4, 4], suffix: ' sec' },
			{ label: 'Damage', values: [60, 70, 80, 90, 100], suffix: '%' },
			{ label: 'Damage Boost', values: [10, 12.5, 15, 17.5, 20], suffix: '%' }
		],
		armorName: 'Endurance',
		armorEffects: [
			{ label: 'Damage', values: [2, 3, 4, 5, 6], suffix: '%' },
			{ label: 'Duration', values: [8, 8, 8, 8, 8], suffix: ' sec' }
		],
		armorDescription: 'Hit Taken',
		cap: 100
	},
	{
		// Air
		weaponName: 'Wind Prison',
		weaponEffects: [
			{ label: 'Duration', values: [3, 3.5, 4, 4.5, 5], suffix: ' sec' },
			{ label: 'Damage Boost', values: [100, 125, 150, 175, 200], suffix: '%' },
			{ label: 'Knockback', values: [8, 12, 16, 20, 24], suffix: ' blocks' }
		],
		armorName: 'Dodge',
		armorEffects: [
			{ label: 'Damage', values: [2, 3, 4, 5, 6], suffix: '%' },
			{ label: 'Duration', values: [2, 3, 4, 5, 6], suffix: ' sec' }
		],
		armorDescription: 'Near Mobs',
		cap: 100
	}
];

export const POWDER_SPECIAL_DATA_BETA: PowderSpecialFull[] = [
	{
		// Earth
		weaponName: 'Quake',
		weaponEffects: [
			{ label: 'Radius', values: [4.5, 5, 5.5, 6, 6.5, 7, 7.5], suffix: ' blocks' },
			{ label: 'Damage', values: [240, 280, 320, 360, 400, 440, 480], suffix: '%' }
		],
		armorName: 'Rage',
		armorEffects: [{ label: 'Damage', values: [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0], suffix: '%' }],
		armorDescription: '% \u2764 Missing below 75%',
		cap: 240
	},
	{
		// Thunder
		weaponName: 'Chain Lightning',
		weaponEffects: [
			{ label: 'Chains', values: [5, 6, 7, 8, 9, 10, 11] },
			{ label: 'Damage', values: [200, 225, 250, 275, 300, 325, 350], suffix: '%' }
		],
		armorName: 'Kill Streak',
		armorEffects: [
			{ label: 'Damage', values: [6, 7.5, 9, 10.5, 12, 13.5, 15], suffix: '%' },
			{ label: 'Duration', values: [5, 5, 5, 5, 5, 5, 5], suffix: ' sec' }
		],
		armorDescription: 'Mob Killed',
		cap: 150
	},
	{
		// Water
		weaponName: 'Curse',
		weaponEffects: [
			{ label: 'Duration', values: [4, 4, 4, 4, 4, 4, 4], suffix: ' sec' },
			{ label: 'Damage Boost', values: [10, 12.5, 15, 17.5, 20, 22.5, 25], suffix: '%' }
		],
		armorName: 'Concentration',
		armorEffects: [
			{ label: 'Damage', values: [0.05, 0.075, 0.1, 0.125, 0.15, 0.175, 0.2] },
			{ label: 'Duration', values: [1, 1, 1, 1, 1, 1, 1], suffix: ' sec' }
		],
		armorDescription: 'Mana Used',
		cap: 120
	},
	{
		// Fire
		weaponName: 'Courage',
		weaponEffects: [
			{ label: 'Duration', values: [4, 4, 4, 4, 4, 4, 4], suffix: ' sec' },
			{ label: 'Damage', values: [110, 125, 140, 155, 170, 185, 200], suffix: '%' },
			{ label: 'Damage Boost', values: [10, 12.5, 15, 17.5, 20, 22.5, 25], suffix: '%' }
		],
		armorName: 'Endurance',
		armorEffects: [
			{ label: 'Damage', values: [2, 3, 4, 5, 6, 7, 8], suffix: '%' },
			{ label: 'Duration', values: [8, 8, 8, 8, 8, 8, 8], suffix: ' sec' }
		],
		armorDescription: 'Hit Taken',
		cap: 120
	},
	{
		// Air
		weaponName: 'Wind Prison',
		weaponEffects: [
			{ label: 'Duration', values: [5, 5, 5, 5, 5, 5, 5], suffix: ' sec' },
			{ label: 'Damage Boost', values: [100, 125, 150, 175, 200, 225, 250], suffix: '%' },
			{ label: 'Knockback', values: [8, 12, 16, 20, 24, 24, 24], suffix: ' blocks' }
		],
		armorName: 'Dodge',
		armorEffects: [
			{ label: 'Damage', values: [2, 3, 4, 5, 6, 7, 8], suffix: '%' },
			{ label: 'Duration', values: [20, 20, 20, 20, 20, 20, 20], suffix: ' sec' }
		],
		armorDescription: 'Near Mobs',
		cap: 120
	}
];

// Element to POWDER_SPECIAL_DATA index mapping
const ELEM_TO_SPECIAL_IDX: Record<Element, number> = {
	earth: 0,
	thunder: 1,
	water: 2,
	fire: 3,
	air: 4
};

// ============================================================
// Game constants that differ between production and legacy
// ============================================================

export interface GameConstants {
	maxLevel: number;
	maxAP: number;
	powderTiers: number;
	powderIdBitLen: number;
	wynnVersionId: number;
	maxPowerIndex: number; // max powder special power index
}

// Fruma update (2.2.0) — now the live production game
const PRODUCTION_CONSTANTS: GameConstants = {
	maxLevel: 121,
	maxAP: 50,
	powderTiers: 7,
	powderIdBitLen: 6,
	// 2.2.2.0 — matches the data we ship in public/data/ (synced from WB
	// production 2.2.2.0, wynnbuilder.github.io commit e0eeae2 "FRUMA!!!!!",
	// 2026-07-08). In WB's post-Fruma-merge wynn_version_names (js/load_item.js,
	// 33 entries) '2.2.2.0' is index 32 = WYNN_VERSION_LATEST. Any id past the
	// end of that list makes WB reject the hash. Keep this in sync with
	// js/load_item.js wynn_version_names when bumping the shipped data version.
	wynnVersionId: 32,
	maxPowerIndex: 6
};

// Pre-Fruma (2.1.6) — kept for legacy builds
const LEGACY_CONSTANTS: GameConstants = {
	maxLevel: 106,
	maxAP: 45,
	powderTiers: 6,
	powderIdBitLen: 5,
	wynnVersionId: 23, // 2.1.6.0
	maxPowerIndex: 4
};

export function getGameConstants(source?: DataSource): GameConstants {
	return source === 'legacy' ? LEGACY_CONSTANTS : PRODUCTION_CONSTANTS;
}

export function getPowderDataForSource(source?: DataSource): Record<Element, PowderTier[]> {
	return source === 'legacy' ? POWDER_DATA : POWDER_DATA_BETA;
}

export function getPowderSpecialDataForSource(source?: DataSource): PowderSpecialFull[] {
	return source === 'legacy' ? POWDER_SPECIAL_DATA : POWDER_SPECIAL_DATA_BETA;
}

/**
 * Calculate the powder special power index from two powder tiers.
 * WynnBuilder formula: power_index = (tier1-1) + (tier2-1) - 6
 * Both powders must be tier 4+ (power >= 3).
 * Returns 0-maxPowerIndex (power level index) or -1 if invalid.
 */
export function getPowderSpecialPowerIndex(
	tier1: number,
	tier2: number,
	source?: DataSource
): number {
	const p1 = tier1 - 1;
	const p2 = tier2 - 1;
	if (p1 < 3 || p2 < 3) return -1; // Both must be T4+
	const maxIdx = getGameConstants(source).maxPowerIndex;
	return Math.min(maxIdx, Math.max(0, p1 + p2 - 6));
}

/**
 * Get the full powder special data for a given element and power index.
 */
export function getPowderSpecialForElement(
	element: Element,
	source?: DataSource
): PowderSpecialFull | undefined {
	const idx = ELEM_TO_SPECIAL_IDX[element];
	return getPowderSpecialDataForSource(source)[idx];
}

export function getPowder(
	element: Element,
	tier: number,
	source?: DataSource
): PowderTier | undefined {
	return getPowderDataForSource(source)[element]?.find((p) => p.tier === tier);
}

export function getPowderDisplayName(element: Element, tier: number): string {
	const tierRoman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][tier - 1];
	const elementName = element.charAt(0).toUpperCase() + element.slice(1);
	return `${elementName} ${tierRoman}`;
}
