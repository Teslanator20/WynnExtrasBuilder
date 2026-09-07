// Loads game data on app startup (ported from React's useLoadData hook)

import { dataStore, type DataSource } from '../stores/dataStore.svelte';
import { fetchData } from './loader';
import {
	parseItemsData,
	parseTomesData,
	parseAspectsData,
	parseSetsData,
	parseRecipesData,
	parseIngredientsData
} from './parser';
import type { AbilityNode } from './atree';

/**
 * Call from an `$effect` with the desired data source; re-run when `source` changes.
 * Mirrors the React hook's two effects (source-switch reset + load-if-needed) as one
 * effect body, since Svelte's `$effect` already re-runs on reactive dependency change.
 */
export function loadGameData(source: DataSource = 'production') {
	if (dataStore.isLoaded && dataStore.dataSource !== null && dataStore.dataSource !== source) {
		dataStore.isLoaded = false;
		dataStore.dataSource = null;
	}

	if (dataStore.isLoaded || dataStore.isLoading) return;

	const basePath = source === 'legacy' ? '/data/legacy' : '/data';
	// Version suffix busts IndexedDB cache when data changes.
	const cachePrefix = source === 'legacy' ? 'legacy_v1_' : 'fruma_v5_';

	async function load() {
		dataStore.setLoading(true);
		try {
			const [rawItems, rawTomes, rawAspects, rawAtree, rawRecipes, rawIngreds, rawMajIds, rawLegacySets] =
				await Promise.all([
					fetchData<{ items: never[]; sets?: Record<string, unknown> }>(
						`${basePath}/items.json`,
						`${cachePrefix}items`
					).catch(() => ({ items: [] })),
					fetchData<{ tomes: never[] }>(`${basePath}/tomes.json`, `${cachePrefix}tomes`).catch(() => ({
						tomes: []
					})),
					fetchData<Record<string, never[]>>(`${basePath}/aspects.json`, `${cachePrefix}aspects`).catch(
						() => ({})
					),
					fetchData<Record<string, AbilityNode[]>>(`${basePath}/atree.json`, `${cachePrefix}atree`).catch(
						() => ({})
					),
					fetchData<{ recipes: never[] }>(`${basePath}/recipes.json`, `${cachePrefix}recipes`).catch(
						() => ({ recipes: [] })
					),
					fetchData<never[]>(`${basePath}/ingreds.json`, `${cachePrefix}ingreds`).catch(() => []),
					fetchData<Record<string, { displayName: string; description: string }>>(
						`${basePath}/majid.json`,
						`${cachePrefix}majids`
					).catch(() => ({})),
					// Legacy uses separate sets.json; production has sets embedded in items.json
					source === 'legacy'
						? fetchData<Record<string, unknown>>(`${basePath}/sets.json`, `${cachePrefix}sets`).catch(
								() => ({})
							)
						: Promise.resolve(null)
				]);

			const items = parseItemsData(rawItems);
			dataStore.setItems(items);

			const tomes = parseTomesData(rawTomes);
			dataStore.setTomes(tomes);

			const aspects = parseAspectsData(rawAspects);
			dataStore.setAspects(aspects);

			dataStore.setAtreeData(rawAtree);

			// Sets: embedded in items.json for production, separate file for legacy
			const rawSets = rawLegacySets ?? (rawItems as { sets?: Record<string, unknown> }).sets ?? {};
			const sets = parseSetsData(rawSets);
			// Assign set membership to items (items.json doesn't have set fields)
			for (const itemSet of sets) {
				for (const itemName of itemSet.items) {
					const item = items.find((i) => i.name === itemName);
					if (item) item.set = itemSet.name;
				}
			}
			dataStore.setSets(sets);

			const recipes = parseRecipesData(rawRecipes);
			dataStore.setRecipes(recipes);

			const ingredients = parseIngredientsData(rawIngreds as never[]);
			dataStore.setIngredients(ingredients);

			dataStore.setMajIds(rawMajIds);

			dataStore.setDataSource(source);
			dataStore.setLoading(false);
		} catch (err) {
			dataStore.setError(err instanceof Error ? err.message : 'Failed to load data');
			dataStore.setLoading(false);
		}
	}

	load();
}
