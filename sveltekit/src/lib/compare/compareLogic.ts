// Build-decoding and damage-computation logic for the /compare page.
// Ported verbatim (import paths only) from ComparePage.tsx's module-level
// decodeBuild()/computeDamages() functions.

import {
	mergeEquipmentStats,
	applyRadianceBoost,
	getMaxSkillPoints,
	type MergedStats
} from '$lib/calc/stats';
import { optimizeSkillPoints } from '$lib/calc/skillpoints';
import {
	decodeWPBHash,
	decodeWynnBuilderHash,
	extractWynnBuilderHash,
	decodeWBAtreeBits
} from '$lib/calc/encoding';
import { reconstructCraftedItem } from '$lib/calc/crafting';
import {
	calculateMeleeDamage,
	calculateSpellDamage,
	calculateSpellCost,
	CLASS_SPELLS,
	getCraftedIngredientPowderPids,
	type DamageResult,
	type SpellDamageResult
} from '$lib/calc/damage';
import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '$lib/calc/atreeEffects';
import type { AbilityNode } from '$lib/data/atree';
import type { EquipmentSlot, PowderAssignment } from '$lib/stores/buildStore.svelte';
import type { DataSource } from '$lib/stores/dataStore.svelte';
import type { Item, ClassType, SkillPoints } from '$lib/data/items';
import type { CraftingRecipe, CraftingIngredient } from '$lib/data/crafting';
import type { ItemSet } from '$lib/data/sets';

export const OUR_SLOTS: EquipmentSlot[] = [
	'helmet',
	'chestplate',
	'leggings',
	'boots',
	'weapon',
	'ring1',
	'ring2',
	'bracelet',
	'necklace'
];

export interface DecodedBuild {
	classType: ClassType;
	level: number;
	buildName: string;
	equipment: Record<EquipmentSlot, Item | null>;
	powders: Record<EquipmentSlot, PowderAssignment[]>;
	skillPoints: SkillPoints;
	aspects: (string | null)[];
	activeAbilityNodes: number[];
	dataSource?: DataSource;
}

export interface BuildDamages {
	stats: MergedStats;
	melee: DamageResult | null;
	spells: (SpellDamageResult | null)[];
	spellNames: string[];
	spellCosts: number[];
}

export interface Buffs {
	radiance: boolean;
	divineHonor: boolean;
	warScream: boolean;
	emboldCry: boolean;
	vengefulSpirit: boolean;
	fortitude: boolean;
	eldritchCall: boolean;
}

export const BUFF_LABELS: Array<{ key: keyof Buffs; label: string }> = [
	{ key: 'radiance', label: 'Radiance' },
	{ key: 'divineHonor', label: 'Divine Honor' },
	{ key: 'warScream', label: 'War Scream' },
	{ key: 'emboldCry', label: 'Embolden Cry' },
	{ key: 'vengefulSpirit', label: 'Vengeful Spirit' },
	{ key: 'fortitude', label: 'Fortitude' },
	{ key: 'eldritchCall', label: 'Eldritch Call' }
];

type AtreeData = Record<string, AbilityNode[]>;

export function decodeBuild(
	hash: string,
	getItemById: (id: number) => Item | undefined,
	recipes: CraftingRecipe[],
	ingredients: CraftingIngredient[],
	atreeData: AtreeData
): DecodedBuild | null {
	const emptyEquip = Object.fromEntries(OUR_SLOTS.map((s) => [s, null])) as Record<
		EquipmentSlot,
		Item | null
	>;
	const emptyPowders = Object.fromEntries(OUR_SLOTS.map((s) => [s, [] as PowderAssignment[]])) as Record<
		EquipmentSlot,
		PowderAssignment[]
	>;

	if (hash.startsWith('WPB1:')) {
		const r = decodeWPBHash(hash);
		if (!r) return null;
		const equipment = { ...emptyEquip };
		const powders = { ...emptyPowders };
		for (let i = 0; i < OUR_SLOTS.length; i++) {
			const slot = OUR_SLOTS[i];
			if (r.craftedItems[i]) {
				equipment[slot] = r.craftedItems[i];
			} else if (r.itemIds[i] !== null) {
				equipment[slot] = getItemById(r.itemIds[i]!) ?? null;
			}
			if (r.powders[i]?.length > 0) powders[slot] = r.powders[i] as PowderAssignment[];
		}
		return {
			classType: r.classType,
			level: r.level,
			buildName: r.buildName || 'Build',
			equipment,
			powders,
			skillPoints: optimizeSkillPoints(equipment, getMaxSkillPoints(r.level)),
			aspects: r.aspects ?? [],
			activeAbilityNodes: r.activeAbilityNodes ?? [],
			dataSource: r.dataSource
		};
	}

	const extractResult = extractWynnBuilderHash(hash);
	const rawHash = extractResult?.hash ?? hash;
	const r = decodeWynnBuilderHash(rawHash, extractResult?.isBeta);
	if (!r) return null;
	const equipment = { ...emptyEquip };
	const powders = { ...emptyPowders };
	let classType: ClassType = 'warrior';
	for (let i = 0; i < OUR_SLOTS.length; i++) {
		const slot = OUR_SLOTS[i];
		const craftedSrc = r.craftedSourceData?.[i];
		const itemId = r.itemIds[i];
		if (craftedSrc) {
			const item = reconstructCraftedItem(craftedSrc, recipes, ingredients);
			if (item) equipment[slot] = item;
		} else if (itemId !== null) {
			const item = getItemById(itemId);
			if (item) {
				equipment[slot] = item;
				if (i === 4 && item.classReq) classType = item.classReq;
			}
		}
		if (r.powders[i]?.length > 0) powders[slot] = r.powders[i] as PowderAssignment[];
	}
	// Decode WB atree bits → active node IDs (same as BuildShareBar.applyWBResult)
	let activeAbilityNodes: number[] = [];
	if (r.atreeBits && r.atreeBits.length > 0) {
		activeAbilityNodes = decodeWBAtreeBits(r.atreeBits, classType, atreeData);
	}
	const weaponItem = equipment[OUR_SLOTS[4]];
	const weaponName = weaponItem ? (weaponItem.displayName ?? weaponItem.name) : undefined;
	return {
		classType,
		level: r.level,
		buildName: weaponName ?? classType,
		equipment,
		powders,
		skillPoints: optimizeSkillPoints(equipment, getMaxSkillPoints(r.level)),
		aspects: [],
		activeAbilityNodes,
		dataSource: r.dataSource
	};
}

type ItemSetArr = ItemSet[];

export function computeDamages(
	build: DecodedBuild,
	buffs: Buffs,
	sets: ItemSetArr,
	atreeData: AtreeData
): BuildDamages {
	const weapon = build.equipment.weapon;

	// Step 1: base stats without effective SP — to read item skill bonuses
	const baseStats = mergeEquipmentStats(
		build.equipment,
		build.powders,
		build.level,
		undefined,
		weapon?.type,
		undefined,
		sets
	);

	// Step 2: effective SP = manual + item skill bonuses (no tomes in compare page)
	const sp: SkillPoints = {
		strength: build.skillPoints.strength + baseStats.skillBonuses.strength,
		dexterity: build.skillPoints.dexterity + baseStats.skillBonuses.dexterity,
		intelligence: build.skillPoints.intelligence + baseStats.skillBonuses.intelligence,
		defense: build.skillPoints.defense + baseStats.skillBonuses.defense,
		agility: build.skillPoints.agility + baseStats.skillBonuses.agility
	};

	// Step 3: resolve active ability nodes from stored IDs (same as SpellDisplay)
	const classKey = build.classType.charAt(0).toUpperCase() + build.classType.slice(1);
	const classNodes = atreeData[classKey] ?? [];
	const nodeById = new Map(classNodes.map((n) => [n.id, n]));
	const activeNodes = build.activeAbilityNodes
		.map((id) => nodeById.get(id))
		.filter(Boolean) as AbilityNode[];

	// Step 4: preScaleStats = base IDs + atree raw stat bonuses + Radiance (mirrors SpellDisplay)
	const preScaleStats: Record<string, number> = { ...baseStats.identifications };
	const rawStatBonuses = computeNonToggleRawStatIdBonuses(activeNodes);
	for (const [k, v] of Object.entries(rawStatBonuses)) {
		preScaleStats[k] = (preScaleStats[k] ?? 0) + v;
	}
	applyRadianceBoost(preScaleStats, buffs.radiance, buffs.divineHonor);

	// Step 5: atree effects — empty toggles/sliders (not stored in hash)
	const {
		spells: atreeSpells,
		meleeSpell,
		extraIdentifications,
		damMult: atreeDamMult = {},
		defMult: atreeDefMult = {},
		healMult: atreeHealMult = {}
	} = applyAtreeEffects(build.classType, activeNodes, preScaleStats, {}, {});

	// Step 6: merge party buffs into damMult / defMult
	const damMult: Record<string, number> = { ...atreeDamMult };
	if (buffs.emboldCry) damMult['Strength'] = (damMult['Strength'] ?? 0) + 8;
	if (buffs.vengefulSpirit || buffs.fortitude) {
		damMult['Potion'] = Math.max(
			damMult['Potion'] ?? 0,
			buffs.vengefulSpirit ? 20 : 0,
			buffs.fortitude ? 40 : 0
		);
	}
	if (buffs.eldritchCall) damMult['Vulnerability'] = Math.max(damMult['Vulnerability'] ?? 0, 15);

	const defMult: Record<string, number> = { ...atreeDefMult };
	if (buffs.warScream) defMult['Potion'] = Math.max(defMult['Potion'] ?? 0, 20);
	if (buffs.emboldCry) defMult['Strength'] = (defMult['Strength'] ?? 0) + 5;

	// Step 7: full stats with effectiveSP + defMult (for correct health/EHP used in heal calcs)
	const stats = mergeEquipmentStats(
		build.equipment,
		build.powders,
		build.level,
		sp,
		weapon?.type,
		defMult,
		sets,
		buffs.radiance,
		buffs.divineHonor
	);

	// Step 8: mergedIdentifications = preScaleStats + atree extra IDs
	const mergedIds: Record<string, number> = { ...preScaleStats };
	for (const [k, v] of Object.entries(extraIdentifications)) {
		mergedIds[k] = (mergedIds[k] ?? 0) + v;
	}

	// Step 9: healMult = atree heal + item healingBonus
	const healMult: Record<string, number> = { ...atreeHealMult };
	const healPct = mergedIds['healingBonus'] ?? 0;
	if (healPct) healMult['item'] = (healMult['item'] ?? 0) + healPct;

	const wPowders = build.powders.weapon ?? [];
	const ingredPowders = getCraftedIngredientPowderPids(weapon);
	// Use atree-modified spell defs if any, otherwise fall back to class defaults
	const spellDefs = atreeSpells.length > 0 ? atreeSpells : (CLASS_SPELLS[build.classType] ?? []);
	const melee = weapon
		? calculateMeleeDamage(weapon, sp, mergedIds, wPowders, damMult, ingredPowders, meleeSpell ?? undefined)
		: null;
	const spells = weapon
		? spellDefs.map((spell) =>
				calculateSpellDamage(spell, weapon, sp, mergedIds, wPowders, damMult, stats.health, healMult, ingredPowders)
			)
		: spellDefs.map(() => null);
	const spellCosts = spellDefs.map((spell) =>
		calculateSpellCost(spell.base_spell, build.classType, sp, mergedIds, spell.manaCost || undefined)
	);
	return { stats, melee, spells, spellNames: spellDefs.map((s) => s.name), spellCosts };
}
