// Svelte 5 rune store for favorited builds, items, and crafting recipes.
// Writes through to Supabase when user is logged in. (ported from Zustand favoritesStore)

import type { ClassType, Item } from '../data/items';
import type { DataSource } from './dataStore.svelte';
import { persisted } from './persisted.svelte';
import {
	fetchFavorites,
	upsertBuild,
	deleteBuild,
	upsertItem,
	deleteItem,
	upsertRecipe,
	deleteRecipe,
	upsertFolder as upsertRemoteFolder,
	deleteFolder as deleteRemoteFolder,
	upsertRecipeFolder as upsertRemoteRecipeFolder,
	deleteRecipeFolder as deleteRemoteRecipeFolder
} from '../supabase';

export interface RecentBuild {
	hash: string;
	name: string;
	classType: ClassType;
	level: number;
	viewedAt: number;
	dataSource?: DataSource;
}

export interface FavoritedBuild {
	id: string;
	name: string;
	hash: string;
	classType: ClassType;
	level: number;
	savedAt: number;
	tags?: string[];
	archetypes?: string[];
	description?: string;
	weaponName?: string;
	publishedId?: string;
	folderId?: string; // kept for backwards-compat with persisted data
	folderIds?: string[]; // multi-folder support (builds can belong to many folders)
	dataSource?: DataSource;
}

export interface Folder {
	id: string;
	name: string;
	createdAt: number;
}

export interface FavoritedItem {
	name: string;
	displayName?: string;
	rarity: string;
	type: string;
	level: number;
	isCrafted?: boolean;
	crHash?: string;
	savedAt: number;
}

export interface FavoritedRecipe {
	recipeId: number;
	name: string;
	skill: string;
	type: string;
	crHash: string;
	savedAt: number;
	folderId?: string;
}

interface PersistedFavoritesState {
	builds: FavoritedBuild[];
	items: FavoritedItem[];
	recipes: FavoritedRecipe[];
	recentBuilds: RecentBuild[];
	folders: Folder[];
	recipeFolders: Folder[];
	syncing: boolean;
	saveError: string | null;
}

class FavoritesStore {
	builds = $state<FavoritedBuild[]>([]);
	items = $state<FavoritedItem[]>([]);
	recipes = $state<FavoritedRecipe[]>([]);
	recentBuilds = $state<RecentBuild[]>([]);
	folders = $state<Folder[]>([]);
	recipeFolders = $state<Folder[]>([]);
	syncing = $state(false);
	saveError = $state<string | null>(null);

	constructor() {
		persisted<PersistedFavoritesState>(
			'wynnextras-favorites',
			2,
			() => ({
				builds: this.builds,
				items: this.items,
				recipes: this.recipes,
				recentBuilds: this.recentBuilds,
				folders: this.folders,
				recipeFolders: this.recipeFolders,
				syncing: this.syncing,
				saveError: this.saveError
			}),
			(state) => {
				this.builds = state.builds;
				this.items = state.items;
				this.recipes = state.recipes;
				this.recentBuilds = state.recentBuilds;
				this.folders = state.folders;
				this.recipeFolders = state.recipeFolders;
				this.syncing = state.syncing;
				this.saveError = state.saveError;
			},
			(state, fromVersion) => {
				// Fruma migration: old production (undefined) → legacy, old beta → production
				if (fromVersion < 2 && state.builds) {
					state.builds = state.builds.map((b) => ({
						...b,
						dataSource:
							(b.dataSource as string) === 'beta' ? 'production' : b.dataSource || 'legacy'
					}));
					if (state.recentBuilds) {
						state.recentBuilds = state.recentBuilds.map((b) => ({
							...b,
							dataSource:
								(b.dataSource as string) === 'beta' ? 'production' : b.dataSource || 'legacy'
						}));
					}
				}
				return state as PersistedFavoritesState;
			}
		);
	}

	clearSaveError() {
		this.saveError = null;
	}

	addRecentBuild(build: Omit<RecentBuild, 'viewedAt'>) {
		const filtered = this.recentBuilds.filter((b) => b.hash !== build.hash);
		this.recentBuilds = [{ ...build, viewedAt: Date.now() }, ...filtered].slice(0, 15);
	}

	addBuild(build: Omit<FavoritedBuild, 'id' | 'savedAt'>, userId?: string | null) {
		if (this.builds.length >= 200) {
			this.saveError = 'Build limit reached (200 max). Remove a build to save new ones.';
			return;
		}
		if (this.builds.some((b) => b.hash === build.hash)) return;
		const base = build.name;
		let name = base;
		let n = 2;
		while (this.builds.some((b) => b.name === name)) name = `${base} #${n++}`;
		const entry: FavoritedBuild = { ...build, name, id: crypto.randomUUID(), savedAt: Date.now() };
		if (userId) {
			upsertBuild(userId, entry).then((err) => {
				if (err) this.saveError = `Failed to save build: ${err}`;
			});
		}
		this.builds = [entry, ...this.builds];
		this.saveError = null;
	}

	removeBuild(id: string, userId?: string | null) {
		if (userId) deleteBuild(userId, id);
		this.builds = this.builds.filter((b) => b.id !== id);
	}

	renameBuild(id: string, newName: string, userId?: string | null) {
		this.builds = this.builds.map((b) => (b.id === id ? { ...b, name: newName } : b));
		const entry = this.builds.find((b) => b.id === id);
		if (userId && entry) upsertBuild(userId, entry);
	}

	updateBuildMeta(
		id: string,
		meta: Partial<
			Pick<
				FavoritedBuild,
				| 'tags'
				| 'archetypes'
				| 'description'
				| 'weaponName'
				| 'publishedId'
				| 'folderId'
				| 'folderIds'
			>
		>,
		userId?: string | null
	) {
		this.builds = this.builds.map((b) => (b.id === id ? { ...b, ...meta } : b));
		const entry = this.builds.find((b) => b.id === id);
		if (userId && entry) upsertBuild(userId, entry);
	}

	hasBuild(hash: string): boolean {
		return this.builds.some((b) => b.hash === hash);
	}

	toggleItem(item: Item, crHash?: string, userId?: string | null) {
		if (this.items.some((i) => i.name === item.name)) {
			if (userId) deleteItem(userId, item.name);
			this.items = this.items.filter((i) => i.name !== item.name);
			return;
		}
		const fav: FavoritedItem = {
			name: item.name,
			displayName: item.displayName,
			rarity: item.rarity,
			type: item.type,
			level: item.level,
			isCrafted: item.isCrafted ?? false,
			crHash,
			savedAt: Date.now()
		};
		if (userId) upsertItem(userId, fav);
		this.items = [fav, ...this.items];
	}

	removeItem(name: string, userId?: string | null) {
		if (userId) deleteItem(userId, name);
		this.items = this.items.filter((i) => i.name !== name);
	}

	renameItem(name: string, newDisplayName: string, userId?: string | null) {
		this.items = this.items.map((i) =>
			i.name === name ? { ...i, displayName: newDisplayName } : i
		);
		const entry = this.items.find((i) => i.name === name);
		if (userId && entry) upsertItem(userId, entry);
	}

	hasItem(name: string): boolean {
		return this.items.some((i) => i.name === name);
	}

	toggleRecipe(recipe: Omit<FavoritedRecipe, 'savedAt'>, userId?: string | null) {
		if (this.recipes.some((r) => r.crHash === recipe.crHash)) {
			if (userId) deleteRecipe(userId, recipe.crHash);
			this.recipes = this.recipes.filter((r) => r.crHash !== recipe.crHash);
			return;
		}
		const entry: FavoritedRecipe = { ...recipe, savedAt: Date.now() };
		if (userId) upsertRecipe(userId, entry);
		this.recipes = [entry, ...this.recipes];
	}

	hasRecipe(crHash: string): boolean {
		return this.recipes.some((r) => r.crHash === crHash);
	}

	renameRecipe(crHash: string, newName: string, userId?: string | null) {
		this.recipes = this.recipes.map((r) => (r.crHash === crHash ? { ...r, name: newName } : r));
		const entry = this.recipes.find((r) => r.crHash === crHash);
		if (userId && entry) upsertRecipe(userId, entry);
	}

	createFolder(name: string, userId?: string | null): string {
		const id = crypto.randomUUID();
		const folder = { id, name, createdAt: Date.now() };
		this.folders = [...this.folders, folder];
		if (userId) upsertRemoteFolder(userId, folder);
		return id;
	}

	renameFolder(id: string, name: string, userId?: string | null) {
		this.folders = this.folders.map((f) => (f.id === id ? { ...f, name } : f));
		const folder = this.folders.find((f) => f.id === id);
		if (userId && folder) upsertRemoteFolder(userId, folder);
	}

	deleteFolder(id: string, userId?: string | null) {
		if (userId) deleteRemoteFolder(userId, id);
		this.folders = this.folders.filter((f) => f.id !== id);
		this.builds = this.builds.map((b) => ({
			...b,
			folderId: b.folderId === id ? undefined : b.folderId,
			folderIds: b.folderIds?.filter((fid) => fid !== id)
		}));
	}

	mergeFolders(incoming: Folder[], userId?: string | null) {
		const existing = new Set(this.folders.map((f) => f.id));
		const toAdd = incoming.filter((f) => f.id && f.name && !existing.has(f.id));
		if (userId) toAdd.forEach((f) => upsertRemoteFolder(userId, f));
		if (toAdd.length > 0) this.folders = [...this.folders, ...toAdd];
	}

	createRecipeFolder(name: string, userId?: string | null): string {
		const id = crypto.randomUUID();
		const folder = { id, name, createdAt: Date.now() };
		this.recipeFolders = [...this.recipeFolders, folder];
		if (userId) upsertRemoteRecipeFolder(userId, folder);
		return id;
	}

	renameRecipeFolder(id: string, name: string, userId?: string | null) {
		this.recipeFolders = this.recipeFolders.map((f) => (f.id === id ? { ...f, name } : f));
		const folder = this.recipeFolders.find((f) => f.id === id);
		if (userId && folder) upsertRemoteRecipeFolder(userId, folder);
	}

	deleteRecipeFolder(id: string, userId?: string | null) {
		if (userId) deleteRemoteRecipeFolder(userId, id);
		this.recipeFolders = this.recipeFolders.filter((f) => f.id !== id);
		this.recipes = this.recipes.map((r) => (r.folderId === id ? { ...r, folderId: undefined } : r));
	}

	setRecipeFolder(crHash: string, folderId: string | undefined, userId?: string | null) {
		this.recipes = this.recipes.map((r) => (r.crHash === crHash ? { ...r, folderId } : r));
		const entry = this.recipes.find((r) => r.crHash === crHash);
		if (userId && entry) upsertRecipe(userId, entry);
	}

	async syncFromSupabase(userId: string) {
		this.syncing = true;
		try {
			const remote = await fetchFavorites(userId);
			const {
				builds: localBuilds,
				items: localItems,
				recipes: localRecipes,
				folders: localFolders,
				recipeFolders: localRecipeFolders
			} = this;

			// Push local-only data to Supabase (handles first login, offline adds, etc.)
			// Migrate old Date.now()-style IDs to UUIDs while pushing
			const pushes: Promise<unknown>[] = [];
			const isUuid = (id: string) =>
				/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
			const remoteIds = new Set(remote.builds.map((b) => b.id));
			const reIdMap = new Map<string, string>();
			for (const build of localBuilds) {
				if (!remoteIds.has(build.id)) {
					const id = isUuid(build.id) ? build.id : crypto.randomUUID();
					if (id !== build.id) reIdMap.set(build.id, id);
					pushes.push(upsertBuild(userId, { ...build, id }));
				}
			}

			const remoteItemNames = new Set(remote.items.map((i) => i.name));
			for (const item of localItems) {
				if (!remoteItemNames.has(item.name)) pushes.push(upsertItem(userId, item));
			}

			const remoteRecipeHashes = new Set(remote.recipes.map((r) => r.crHash));
			for (const recipe of localRecipes) {
				if (!remoteRecipeHashes.has(recipe.crHash)) pushes.push(upsertRecipe(userId, recipe));
			}

			const remoteFolderIds = new Set(remote.folders.map((f) => f.id));
			for (const folder of localFolders) {
				if (!remoteFolderIds.has(folder.id)) pushes.push(upsertRemoteFolder(userId, folder));
			}

			const remoteRecipeFolderIds = new Set(remote.recipeFolders.map((f) => f.id));
			for (const folder of localRecipeFolders) {
				if (!remoteRecipeFolderIds.has(folder.id))
					pushes.push(upsertRemoteRecipeFolder(userId, folder));
			}

			// Wait for all pushes to complete before merging state
			await Promise.allSettled(pushes);

			// Merge: apply ID migrations, then add remote-only items
			const localWithNewIds =
				reIdMap.size > 0
					? this.builds.map((b) => (reIdMap.has(b.id) ? { ...b, id: reIdMap.get(b.id)! } : b))
					: this.builds;
			const localBuildIds = new Set(localWithNewIds.map((b) => b.id));
			this.builds = [
				...localWithNewIds,
				...remote.builds.filter((b) => !localBuildIds.has(b.id))
			].slice(0, 200);
			const localItemNames = new Set(this.items.map((i) => i.name));
			this.items = [...this.items, ...remote.items.filter((i) => !localItemNames.has(i.name))];
			const localRecipeHashes = new Set(this.recipes.map((r) => r.crHash));
			this.recipes = [
				...this.recipes,
				...remote.recipes.filter((r) => !localRecipeHashes.has(r.crHash))
			];
			const localFolderIds = new Set(this.folders.map((f) => f.id));
			this.folders = [...this.folders, ...remote.folders.filter((f) => !localFolderIds.has(f.id))];
			const localRFolderIds = new Set(this.recipeFolders.map((f) => f.id));
			this.recipeFolders = [
				...this.recipeFolders,
				...remote.recipeFolders.filter((f) => !localRFolderIds.has(f.id))
			];
		} finally {
			this.syncing = false;
		}
	}
}

export const favoritesStore = new FavoritesStore();
