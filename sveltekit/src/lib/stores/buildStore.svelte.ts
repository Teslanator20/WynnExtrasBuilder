// Svelte 5 rune store for current build state (ported from Zustand buildStore)

import type { Item, ClassType, Element, SkillPoints, ItemType } from '../data/items';
import type { TomeSlot } from '../data/tomes';
import type { CraftedSourceData } from '../data/crafting';
import { persisted } from './persisted.svelte';

export type { CraftedSourceData };

// Equipment slot names
export type EquipmentSlot =
	| 'helmet'
	| 'chestplate'
	| 'leggings'
	| 'boots'
	| 'weapon'
	| 'ring1'
	| 'ring2'
	| 'bracelet'
	| 'necklace';

export const EQUIPMENT_SLOTS: EquipmentSlot[] = [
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

// Map class to its weapon type
export function classToWeaponType(classType: ClassType): ItemType {
	switch (classType) {
		case 'warrior':
			return 'spear';
		case 'archer':
			return 'bow';
		case 'mage':
			return 'wand';
		case 'assassin':
			return 'dagger';
		case 'shaman':
			return 'relik';
	}
}

// Map slot to item type for validation
export function slotToItemType(slot: EquipmentSlot): ItemType | ItemType[] {
	switch (slot) {
		case 'helmet':
			return 'helmet';
		case 'chestplate':
			return 'chestplate';
		case 'leggings':
			return 'leggings';
		case 'boots':
			return 'boots';
		case 'weapon':
			return ['spear', 'wand', 'dagger', 'bow', 'relik'];
		case 'ring1':
		case 'ring2':
			return 'ring';
		case 'bracelet':
			return 'bracelet';
		case 'necklace':
			return 'necklace';
	}
}

// Powder assignment per item
export interface PowderAssignment {
	element: Element;
	tier: number; // 1-6
}

const emptyEquipment = (): Record<EquipmentSlot, Item | null> => ({
	helmet: null,
	chestplate: null,
	leggings: null,
	boots: null,
	weapon: null,
	ring1: null,
	ring2: null,
	bracelet: null,
	necklace: null
});

const emptyPowders = (): Record<EquipmentSlot, PowderAssignment[]> => ({
	helmet: [],
	chestplate: [],
	leggings: [],
	boots: [],
	weapon: [],
	ring1: [],
	ring2: [],
	bracelet: [],
	necklace: []
});

const emptySkillPoints = (): SkillPoints => ({
	strength: 0,
	dexterity: 0,
	intelligence: 0,
	defense: 0,
	agility: 0
});

const MAX_MANUAL_SKILL_POINTS = 150;

function clampManualSkillPoint(value: number): number {
	return Math.max(0, Math.min(MAX_MANUAL_SKILL_POINTS, value));
}

const emptyTomes = (): Record<TomeSlot, string | null> => ({
	weapon_tome_1: null,
	armor_tome_1: null,
	guild_tome_1: null,
	guild_tome_2: null,
	guild_tome_3: null,
	guild_tome_4: null,
	guild_tome_5: null,
	guild_tome_6: null,
	guild_tome_7: null,
	guild_tome_8: null,
	guild_tome_9: null,
	guild_tome_10: null,
	guild_tome_11: null,
	guild_tome_12: null
});

interface PersistedBuildState {
	level: number;
	classType: ClassType;
	buildName: string;
	customBuildName: string | null;
	isFavorited: boolean;
	equipment: Record<EquipmentSlot, Item | null>;
	powders: Record<EquipmentSlot, PowderAssignment[]>;
	skillPoints: SkillPoints;
	tomes: Record<TomeSlot, string | null>;
	guildTomeSkillPoints: SkillPoints;
	aspects: (string | null)[];
	aspectTiers: number[];
	savedCraftedItems: Item[];
	favoritedCraftedItemNames: string[];
	craftedSources: Partial<Record<EquipmentSlot, CraftedSourceData>>;
	activeAbilityNodes: number[];
	radianceEnabled: boolean;
	divineHonorEnabled: boolean;
	warScreamEnabled: boolean;
	emboldCryEnabled: boolean;
	vengefulSpiritEnabled: boolean;
	fortitudeEnabled: boolean;
	eldritchCallEnabled: boolean;
	atreeToggles: Record<string, boolean>;
	atreeSliders: Record<string, number>;
	powderSpecialToggles: Record<string, boolean>;
	armorPowderBoosts: Record<string, number>;
}

class BuildStore {
	level = $state(121);
	classType = $state<ClassType>('warrior');
	equipment = $state<Record<EquipmentSlot, Item | null>>(emptyEquipment());
	powders = $state<Record<EquipmentSlot, PowderAssignment[]>>(emptyPowders());
	skillPoints = $state<SkillPoints>(emptySkillPoints());
	tomes = $state<Record<TomeSlot, string | null>>(emptyTomes());
	guildTomeSkillPoints = $state<SkillPoints>(emptySkillPoints());
	aspects = $state<(string | null)[]>(Array(5).fill(null));
	aspectTiers = $state<number[]>(Array(5).fill(0));
	buildName = $state('My Build');
	customBuildName = $state<string | null>(null);
	isFavorited = $state(false);
	savedCraftedItems = $state<Item[]>([]);
	favoritedCraftedItemNames = $state<string[]>([]);
	craftedSources = $state<Partial<Record<EquipmentSlot, CraftedSourceData>>>({});
	activeAbilityNodes = $state<number[]>([]);
	radianceEnabled = $state(false);
	divineHonorEnabled = $state(false);
	warScreamEnabled = $state(false);
	emboldCryEnabled = $state(false);
	vengefulSpiritEnabled = $state(false);
	fortitudeEnabled = $state(false);
	eldritchCallEnabled = $state(false);
	atreeToggles = $state<Record<string, boolean>>({});
	atreeSliders = $state<Record<string, number>>({});
	powderSpecialToggles = $state<Record<string, boolean>>({});
	armorPowderBoosts = $state<Record<string, number>>({});

	constructor() {
		persisted<PersistedBuildState>(
			'wynnextras-build',
			2,
			() => ({
				level: this.level,
				classType: this.classType,
				buildName: this.buildName,
				customBuildName: this.customBuildName,
				isFavorited: this.isFavorited,
				equipment: this.equipment,
				powders: this.powders,
				skillPoints: this.skillPoints,
				tomes: this.tomes,
				guildTomeSkillPoints: this.guildTomeSkillPoints,
				aspects: this.aspects,
				aspectTiers: this.aspectTiers,
				savedCraftedItems: this.savedCraftedItems,
				favoritedCraftedItemNames: this.favoritedCraftedItemNames,
				craftedSources: this.craftedSources,
				activeAbilityNodes: this.activeAbilityNodes,
				radianceEnabled: this.radianceEnabled,
				divineHonorEnabled: this.divineHonorEnabled,
				warScreamEnabled: this.warScreamEnabled,
				emboldCryEnabled: this.emboldCryEnabled,
				vengefulSpiritEnabled: this.vengefulSpiritEnabled,
				fortitudeEnabled: this.fortitudeEnabled,
				eldritchCallEnabled: this.eldritchCallEnabled,
				atreeToggles: this.atreeToggles,
				atreeSliders: this.atreeSliders,
				powderSpecialToggles: this.powderSpecialToggles,
				armorPowderBoosts: this.armorPowderBoosts
			}),
			(state) => {
				this.level = state.level;
				this.classType = state.classType;
				this.buildName = state.buildName;
				this.customBuildName = state.customBuildName;
				this.isFavorited = state.isFavorited;
				this.equipment = state.equipment;
				this.powders = state.powders;
				this.skillPoints = state.skillPoints;
				this.tomes = state.tomes;
				this.guildTomeSkillPoints = state.guildTomeSkillPoints;
				this.aspects = state.aspects;
				this.aspectTiers = state.aspectTiers;
				this.savedCraftedItems = state.savedCraftedItems;
				this.favoritedCraftedItemNames = state.favoritedCraftedItemNames;
				this.craftedSources = state.craftedSources;
				this.activeAbilityNodes = state.activeAbilityNodes;
				this.radianceEnabled = state.radianceEnabled;
				this.divineHonorEnabled = state.divineHonorEnabled;
				this.warScreamEnabled = state.warScreamEnabled;
				this.emboldCryEnabled = state.emboldCryEnabled;
				this.vengefulSpiritEnabled = state.vengefulSpiritEnabled;
				this.fortitudeEnabled = state.fortitudeEnabled;
				this.eldritchCallEnabled = state.eldritchCallEnabled;
				this.atreeToggles = state.atreeToggles;
				this.atreeSliders = state.atreeSliders;
				this.powderSpecialToggles = state.powderSpecialToggles;
				this.armorPowderBoosts = state.armorPowderBoosts;
			},
			(state, fromVersion) => {
				// Fruma migration: bump default level from 106 to 121
				if (fromVersion < 2 && state.level === 106) state.level = 121;
				return state as PersistedBuildState;
			}
		);
	}

	setLevel(level: number, maxLevel = 121) {
		this.level = Math.max(1, Math.min(maxLevel, level));
	}

	setClass(classType: ClassType) {
		this.classType = classType;
		this.aspects = Array(5).fill(null);
		this.aspectTiers = Array(5).fill(0);
		this.activeAbilityNodes = [];
		this.atreeToggles = {};
		this.atreeSliders = {};
	}

	setEquipment(slot: EquipmentSlot, item: Item | null) {
		this.equipment = { ...this.equipment, [slot]: item };
		this.powders = { ...this.powders, [slot]: [] };
		const rest = { ...this.craftedSources };
		delete rest[slot];
		this.craftedSources = rest;
	}

	clearEquipment(slot: EquipmentSlot) {
		this.equipment = { ...this.equipment, [slot]: null };
		this.powders = { ...this.powders, [slot]: [] };
		const rest = { ...this.craftedSources };
		delete rest[slot];
		this.craftedSources = rest;
	}

	clearAllEquipment() {
		this.equipment = emptyEquipment();
		this.powders = emptyPowders();
		this.skillPoints = emptySkillPoints();
		this.craftedSources = {};
		this.activeAbilityNodes = [];
		this.atreeToggles = {};
		this.atreeSliders = {};
	}

	setPowders(slot: EquipmentSlot, powders: PowderAssignment[]) {
		this.powders = { ...this.powders, [slot]: powders };
	}

	addPowder(slot: EquipmentSlot, powder: PowderAssignment) {
		const item = this.equipment[slot];
		const current = this.powders[slot];
		if (!item || current.length >= item.powderSlots) return;
		this.powders = { ...this.powders, [slot]: [...current, powder] };
	}

	removePowder(slot: EquipmentSlot, index: number) {
		this.powders = {
			...this.powders,
			[slot]: this.powders[slot].filter((_, i) => i !== index)
		};
	}

	setSkillPoint(skill: keyof SkillPoints, value: number) {
		this.skillPoints = { ...this.skillPoints, [skill]: clampManualSkillPoint(value) };
	}

	setSkillPoints(points: SkillPoints) {
		this.skillPoints = {
			strength: clampManualSkillPoint(points.strength),
			dexterity: clampManualSkillPoint(points.dexterity),
			intelligence: clampManualSkillPoint(points.intelligence),
			defense: clampManualSkillPoint(points.defense),
			agility: clampManualSkillPoint(points.agility)
		};
	}

	resetSkillPoints() {
		this.skillPoints = emptySkillPoints();
	}

	setTome(slot: TomeSlot, tomeName: string | null) {
		this.tomes = { ...this.tomes, [slot]: tomeName };
	}

	setGuildTomeSkillPoint(skill: keyof SkillPoints, value: number) {
		this.guildTomeSkillPoints = {
			...this.guildTomeSkillPoints,
			[skill]: Math.max(0, Math.min(4, value))
		};
	}

	setAspect(index: number, name: string | null) {
		const next = [...this.aspects];
		next[index] = name;
		this.aspects = next;
	}

	setAspects(aspects: (string | null)[]) {
		this.aspects = aspects;
	}

	setAspectTier(index: number, tier: number) {
		const next = [...this.aspectTiers];
		next[index] = tier;
		this.aspectTiers = next;
	}

	setAspectTiers(tiers: number[]) {
		this.aspectTiers = tiers;
	}

	setBuildName(name: string) {
		this.buildName = name;
	}

	setCustomBuildName(name: string | null) {
		this.customBuildName = name;
	}

	setFavorited(fav: boolean) {
		this.isFavorited = fav;
	}

	saveCraftedItem(item: Item) {
		const idx = this.savedCraftedItems.findIndex((i) => i.name === item.name);
		if (idx >= 0) {
			const next = [...this.savedCraftedItems];
			next[idx] = item;
			this.savedCraftedItems = next;
		} else {
			this.savedCraftedItems = [...this.savedCraftedItems, item];
		}
	}

	removeSavedCraftedItem(name: string) {
		this.savedCraftedItems = this.savedCraftedItems.filter((i) => i.name !== name);
	}

	toggleFavoriteCraftedItem(name: string) {
		const isFav = this.favoritedCraftedItemNames.includes(name);
		this.favoritedCraftedItemNames = isFav
			? this.favoritedCraftedItemNames.filter((n) => n !== name)
			: [...this.favoritedCraftedItemNames, name];
	}

	setCraftedSource(slot: EquipmentSlot, data: CraftedSourceData | null) {
		if (data === null) {
			const rest = { ...this.craftedSources };
			delete rest[slot];
			this.craftedSources = rest;
		} else {
			this.craftedSources = { ...this.craftedSources, [slot]: data };
		}
	}

	setActiveAbilityNodes(ids: number[]) {
		this.activeAbilityNodes = ids;
	}

	setRadiance(enabled: boolean) {
		this.radianceEnabled = enabled;
	}

	setDivineHonor(enabled: boolean) {
		this.divineHonorEnabled = enabled;
	}

	setWarScream(enabled: boolean) {
		this.warScreamEnabled = enabled;
	}

	setEmboldCry(enabled: boolean) {
		this.emboldCryEnabled = enabled;
	}

	setVengefulSpirit(enabled: boolean) {
		this.vengefulSpiritEnabled = enabled;
	}

	setFortitude(enabled: boolean) {
		this.fortitudeEnabled = enabled;
	}

	setEldritchCall(enabled: boolean) {
		this.eldritchCallEnabled = enabled;
	}

	setAtreeToggle(toggleName: string, active: boolean) {
		this.atreeToggles = { ...this.atreeToggles, [toggleName]: active };
	}

	setAtreeSlider(sliderName: string, value: number) {
		this.atreeSliders = { ...this.atreeSliders, [sliderName]: value };
	}

	setPowderSpecialToggle(name: string, enabled: boolean) {
		this.powderSpecialToggles = { ...this.powderSpecialToggles, [name]: enabled };
	}

	setArmorPowderBoost(element: string, value: number) {
		this.armorPowderBoosts = { ...this.armorPowderBoosts, [element]: value };
	}

	renameCraftedInSlot(slot: EquipmentSlot, newName: string) {
		const item = this.equipment[slot];
		if (!item || !item.isCrafted) return;
		const renamed = { ...item, name: newName, displayName: newName };
		this.equipment = { ...this.equipment, [slot]: renamed };
		this.savedCraftedItems = this.savedCraftedItems.map((i) =>
			i.name === item.name ? renamed : i
		);
	}

	resetBuild() {
		this.level = 121;
		this.classType = 'warrior';
		this.equipment = emptyEquipment();
		this.powders = emptyPowders();
		this.skillPoints = emptySkillPoints();
		this.tomes = emptyTomes();
		this.guildTomeSkillPoints = emptySkillPoints();
		this.aspects = Array(5).fill(null);
		this.aspectTiers = Array(5).fill(0);
		this.buildName = 'My Build';
		this.customBuildName = null;
		this.isFavorited = false;
		this.craftedSources = {};
		this.radianceEnabled = false;
		this.divineHonorEnabled = false;
		this.warScreamEnabled = false;
		this.emboldCryEnabled = false;
		this.vengefulSpiritEnabled = false;
		this.fortitudeEnabled = false;
		this.eldritchCallEnabled = false;
		this.activeAbilityNodes = [];
		this.atreeToggles = {};
		this.atreeSliders = {};
		this.powderSpecialToggles = {};
		this.armorPowderBoosts = {};
	}
}

export const buildStore = new BuildStore();

// Selector helpers
export function getEquippedItems(state: BuildStore): Item[] {
	return EQUIPMENT_SLOTS.map((slot) => state.equipment[slot]).filter(
		(item): item is Item => item !== null
	);
}

export function getTotalSkillReqs(state: BuildStore): SkillPoints {
	const reqs = emptySkillPoints();
	for (const slot of EQUIPMENT_SLOTS) {
		const item = state.equipment[slot];
		if (!item) continue;
		for (const [skill, val] of Object.entries(item.skillReqs)) {
			const key = skill as keyof SkillPoints;
			reqs[key] = Math.max(reqs[key], val ?? 0);
		}
	}
	return reqs;
}
