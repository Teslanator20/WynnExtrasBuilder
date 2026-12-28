// Svelte 5 rune store for loaded game data (ported from Zustand dataStore)

import type { Item, ItemType } from '../data/items';
import type { ParsedTome, ParsedAspect } from '../data/parser';
import type { AbilityNode } from '../data/atree';
import type { ItemSet } from '../data/sets';
import type { CraftingRecipe, CraftingIngredient, CraftingSkill } from '../data/crafting';

export type DataSource = 'production' | 'legacy';

class DataStore {
	isLoading = $state(false);
	error = $state<string | null>(null);
	isLoaded = $state(false);
	dataSource = $state<DataSource | null>(null);

	items = $state<Item[]>([]);
	itemsByName = $state<Map<string, Item>>(new Map());
	itemsById = $state<Map<number, Item>>(new Map());
	itemsByType = $state<Map<ItemType, Item[]>>(new Map());
	tomes = $state<ParsedTome[]>([]);
	tomesByType = $state<Map<string, ParsedTome[]>>(new Map());
	aspects = $state<ParsedAspect[]>([]);
	aspectsByClass = $state<Map<string, ParsedAspect[]>>(new Map());
	atreeData = $state<Record<string, AbilityNode[]>>({});
	sets = $state<ItemSet[]>([]);
	setsByName = $state<Map<string, ItemSet>>(new Map());
	recipes = $state<CraftingRecipe[]>([]);
	ingredients = $state<CraftingIngredient[]>([]);
	majIds = $state<Record<string, { displayName: string; description: string }>>({});

	// isLoaded is set to true only when setLoading(false) is called (after ALL data is loaded)
	setLoading(isLoading: boolean) {
		this.isLoading = isLoading;
		if (!isLoading) this.isLoaded = true;
	}

	setError(error: string | null) {
		this.error = error;
	}

	setDataSource(dataSource: DataSource | null) {
		this.dataSource = dataSource;
	}

	setItems(items: Item[]) {
		const itemsByName = new Map<string, Item>();
		const itemsById = new Map<number, Item>();
		const itemsByType = new Map<ItemType, Item[]>();

		for (const item of items) {
			if (item.persistent) continue; // Skip remap stubs from search/browse
			itemsByName.set(item.name.toLowerCase(), item);
			if (item.id !== undefined) {
				itemsById.set(item.id, item);
			}
			const typeList = itemsByType.get(item.type) || [];
			typeList.push(item);
			itemsByType.set(item.type, typeList);
		}
		// Add remapID redirects so old IDs resolve to the replacement item
		for (const item of items) {
			if (item.remapID !== undefined && item.id !== undefined) {
				const target = itemsById.get(item.remapID);
				if (target) itemsById.set(item.id, target);
			}
		}

		this.items = items.filter((i) => !i.persistent);
		this.itemsByName = itemsByName;
		this.itemsById = itemsById;
		this.itemsByType = itemsByType;
	}

	setTomes(tomes: ParsedTome[]) {
		const tomesByType = new Map<string, ParsedTome[]>();
		for (const tome of tomes) {
			const list = tomesByType.get(tome.type) || [];
			list.push(tome);
			tomesByType.set(tome.type, list);
		}
		this.tomes = tomes;
		this.tomesByType = tomesByType;
	}

	setAspects(aspects: ParsedAspect[]) {
		const aspectsByClass = new Map<string, ParsedAspect[]>();
		for (const aspect of aspects) {
			const list = aspectsByClass.get(aspect.class) || [];
			list.push(aspect);
			aspectsByClass.set(aspect.class, list);
		}
		this.aspects = aspects;
		this.aspectsByClass = aspectsByClass;
	}

	setAtreeData(data: Record<string, AbilityNode[]>) {
		this.atreeData = data;
	}

	setSets(sets: ItemSet[]) {
		const setsByName = new Map<string, ItemSet>();
		for (const s of sets) {
			setsByName.set(s.name, s);
		}
		this.sets = sets;
		this.setsByName = setsByName;
	}

	setRecipes(recipes: CraftingRecipe[]) {
		this.recipes = recipes;
	}

	setIngredients(ingredients: CraftingIngredient[]) {
		this.ingredients = ingredients;
	}

	setMajIds(majIds: Record<string, { displayName: string; description: string }>) {
		this.majIds = majIds;
	}

	searchItems(query: string, type?: ItemType): Item[] {
		const q = query.toLowerCase().trim();
		if (!q) return type ? this.getItemsByType(type) : [];

		let pool = this.items;
		if (type) {
			pool = this.itemsByType.get(type) || [];
		}

		return pool
			.filter((item) => item.name.toLowerCase().includes(q))
			.sort((a, b) => {
				const aStarts = a.name.toLowerCase().startsWith(q);
				const bStarts = b.name.toLowerCase().startsWith(q);
				if (aStarts !== bStarts) return aStarts ? -1 : 1;
				return b.level - a.level;
			})
			.slice(0, 100);
	}

	getItemByName(name: string): Item | undefined {
		return this.itemsByName.get(name.toLowerCase());
	}

	getItemById(id: number): Item | undefined {
		return this.itemsById.get(id);
	}

	getItemsByType(type: ItemType): Item[] {
		return this.itemsByType.get(type) || [];
	}

	searchTomes(query: string, type?: string): ParsedTome[] {
		const q = query.toLowerCase().trim();
		let pool = this.tomes;
		if (type) {
			pool = this.tomesByType.get(type) || [];
		}
		if (!q) return pool.slice(0, 30);
		return pool
			.filter((t) => t.name.toLowerCase().includes(q))
			.sort((a, b) => {
				const aStarts = a.name.toLowerCase().startsWith(q);
				const bStarts = b.name.toLowerCase().startsWith(q);
				if (aStarts !== bStarts) return aStarts ? -1 : 1;
				return b.level - a.level;
			})
			.slice(0, 30);
	}

	getAspectsForClass(className: string): ParsedAspect[] {
		return this.aspectsByClass.get(className.toLowerCase()) || [];
	}

	searchIngredients(query: string, skill?: CraftingSkill): CraftingIngredient[] {
		let pool = this.ingredients;
		if (skill) pool = pool.filter((i) => i.skills.includes(skill));
		const q = query.toLowerCase().trim();
		if (!q) return pool.slice(0, 50);
		return pool
			.filter((i) => i.displayName.toLowerCase().includes(q))
			.sort((a, b) => {
				const aStarts = a.displayName.toLowerCase().startsWith(q);
				const bStarts = b.displayName.toLowerCase().startsWith(q);
				if (aStarts !== bStarts) return aStarts ? -1 : 1;
				return b.level - a.level;
			})
			.slice(0, 50);
	}
}

export const dataStore = new DataStore();
