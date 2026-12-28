<script lang="ts">
	import { fly, slide } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import {
		favoritesStore,
		type FavoritedBuild,
		type FavoritedRecipe
	} from '$lib/stores/favoritesStore.svelte';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import ItemIcon from '$lib/components/ui/ItemIcon.svelte';
	import Modal from '$lib/components/ui/Modal.svelte';
	import { toggleInSet } from '$lib/utils/set';
	import { timeAgo } from '$lib/utils/format';
	import { RARITY_COLORS } from '$lib/theme/colors';
	import type { ClassType, ItemType } from '$lib/data/items';
	import type { AbilityTree } from '$lib/data/atree';
	import {
		decodeWynnBuilderHash,
		extractWynnBuilderHash,
		decodeWPBHash,
		decodeWBAtreeBits,
		decodeCraftedWBHash,
		detectHashDataSource
	} from '$lib/calc/encoding';
	import { calculateCraft } from '$lib/calc/crafting';
	import type { CraftingSlot } from '$lib/calc/crafting';
	import { publishBuild, unpublishBuild, incrementBuildSaves } from '$lib/supabase';
	import {
		PREDEFINED_TAGS,
		TAG_COLORS,
		CLASS_ARCHETYPES,
		ARCHETYPE_COLORS
	} from '$lib/data/libraryConstants';
	import { clickOutside } from '$lib/actions/clickOutside';
	import LibIcon from './LibIcon.svelte';
	import RenameInput from './RenameInput.svelte';
	import TagChips from './TagChips.svelte';
	import CheckCircle from './CheckCircle.svelte';
	import EmptyState from './EmptyState.svelte';

	const CLASS_COLORS: Record<ClassType, string> = {
		warrior: '#FF5555',
		archer: '#55FF55',
		mage: '#55FFFF',
		assassin: '#FFFF55',
		shaman: '#FF55FF'
	};

	const SKILL_LABELS: Record<string, string> = {
		ARMOURING: 'Armouring',
		TAILORING: 'Tailoring',
		WEAPONSMITHING: 'Weaponsmithing',
		WOODWORKING: 'Woodworking',
		JEWELING: 'Jeweling',
		COOKING: 'Cooking',
		ALCHEMISM: 'Alchemism',
		SCRIBING: 'Scribing'
	};

	const ID_SHORT: Record<string, string> = {
		rawSpellDamage: 'RawSpell',
		spellDamage: 'SDmg',
		manaRegen: 'MR',
		manaSteal: 'MS',
		walkSpeed: 'Speed',
		thunderDamage: 'TDmg',
		fireDamage: 'FDmg',
		waterDamage: 'WDmg',
		airDamage: 'ADmg',
		earthDamage: 'EDmg',
		rawMainAttackDamage: 'RawAtk',
		mainAttackDamage: 'AtkDmg',
		healthBonus: 'HP',
		rawHealthRegen: 'RawHR',
		healthRegen: 'HR',
		lifeSteal: 'LS',
		xpBonus: 'XP',
		lootBonus: 'Loot',
		rawStrength: 'STR',
		rawDexterity: 'DEX',
		rawIntelligence: 'INT',
		rawDefence: 'DEF',
		rawAgility: 'AGI',
		soulPointRegen: 'SPR',
		reflection: 'Reflect',
		thorns: 'Thorns',
		exploding: 'Explo',
		poison: 'Poison',
		criticalDamageBonus: 'CritDmg',
		knockback: 'KB',
		sprint: 'Sprint',
		jumpHeight: 'JH',
		eMdPct: 'EAtk%',
		eMdRaw: 'EAtk',
		eSdPct: 'ESpell%',
		eSdRaw: 'ESpell',
		eDamRaw: 'EDmgR',
		tMdPct: 'TAtk%',
		tMdRaw: 'TAtk',
		tSdPct: 'TSpell%',
		tSdRaw: 'TSpell',
		tDamRaw: 'TDmgR',
		wMdPct: 'WAtk%',
		wMdRaw: 'WAtk',
		wSdPct: 'WSpell%',
		wSdRaw: 'WSpell',
		wDamRaw: 'WDmgR',
		fMdPct: 'FAtk%',
		fMdRaw: 'FAtk',
		fSdPct: 'FSpell%',
		fSdRaw: 'FSpell',
		fDamRaw: 'FDmgR',
		aMdPct: 'AAtk%',
		aMdRaw: 'AAtk',
		aSdPct: 'ASpell%',
		aSdRaw: 'ASpell',
		aDamRaw: 'ADmgR',
		nMdPct: 'NAtk%',
		nMdRaw: 'NAtk',
		nSdPct: 'NSpell%',
		nSdRaw: 'NSpell',
		nDamPct: 'NDmg%',
		nDamRaw: 'NDmgR',
		rainbowDamage: 'ElDmg',
		rainbowRawDamage: 'ElDmgR',
		rainbowSpellDamage: 'ElSpell',
		rainbowRawSpellDamage: 'ElSpellR',
		rainbowMainAttackDamage: 'ElAtk',
		rainbowRawMainAttackDamage: 'ElAtkR',
		rawAttackSpeed: 'AtkSpd',
		maxMana: 'Mana',
		damageBonus: 'Dmg%',
		rawDamage: 'DmgR'
	};

	const RECIPE_TYPE_DISPLAY: Record<string, string> = {
		FOOD: 'Food',
		POTION: 'Potion',
		SCROLL: 'Scroll',
		HELMET: 'Helmet',
		CHESTPLATE: 'Chest',
		LEGGINGS: 'Legs',
		BOOTS: 'Boots',
		RING: 'Ring',
		BRACELET: 'Bracelet',
		NECKLACE: 'Necklace',
		SPEAR: 'Spear',
		BOW: 'Bow',
		WAND: 'Wand',
		DAGGER: 'Dagger',
		RELIK: 'Relik'
	};

	function computeArchetypesFromNodeIds(
		nodeIds: number[],
		classType: string,
		atreeData: AbilityTree,
		threshold = 4
	): string[] {
		const classKey = classType.charAt(0).toUpperCase() + classType.slice(1);
		const nodes = atreeData[classKey];
		if (!nodes) return [];
		const nodeMap = new Map<number, { archetype?: string }>();
		for (const node of nodes) nodeMap.set(node.id, node);
		const counts: Record<string, number> = {};
		for (const id of nodeIds) {
			const arch = nodeMap.get(id)?.archetype;
			if (arch) counts[arch] = (counts[arch] ?? 0) + 1;
		}
		return Object.entries(counts)
			.filter(([, c]) => c > threshold)
			.map(([a]) => a);
	}

	function detectClassFromAtreeBits(atreeBits: number[], atreeData: AbilityTree): ClassType | null {
		const classes: ClassType[] = ['warrior', 'archer', 'mage', 'assassin', 'shaman'];
		let bestClass: ClassType | null = null;
		let bestCount = 0;
		for (const c of classes) {
			try {
				const nodes = decodeWBAtreeBits(atreeBits, c, atreeData);
				if (nodes.length > bestCount) {
					bestCount = nodes.length;
					bestClass = c;
				}
			} catch {
				// Ignore decode errors while probing candidate classes.
			}
		}
		return bestCount > 0 ? bestClass : null;
	}

	type Tab = 'builds' | 'items' | 'recipes';

	let tab = $state<Tab>('builds');
	let query = $state('');
	let copiedId = $state<string | null>(null);
	let renamingId = $state<string | null>(null);
	let renameValue = $state('');
	let selectedIds = $state<Set<string>>(new Set());
	let selectMode = $state(false);
	let confirmDelistId = $state<string | null>(null);
	let isDragSelecting = false;
	let dragSelectValue = true;
	let importError = $state<string | null>(null);

	let showExportMenu = $state(false);
	let showImportDropdown = $state(false);
	let showSelExportMenu = $state(false);
	let exportCopied = $state(false);

	let showImportBuild = $state(false);
	let importBuildUrl = $state('');
	let importBuildStatus = $state<'idle' | 'success' | 'error'>('idle');

	let filterClass = $state<ClassType | 'all'>('all');
	let filterTags = $state<Set<string>>(new Set());
	let filterArchetypes = $state<Set<string>>(new Set());

	let editingTagsBuildId = $state<string | null>(null);

	let publishBuildId = $state<string | null>(null);
	let publishName = $state('');
	let publishDesc = $state('');
	let publishTags = $state<string[]>([]);
	let publishArchetypes = $state<string[]>([]);
	let publishing = $state(false);
	let publishDone = $state(false);
	let publishError = $state<string | null>(null);

	let confirmDeleteKey = $state<string | null>(null);

	let showBulkImport = $state(false);
	let bulkImportText = $state('');
	let bulkImportResult = $state<{
		buildsAdded: number;
		recipesAdded: number;
		errors: string[];
	} | null>(null);

	let copiedFolderId = $state<string | null>(null);
	let copiedRecipeFolderId = $state<string | null>(null);

	let expandedFolders = $state<Set<string>>(new Set());
	let renamingFolderId = $state<string | null>(null);
	let renameFolderValue = $state('');
	let showNewFolder = $state(false);
	let newFolderName = $state('');

	let dragBuildId = $state<string | null>(null);
	let dragOverFolderId = $state<string | null>(null);
	let dragRecipeCrHash = $state<string | null>(null);
	let dragOverRecipeFolderId = $state<string | null>(null);

	let recipeExpandedFolders = $state<Set<string>>(new Set());
	let renamingRecipeFolderId = $state<string | null>(null);
	let renamingRecipeFolderValue = $state('');
	let showNewRecipeFolder = $state(false);
	let newRecipeFolderName = $state('');
	let recipeFolderMenuCrHash = $state<string | null>(null);

	let fileInputEl: HTMLInputElement | undefined;

	$effect(() => {
		if (profileStore.userId) favoritesStore.syncFromSupabase(profileStore.userId);
	});

	const buildWeaponNames = $derived.by(() => {
		const map = new Map<string, string>();
		for (const build of favoritesStore.builds) {
			if (build.weaponName) {
				map.set(build.id, build.weaponName);
				continue;
			}
			try {
				if (build.hash.startsWith('WPB1:')) continue;
				const raw = build.hash.includes('#') ? build.hash.split('#').pop()! : build.hash;
				const r = decodeWynnBuilderHash(raw);
				const wid = r?.itemIds[4];
				if (wid !== null && wid !== undefined) {
					const w = dataStore.getItemById(wid);
					if (w) map.set(build.id, w.displayName ?? w.name);
				}
			} catch {
				// Ignore malformed or legacy hashes in local storage.
			}
		}
		return map;
	});

	const buildAutoArchetypes = $derived.by(() => {
		const map = new Map<string, string[]>();
		for (const build of favoritesStore.builds) {
			try {
				let nodeIds: number[] = [];
				let effectiveClass = build.classType;
				if (build.hash.startsWith('WPB1:')) {
					const r = decodeWPBHash(build.hash);
					nodeIds = r?.activeAbilityNodes ?? [];
				} else {
					const raw = build.hash.includes('#') ? build.hash.split('#').pop()! : build.hash;
					const r = decodeWynnBuilderHash(raw);
					if (r?.atreeBits) {
						nodeIds = decodeWBAtreeBits(r.atreeBits, build.classType, dataStore.atreeData);
						if (nodeIds.length === 0) {
							const detected = detectClassFromAtreeBits(r.atreeBits, dataStore.atreeData);
							if (detected) {
								effectiveClass = detected;
								nodeIds = decodeWBAtreeBits(r.atreeBits, detected, dataStore.atreeData);
							}
						}
					}
				}
				if (nodeIds.length > 0) {
					const archs = computeArchetypesFromNodeIds(nodeIds, effectiveClass, dataStore.atreeData);
					if (archs.length > 0) map.set(build.id, archs);
				}
			} catch {
				// Ignore malformed or incompatible build data.
			}
		}
		return map;
	});

	function toggleFilterTag(tag: string) {
		filterTags = toggleInSet(filterTags, tag);
	}

	function toggleFilterArchetype(arch: string) {
		filterArchetypes = toggleInSet(filterArchetypes, arch);
	}

	function resetFilters() {
		filterClass = 'all';
		filterTags = new Set();
		filterArchetypes = new Set();
	}

	function finishImportPopover() {
		importBuildStatus = 'success';
		setTimeout(() => {
			importBuildUrl = '';
			importBuildStatus = 'idle';
			showImportBuild = false;
		}, 1200);
	}

	function handleImportBuild() {
		const input = importBuildUrl.trim();
		if (!input) return;

		if (input.startsWith('{')) {
			try {
				const data = JSON.parse(input);
				if (data.wpf && data.name && Array.isArray(data.builds)) {
					const newFolderId = favoritesStore.createFolder(data.name as string, profileStore.userId);
					for (const b of data.builds as {
						hash: string;
						name: string;
						classType: ClassType;
						level: number;
						tags?: string[];
						archetypes?: string[];
						description?: string;
						weaponName?: string;
					}[]) {
						if (!b.hash || !b.classType) continue;
						const existing = favoritesStore.builds.find((e) => e.hash === b.hash);
						if (existing) {
							const existingIds =
								existing.folderIds ?? (existing.folderId ? [existing.folderId] : []);
							if (!existingIds.includes(newFolderId))
								favoritesStore.updateBuildMeta(
									existing.id,
									{ folderIds: [...existingIds, newFolderId] },
									profileStore.userId
								);
						} else {
							favoritesStore.addBuild(
								{
									hash: b.hash,
									name: b.name,
									classType: b.classType,
									level: b.level,
									tags: b.tags,
									archetypes: b.archetypes,
									description: b.description,
									weaponName: b.weaponName,
									folderIds: [newFolderId],
									dataSource: detectHashDataSource(b.hash)
								},
								profileStore.userId
							);
						}
					}
					finishImportPopover();
					return;
				}
				if (data.wprf && data.name && Array.isArray(data.recipes)) {
					const newFolderId = favoritesStore.createRecipeFolder(
						data.name as string,
						profileStore.userId
					);
					for (const r of data.recipes as {
						crHash: string;
						name: string;
						skill: string;
						type: string;
					}[]) {
						if (!r.crHash) continue;
						const existing = favoritesStore.recipes.find((e) => e.crHash === r.crHash);
						if (!existing) {
							const decoded = decodeCraftedWBHash(r.crHash);
							favoritesStore.toggleRecipe(
								{
									recipeId: decoded?.recipeId ?? 0,
									name: r.name || 'Crafted',
									skill: r.skill || '',
									type: r.type || 'HELMET',
									crHash: r.crHash
								},
								profileStore.userId
							);
						}
						favoritesStore.setRecipeFolder(r.crHash, newFolderId, profileStore.userId);
					}
					finishImportPopover();
					return;
				}
			} catch {
				// Ignore invalid import payloads and continue with other formats.
			}
		}

		const crafterUrlMatch = input.match(/crafter\/#([A-Za-z0-9+-]+)/);
		const crafterHash = crafterUrlMatch?.[1] ?? (input.startsWith('CR-') ? input : null);
		if (crafterHash) {
			try {
				const src = decodeCraftedWBHash(crafterHash);
				if (src) {
					const recipe = dataStore.recipes.find((r) => r.id === src.recipeId);
					const typePart = recipe ? (RECIPE_TYPE_DISPLAY[recipe.type] ?? recipe.type) : 'Crafted';
					let name = typePart;
					if (recipe) {
						try {
							const slots: CraftingSlot[] = src.ingredientIds.map((id) => ({
								ingredient:
									id === 4000 ? null : (dataStore.ingredients.find((i) => i.id === id) ?? null)
							}));
							const craftResult = calculateCraft(recipe, slots, src.materialTiers);
							const top3 = [...craftResult.identifications]
								.filter((id) => Math.abs(id.max) > 0)
								.sort((a, b) => Math.abs(b.max) - Math.abs(a.max))
								.slice(0, 3);
							const idPart = top3.map((id) => ID_SHORT[id.name] ?? id.name).join('/');
							if (idPart) name = `${idPart} ${typePart}`;
						} catch {
							// Ignore naming derivation failures and keep fallback name.
						}
					}
					if (!favoritesStore.hasRecipe(crafterHash)) {
						favoritesStore.toggleRecipe(
							{
								recipeId: src.recipeId,
								name,
								skill: recipe?.skill ?? '',
								type: recipe?.type ?? 'HELMET',
								crHash: crafterHash
							},
							profileStore.userId
						);
					}
					finishImportPopover();
					return;
				}
			} catch {
				// Ignore crafter decode failures for this input.
			}
		}

		const wpbHash = input.includes('#') ? input.split('#').pop()! : input;
		if (wpbHash.startsWith('WPB1:')) {
			const r = decodeWPBHash(wpbHash);
			if (r) {
				favoritesStore.addBuild(
					{
						hash: wpbHash,
						name: r.buildName,
						classType: r.classType,
						level: r.level,
						dataSource: r.dataSource
					},
					profileStore.userId
				);
				finishImportPopover();
				return;
			}
		}

		const extracted = extractWynnBuilderHash(input);
		if (extracted) {
			const r = decodeWynnBuilderHash(extracted.hash, extracted.isBeta);
			if (r) {
				let detectedClass: ClassType = 'warrior';
				let buildName = '';
				let classDetectedFromWeapon = false;
				const weaponId = r.itemIds[4];
				if (weaponId !== null) {
					const weapon = dataStore.getItemById(weaponId);
					if (weapon?.classReq) {
						detectedClass = weapon.classReq;
						classDetectedFromWeapon = true;
					}
					if (weapon) buildName = weapon.displayName ?? weapon.name;
				}
				if (!classDetectedFromWeapon && r.atreeBits && r.atreeBits.length > 0) {
					const detected = detectClassFromAtreeBits(r.atreeBits, dataStore.atreeData);
					if (detected) detectedClass = detected;
				}
				if (!buildName) buildName = detectedClass.charAt(0).toUpperCase() + detectedClass.slice(1);
				favoritesStore.addBuild(
					{
						hash: extracted.hash,
						name: buildName,
						classType: detectedClass,
						level: r.level,
						dataSource: r.dataSource
					},
					profileStore.userId
				);
				finishImportPopover();
				return;
			}
		}

		importBuildStatus = 'error';
	}

	async function shareFolder(folder: { id: string; name: string }, folderBuilds: FavoritedBuild[]) {
		const payload = JSON.stringify({
			wpf: 1,
			name: folder.name,
			builds: folderBuilds.map((b) => ({
				hash: b.hash,
				name: b.name,
				classType: b.classType,
				level: b.level,
				tags: b.tags,
				archetypes: b.archetypes,
				description: b.description,
				weaponName: b.weaponName,
				dataSource: b.dataSource
			}))
		});
		try {
			await navigator.clipboard.writeText(payload);
		} catch {
			const inp = document.createElement('input');
			inp.value = payload;
			document.body.appendChild(inp);
			inp.select();
			document.execCommand('copy');
			document.body.removeChild(inp);
		}
		copiedFolderId = folder.id;
		setTimeout(() => (copiedFolderId = null), 2000);
	}

	async function shareRecipeFolder(
		folder: { id: string; name: string },
		folderRecipes: FavoritedRecipe[]
	) {
		const payload = JSON.stringify({
			wprf: 1,
			name: folder.name,
			recipes: folderRecipes.map((r) => ({
				crHash: r.crHash,
				name: r.name,
				skill: r.skill,
				type: r.type
			}))
		});
		try {
			await navigator.clipboard.writeText(payload);
		} catch {
			const inp = document.createElement('input');
			inp.value = payload;
			document.body.appendChild(inp);
			inp.select();
			document.execCommand('copy');
			document.body.removeChild(inp);
		}
		copiedRecipeFolderId = folder.id;
		setTimeout(() => (copiedRecipeFolderId = null), 2000);
	}

	function processBulkImport() {
		const result = { buildsAdded: 0, recipesAdded: 0, errors: [] as string[] };
		const dbRecipes = dataStore.recipes;
		const ingredients = dataStore.ingredients;
		if (!dataStore.isLoaded || dbRecipes.length === 0) {
			bulkImportResult = {
				buildsAdded: 0,
				recipesAdded: 0,
				errors: ['Game data is still loading. Please wait a moment and try again.']
			};
			return;
		}
		const urlRegex =
			/https?:\/\/wynnbuilder(?:-beta)?\.github\.io\/(?:(builder|crafter)\/)?#([A-Za-z0-9+-]+)/g;
		let match: RegExpExecArray | null;
		while ((match = urlRegex.exec(bulkImportText)) !== null) {
			const mode = match[1];
			const hash = match[2];
			if (mode === 'crafter') {
				try {
					const src = decodeCraftedWBHash(hash);
					if (!src) {
						result.errors.push(`Invalid crafter hash: ${hash.slice(0, 10)}…`);
						continue;
					}
					const recipe = dbRecipes.find((r) => r.id === src.recipeId);
					if (!recipe) {
						result.errors.push(`Recipe ID ${src.recipeId} not found`);
						continue;
					}
					if (favoritesStore.recipes.some((r) => r.crHash === hash)) continue;
					const slots: CraftingSlot[] = src.ingredientIds.map((id) => ({
						ingredient: id === 4000 ? null : (ingredients.find((i) => i.id === id) ?? null)
					}));
					const craftResult = calculateCraft(recipe, slots, src.materialTiers);
					const top3 = [...craftResult.identifications]
						.filter((id) => Math.abs(id.max) > 0)
						.sort((a, b) => Math.abs(b.max) - Math.abs(a.max))
						.slice(0, 3);
					const idPart = top3.map((id) => ID_SHORT[id.name] ?? id.name).join('/');
					const typePart = RECIPE_TYPE_DISPLAY[recipe.type] ?? recipe.type;
					const name = idPart ? `${idPart} ${typePart}` : typePart;
					favoritesStore.toggleRecipe(
						{ recipeId: src.recipeId, name, skill: recipe.skill, type: recipe.type, crHash: hash },
						profileStore.userId
					);
					result.recipesAdded++;
				} catch {
					result.errors.push(`Failed to import crafter URL`);
				}
			} else {
				try {
					const r = decodeWynnBuilderHash(hash);
					if (!r) {
						result.errors.push(`Invalid builder hash: ${hash.slice(0, 10)}…`);
						continue;
					}
					let detectedClass: ClassType = 'warrior';
					let classDetectedFromWeapon = false;
					const weaponId = r.itemIds[4];
					if (weaponId !== null) {
						const weapon = dataStore.getItemById(weaponId);
						if (weapon?.classReq) {
							detectedClass = weapon.classReq;
							classDetectedFromWeapon = true;
						}
					}
					if (!classDetectedFromWeapon && r.atreeBits && r.atreeBits.length > 0) {
						const detected = detectClassFromAtreeBits(r.atreeBits, dataStore.atreeData);
						if (detected) detectedClass = detected;
					}
					let archetypes: string[] = [];
					if (r.atreeBits && r.atreeBits.length > 0) {
						try {
							const nodeIds = decodeWBAtreeBits(r.atreeBits, detectedClass, dataStore.atreeData);
							archetypes = computeArchetypesFromNodeIds(
								nodeIds,
								detectedClass,
								dataStore.atreeData
							);
						} catch {
							// Ignore malformed atree bit payloads and keep empty archetypes.
						}
					}
					const className = detectedClass.charAt(0).toUpperCase() + detectedClass.slice(1);
					const name = archetypes.length > 0 ? `${className} - ${archetypes[0]}` : className;
					favoritesStore.addBuild(
						{
							hash,
							name,
							classType: detectedClass,
							level: r.level,
							archetypes,
							dataSource: r.dataSource
						},
						profileStore.userId
					);
					result.buildsAdded++;
				} catch {
					result.errors.push(`Failed to import builder URL`);
				}
			}
		}
		bulkImportResult = result;
	}

	function openPublish(build: {
		id: string;
		name: string;
		tags?: string[];
		archetypes?: string[];
		description?: string;
	}) {
		const effectiveArchs = build.archetypes ?? buildAutoArchetypes.get(build.id) ?? [];
		publishBuildId = build.id;
		publishName = build.name;
		publishTags = build.tags ?? [];
		publishArchetypes = effectiveArchs;
		publishDesc = build.description ?? '';
		publishDone = false;
		publishError = null;
		publishing = false;
	}

	async function handlePublish() {
		if (!profileStore.userId) {
			publishError = 'Sign in to publish builds.';
			return;
		}
		if (!publishBuildId) return;
		const build = favoritesStore.builds.find((b) => b.id === publishBuildId);
		if (!build) return;
		const dupBuild = favoritesStore.builds.find(
			(b) => b.hash === build.hash && b.publishedId && b.id !== publishBuildId
		);
		if (dupBuild) {
			publishError = `This build is already published as "${dupBuild.name}". Delist it first to re-publish.`;
			return;
		}
		publishing = true;
		publishError = null;
		try {
			const result = await publishBuild(profileStore.userId, profileStore.username ?? 'Anonymous', {
				authorName: profileStore.username ?? 'Anonymous',
				name: publishName || build.name,
				hash: build.hash,
				classType: build.classType,
				level: build.level,
				tags: publishTags,
				description: publishDesc,
				archetypes: publishArchetypes.length ? publishArchetypes : undefined,
				weaponName: buildWeaponNames.get(build.id)
			});
			await incrementBuildSaves(result.id);
			favoritesStore.updateBuildMeta(
				publishBuildId,
				{ publishedId: result.id },
				profileStore.userId
			);
			publishDone = true;
			setTimeout(() => {
				publishBuildId = null;
				publishDone = false;
				publishing = false;
			}, 2000);
		} catch (err) {
			publishError =
				err instanceof Error
					? err.message
					: 'Failed to publish. Check the browser console for details.';
			publishing = false;
		}
	}

	async function handleDelist(build: { id: string; publishedId: string }) {
		if (!profileStore.userId) return;
		await unpublishBuild(profileStore.userId, build.publishedId);
		favoritesStore.updateBuildMeta(build.id, { publishedId: undefined }, profileStore.userId);
	}

	function toggleFolderCollapse(id: string) {
		expandedFolders = toggleInSet(expandedFolders, id);
	}

	function startRenameFolder(id: string, name: string) {
		renameFolderValue = name;
		renamingFolderId = id;
	}

	function commitFolderRename() {
		const trimmed = renameFolderValue.trim();
		if (trimmed && renamingFolderId)
			favoritesStore.renameFolder(renamingFolderId, trimmed, profileStore.userId);
		renamingFolderId = null;
	}

	function handleCreateFolder() {
		const name = newFolderName.trim();
		if (!name) return;
		favoritesStore.createFolder(name, profileStore.userId);
		newFolderName = '';
		showNewFolder = false;
	}

	function getBuildFolderIds(build: { folderIds?: string[]; folderId?: string }): string[] {
		if (build.folderIds !== undefined) return build.folderIds;
		if (build.folderId) return [build.folderId];
		return [];
	}

	function toggleBuildFolder(buildId: string, folderId: string) {
		const build = favoritesStore.builds.find((b) => b.id === buildId);
		if (!build) return;
		const current = getBuildFolderIds(build);
		const next = current.includes(folderId)
			? current.filter((id) => id !== folderId)
			: [...current, folderId];
		favoritesStore.updateBuildMeta(
			buildId,
			{ folderIds: next, folderId: undefined },
			profileStore.userId
		);
	}

	function toggleRecipeFolderCollapse(id: string) {
		recipeExpandedFolders = toggleInSet(recipeExpandedFolders, id);
	}

	function handleCreateRecipeFolder() {
		const name = newRecipeFolderName.trim();
		if (!name) return;
		favoritesStore.createRecipeFolder(name, profileStore.userId);
		newRecipeFolderName = '';
		showNewRecipeFolder = false;
	}

	function commitRecipeFolderRename() {
		const trimmed = renamingRecipeFolderValue.trim();
		if (trimmed && renamingRecipeFolderId)
			favoritesStore.renameRecipeFolder(renamingRecipeFolderId, trimmed, profileStore.userId);
		renamingRecipeFolderId = null;
	}

	async function exportToClipboard(ids?: Set<string>) {
		const toExport = ids
			? favoritesStore.builds.filter((b) => ids.has(b.id))
			: favoritesStore.builds;
		const payload: Record<string, unknown> = { version: 1, builds: toExport };
		if (!ids) payload.folders = favoritesStore.folders;
		const json = JSON.stringify(payload, null, 2);
		try {
			await navigator.clipboard.writeText(json);
		} catch {
			const el = document.createElement('textarea');
			el.value = json;
			document.body.appendChild(el);
			el.select();
			document.execCommand('copy');
			document.body.removeChild(el);
		}
		exportCopied = true;
		showExportMenu = false;
		showSelExportMenu = false;
		setTimeout(() => (exportCopied = false), 2000);
		clearSelection();
	}

	async function handleImportClipboard() {
		showImportDropdown = false;
		importError = null;
		try {
			const text = await navigator.clipboard.readText();
			const data = JSON.parse(text);
			if (!data?.builds || !Array.isArray(data.builds)) {
				importError = 'Clipboard does not contain a valid library export.';
				return;
			}
			if (data.folders && Array.isArray(data.folders))
				favoritesStore.mergeFolders(data.folders, profileStore.userId);
			let imported = 0;
			for (const b of data.builds) {
				if (b.hash && b.name && b.classType) {
					favoritesStore.addBuild(
						{
							hash: b.hash,
							name: b.name,
							classType: b.classType,
							level: b.level ?? 121,
							folderIds: b.folderIds,
							dataSource: b.dataSource ?? detectHashDataSource(b.hash)
						},
						profileStore.userId
					);
					imported++;
				}
			}
			importError = imported > 0 ? null : 'No valid builds found in clipboard.';
		} catch {
			importError = 'Failed to read or parse clipboard.';
		}
	}

	function startRename(id: string, currentName: string) {
		renameValue = currentName;
		renamingId = id;
	}

	function commitRename(action: (name: string) => void) {
		const trimmed = renameValue.trim();
		if (trimmed) action(trimmed);
		renamingId = null;
	}

	function toggleSelect(id: string) {
		selectedIds = toggleInSet(selectedIds, id);
	}

	function clearSelection() {
		selectedIds = new Set();
	}

	function deselect(id: string) {
		const next = new Set(selectedIds);
		next.delete(id);
		selectedIds = next;
	}

	$effect(() => {
		function stop() {
			isDragSelecting = false;
		}
		window.addEventListener('mouseup', stop);
		return () => window.removeEventListener('mouseup', stop);
	});

	function startDragSelect(id: string) {
		if (!selectMode) return;
		const willSelect = !selectedIds.has(id);
		dragSelectValue = willSelect;
		isDragSelecting = true;
		const next = new Set(selectedIds);
		if (willSelect) next.add(id);
		else next.delete(id);
		selectedIds = next;
	}

	function continueDragSelect(id: string) {
		if (!isDragSelecting || !selectMode) return;
		const next = new Set(selectedIds);
		if (dragSelectValue) next.add(id);
		else next.delete(id);
		selectedIds = next;
	}

	function switchTab(t: Tab) {
		tab = t;
		query = '';
		selectedIds = new Set();
		selectMode = false;
	}

	function exportBuilds(ids?: Set<string>) {
		const toExport = ids
			? favoritesStore.builds.filter((b) => ids.has(b.id))
			: favoritesStore.builds;
		const payload: Record<string, unknown> = { version: 1, builds: toExport };
		if (!ids) payload.folders = favoritesStore.folders;
		const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `wynnextras-builds-${Date.now()}.json`;
		a.click();
		URL.revokeObjectURL(url);
		clearSelection();
	}

	function handleImportFile(e: Event) {
		const file = (e.target as HTMLInputElement).files?.[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onerror = () => (importError = 'Failed to read file.');
		reader.onload = (ev) => {
			try {
				const raw = ev.target?.result;
				if (typeof raw !== 'string') {
					importError = 'Failed to read file.';
					return;
				}
				const data = JSON.parse(raw);
				if (!data?.builds || !Array.isArray(data.builds)) {
					importError = 'Invalid file format.';
					return;
				}
				if (data.folders && Array.isArray(data.folders))
					favoritesStore.mergeFolders(data.folders, profileStore.userId);
				let imported = 0;
				for (const b of data.builds) {
					if (b.hash && b.name && b.classType) {
						favoritesStore.addBuild(
							{
								hash: b.hash,
								name: b.name,
								classType: b.classType,
								level: b.level ?? 121,
								folderIds: b.folderIds,
								dataSource: b.dataSource ?? detectHashDataSource(b.hash)
							},
							profileStore.userId
						);
						imported++;
					}
				}
				importError = imported > 0 ? null : 'No valid builds found in file.';
			} catch {
				importError = 'Failed to parse file.';
			}
		};
		reader.readAsText(file);
		(e.target as HTMLInputElement).value = '';
	}

	function deleteSelected() {
		if (tab === 'builds') {
			selectedIds.forEach((id) => favoritesStore.removeBuild(id, profileStore.userId));
		} else if (tab === 'items') {
			selectedIds.forEach((name) => favoritesStore.removeItem(name, profileStore.userId));
		} else if (tab === 'recipes') {
			const toDelete = favoritesStore.recipes.filter((r) =>
				selectedIds.has(r.crHash ?? String(r.recipeId))
			);
			toDelete.forEach((r) => favoritesStore.toggleRecipe(r, profileStore.userId));
		}
		clearSelection();
	}

	async function handleShare(hash: string, id: string) {
		const build = favoritesStore.builds.find((b) => b.id === id);
		const route = build?.dataSource === 'legacy' ? 'legacy' : 'builder';
		const url = `${window.location.origin}/${route}/#${hash}`;
		try {
			await navigator.clipboard.writeText(url);
		} catch {
			const inp = document.createElement('input');
			inp.value = url;
			document.body.appendChild(inp);
			inp.select();
			document.execCommand('copy');
			document.body.removeChild(inp);
		}
		copiedId = id;
		setTimeout(() => (copiedId = null), 2000);
	}

	const q = $derived(query.toLowerCase());

	const filteredBuilds = $derived.by(() => {
		let result = favoritesStore.builds;
		if (filterClass !== 'all') result = result.filter((b) => b.classType === filterClass);
		if (filterTags.size > 0)
			result = result.filter((b) => (b.tags ?? []).some((t) => filterTags.has(t)));
		if (filterArchetypes.size > 0)
			result = result.filter((b) => {
				const effectiveArchs = b.archetypes ?? buildAutoArchetypes.get(b.id) ?? [];
				return effectiveArchs.some((a) => filterArchetypes.has(a));
			});
		if (q)
			result = result.filter((b) => {
				const wName = buildWeaponNames.get(b.id) ?? '';
				return b.name.toLowerCase().includes(q) || wName.toLowerCase().includes(q);
			});
		return result.slice().sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
	});

	const filteredItems = $derived(
		favoritesStore.items.filter((i) => (i.displayName ?? i.name).toLowerCase().includes(q))
	);
	const filteredRecipes = $derived(
		favoritesStore.recipes.filter(
			(r) =>
				r.name.toLowerCase().includes(q) ||
				(SKILL_LABELS[r.skill] ?? r.skill).toLowerCase().includes(q)
		)
	);

	const tabs = $derived<{ key: Tab; label: string; count: number }[]>([
		{ key: 'builds', label: 'Builds', count: favoritesStore.builds.length },
		{ key: 'items', label: 'Items', count: favoritesStore.items.length },
		{ key: 'recipes', label: 'Recipes', count: favoritesStore.recipes.length }
	]);

	const unfiledBuilds = $derived(
		filteredBuilds.filter((b) => {
			const ids = getBuildFolderIds(b);
			return ids.length === 0 || !ids.some((id) => favoritesStore.folders.find((f) => f.id === id));
		})
	);
	const unfiledRecipes = $derived(
		filteredRecipes.filter(
			(r) => !r.folderId || !favoritesStore.recipeFolders.find((f) => f.id === r.folderId)
		)
	);

	const selCount = $derived(selectedIds.size);
	const hasActiveFilters = $derived(
		filterClass !== 'all' || filterTags.size > 0 || filterArchetypes.size > 0
	);
	const isLibraryEmpty = $derived(
		favoritesStore.builds.length === 0 &&
			favoritesStore.items.length === 0 &&
			favoritesStore.recipes.length === 0
	);
</script>

{#snippet buildCard(build: FavoritedBuild, i: number)}
	{@const cc = CLASS_COLORS[build.classType]}
	{@const copied = copiedId === build.id}
	{@const isRenaming = renamingId === build.id}
	{@const isSelected = selectedIds.has(build.id)}
	{@const weaponName = buildWeaponNames.get(build.id)}
	{@const isEditingTags = editingTagsBuildId === build.id}
	<div
		in:fly={{ y: 10, duration: 350, delay: Math.min(i, 8) * 30 }}
		style={dragBuildId === build.id ? 'opacity: 0.45;' : undefined}
	>
		<div
			draggable="true"
			ondragstart={() => (dragBuildId = build.id)}
			ondragend={() => {
				dragBuildId = null;
				dragOverFolderId = null;
			}}
		>
			<Panel
				padding="sm"
				hoverable
				style={isSelected
					? 'border-color: color-mix(in srgb, var(--color-accent-deep) 70%, transparent);'
					: undefined}
			>
				<div
					class="flex cursor-pointer items-center gap-3 rounded-lg transition-colors select-none"
					onmousedown={(e) => {
						if (selectMode && e.button === 0) {
							e.preventDefault();
							startDragSelect(build.id);
						}
					}}
					onmouseenter={() => continueDragSelect(build.id)}
					onclick={() => {
						if (!selectMode && !isRenaming)
							goto(`/${build.dataSource === 'legacy' ? 'legacy' : 'builder'}#${build.hash}`);
					}}
					role="button"
					tabindex="0"
					onkeydown={() => {}}
				>
					{#if selectMode}
						<button
							onclick={(e) => {
								e.stopPropagation();
								toggleSelect(build.id);
							}}
							class="shrink-0 cursor-pointer"
							title="Select"
						>
							<CheckCircle checked={isSelected} />
						</button>
					{/if}
					<div
						class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
						style="background: {cc}18; color: {cc}; border: 1px solid {cc}33;"
					>
						<ClassIcon classType={build.classType} size={38} />
					</div>
					<div class="min-w-0 flex-1">
						{#if isRenaming}
							<RenameInput
								bind:value={renameValue}
								onCommit={() =>
									commitRename((name) =>
										favoritesStore.renameBuild(build.id, name, profileStore.userId)
									)}
								onCancel={() => (renamingId = null)}
							/>
						{:else}
							<div
								class="flex items-center gap-1.5 truncate text-sm font-semibold text-text-primary"
							>
								{build.name}
								{#if build.dataSource === 'legacy'}
									<span
										class="shrink-0 rounded border border-warning/20 bg-warning/15 px-1.5 py-0.5 text-[10px] text-warning"
										>Legacy</span
									>
								{/if}
							</div>
						{/if}
						<div class="mt-0.5 truncate text-xs text-text-muted">
							Lv.&nbsp;{build.level} &middot; {build.classType[0].toUpperCase() +
								build.classType.slice(1)}
							{#if weaponName}
								&middot; <span class="text-text-secondary">{weaponName}</span>
							{/if}
							&middot; {timeAgo(build.savedAt)}
						</div>
						<TagChips
							tags={build.tags}
							archetypes={build.archetypes ?? buildAutoArchetypes.get(build.id) ?? []}
							classType={build.classType}
						/>
					</div>
					<div
						class="flex shrink-0 items-center gap-1"
						onclick={(e) => e.stopPropagation()}
						role="presentation"
					>
						<button
							onclick={() => handleShare(build.hash, build.id)}
							class="flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60 {copied
								? 'border-success/25 bg-success/15 text-success'
								: 'border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
							title="Copy share link"
							aria-label="Copy share link"
						>
							{#if copied}
								<svg
									width="13"
									height="13"
									fill="none"
									stroke="currentColor"
									stroke-width="2.5"
									viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12" /></svg
								>
								<span class="hidden sm:inline">Copied</span>
							{:else}
								<LibIcon name="share" />
								<span class="hidden sm:inline">Share</span>
							{/if}
						</button>
						<button
							onclick={() => (editingTagsBuildId = isEditingTags ? null : build.id)}
							class="cursor-pointer rounded-lg p-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60 {isEditingTags
								? 'bg-accent/10 text-accent'
								: 'text-text-muted hover:bg-accent/10 hover:text-accent'}"
							title="Edit tags, archetype & folder"
							aria-label="Edit tags, archetype and folder"
						>
							<LibIcon name="tag" size={12} />
						</button>
						<button
							onclick={() => startRename(build.id, build.name)}
							class="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors outline-none hover:bg-accent/10 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/60"
							title="Rename"
							aria-label="Rename build"
						>
							<LibIcon name="pencil" />
						</button>
						{#if build.publishedId}
							{#if confirmDelistId === build.id}
								<span class="flex items-center gap-1">
									<button
										onclick={() => {
											handleDelist({ id: build.id, publishedId: build.publishedId! });
											confirmDelistId = null;
										}}
										class="cursor-pointer rounded-lg border border-error/40 bg-error/20 px-2 py-1 text-xs font-medium text-error transition-colors hover:bg-error/30"
									>
										Confirm
									</button>
									<button
										onclick={() => (confirmDelistId = null)}
										class="cursor-pointer rounded-lg px-2 py-1 text-xs text-text-muted transition-colors hover:text-text-primary"
										>Cancel</button
									>
								</span>
							{:else}
								<button
									onclick={() => (confirmDelistId = build.id)}
									class="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-error transition-colors hover:bg-error/10 hover:text-error/80"
									title="Delist from community"
								>
									Delist
								</button>
							{/if}
						{:else}
							<button
								onclick={() => openPublish(build)}
								class="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors outline-none hover:bg-accent/10 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/60"
								title="Publish build"
								aria-label="Publish build"
							>
								<LibIcon name="globe" />
							</button>
						{/if}
						{#if confirmDeleteKey === `build:${build.id}`}
							<span class="flex items-center gap-1">
								<button
									onclick={() => {
										favoritesStore.removeBuild(build.id, profileStore.userId);
										deselect(build.id);
										confirmDeleteKey = null;
									}}
									class="cursor-pointer rounded-lg border border-error/40 bg-error/20 px-2 py-1 text-xs font-medium text-error transition-colors hover:bg-error/30"
								>
									Confirm
								</button>
								<button
									onclick={() => (confirmDeleteKey = null)}
									class="cursor-pointer rounded-lg px-2 py-1 text-xs text-text-muted transition-colors hover:text-text-primary"
									>Cancel</button
								>
							</span>
						{:else}
							<button
								onclick={() => (confirmDeleteKey = `build:${build.id}`)}
								class="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors outline-none hover:bg-error/10 hover:text-error focus-visible:ring-2 focus-visible:ring-accent/60"
								title="Delete build"
								aria-label="Delete build"
							>
								<LibIcon name="trash" />
							</button>
						{/if}
					</div>
				</div>

				{#if isEditingTags}
					<div
						class="mt-2 space-y-2.5 border-t border-border/50 pt-2"
						onclick={(e) => e.stopPropagation()}
						role="presentation"
					>
						<div class="space-y-2.5">
							<div>
								<span class="mb-1.5 block text-[10px] tracking-wider text-text-muted uppercase"
									>Tags</span
								>
								<div class="flex flex-wrap gap-1.5">
									{#each PREDEFINED_TAGS as tag (tag)}
										{@const active = build.tags?.includes(tag)}
										<button
											onclick={() => {
												const curr = build.tags ?? [];
												favoritesStore.updateBuildMeta(
													build.id,
													{ tags: active ? curr.filter((t) => t !== tag) : [...curr, tag] },
													profileStore.userId
												);
											}}
											class="cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors"
											style={active
												? `background-color: ${TAG_COLORS[tag]}; border-color: ${TAG_COLORS[tag]}; color: white;`
												: `border-color: ${TAG_COLORS[tag]}55; color: ${TAG_COLORS[tag]}; background: ${TAG_COLORS[tag]}12;`}
										>
											{tag}
										</button>
									{/each}
								</div>
							</div>
							{#if (CLASS_ARCHETYPES[build.classType]?.length ?? 0) > 0}
								{@const autoArchs = buildAutoArchetypes.get(build.id) ?? []}
								{@const hasExplicit = (build.archetypes?.length ?? 0) > 0}
								{@const effectiveArchs = hasExplicit ? (build.archetypes ?? []) : autoArchs}
								<div>
									<span class="mb-1.5 block text-[10px] tracking-wider text-text-muted uppercase">
										Archetypes
										{#if autoArchs.length > 0 && !hasExplicit}<span
												class="ml-1 font-normal text-accent/50 normal-case">(auto-detected)</span
											>{/if}
									</span>
									<div class="flex flex-wrap gap-1.5">
										{#each CLASS_ARCHETYPES[build.classType] as arch (arch)}
											{@const isActive = effectiveArchs.includes(arch)}
											{@const isAutoOnly = !hasExplicit && autoArchs.includes(arch)}
											{@const color = ARCHETYPE_COLORS[arch] ?? '#34D399'}
											<button
												onclick={() => {
													const base = hasExplicit ? (build.archetypes ?? []) : [...autoArchs];
													favoritesStore.updateBuildMeta(
														build.id,
														{
															archetypes: isActive
																? base.filter((a) => a !== arch)
																: [...base, arch]
														},
														profileStore.userId
													);
												}}
												class="cursor-pointer rounded-md border px-2.5 py-0.5 text-xs transition-colors"
												style={isActive
													? `background-color: ${color}22; border-color: ${color}55; color: ${color}; border-style: ${isAutoOnly ? 'dashed' : 'solid'};`
													: `border-color: color-mix(in srgb, var(--color-text-muted) 40%, transparent); color: var(--color-text-muted); background: transparent; border-style: solid;`}
											>
												{arch}
											</button>
										{/each}
									</div>
								</div>
							{/if}
							{#if favoritesStore.folders.length > 0}
								<div>
									<span class="mb-1.5 block text-[10px] tracking-wider text-text-muted uppercase">
										Folders <span class="font-normal text-text-muted/70 normal-case"
											>(click to toggle)</span
										>
									</span>
									<div class="flex flex-wrap gap-1.5">
										{#each favoritesStore.folders as f (f.id)}
											{@const inFolder = getBuildFolderIds(build).includes(f.id)}
											<button
												onclick={() => toggleBuildFolder(build.id, f.id)}
												class="flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-0.5 text-xs transition-colors"
												style={inFolder
													? `background-color: color-mix(in srgb, var(--color-accent) 15%, transparent); border-color: color-mix(in srgb, var(--color-accent) 40%, transparent); color: var(--color-accent);`
													: `border-color: color-mix(in srgb, var(--color-text-muted) 40%, transparent); color: var(--color-text-muted); background: transparent;`}
											>
												<LibIcon name={inFolder ? 'folderOpen' : 'folderClosed'} size={11} />
												{f.name}
											</button>
										{/each}
									</div>
								</div>
							{/if}
						</div>
					</div>
				{/if}
			</Panel>
		</div>
	</div>
{/snippet}

{#snippet newFolderRow()}
	<div class="mb-3 flex items-center gap-2">
		{#if showNewFolder}
			<div class="flex items-center gap-1.5">
				<input
					value={newFolderName}
					oninput={(e) => (newFolderName = (e.target as HTMLInputElement).value)}
					onkeydown={(e) => {
						if (e.key === 'Enter') handleCreateFolder();
						if (e.key === 'Escape') {
							showNewFolder = false;
							newFolderName = '';
						}
					}}
					placeholder="Folder name…"
					class="w-36 rounded-md border border-accent/40 bg-surface px-2.5 py-1.5 text-xs text-text-primary outline-none focus:border-accent/70 focus:shadow-[var(--shadow-focus)] focus:ring-2 focus:ring-accent/50"
				/>
				<button
					onclick={handleCreateFolder}
					class="cursor-pointer rounded-lg border border-accent/30 bg-accent/20 px-2.5 py-1.5 text-xs text-accent transition-colors hover:bg-accent/30"
					>Create</button
				>
				<button
					onclick={() => {
						showNewFolder = false;
						newFolderName = '';
					}}
					class="cursor-pointer text-xs text-text-muted transition-colors hover:text-text-primary"
				>
					Cancel
				</button>
			</div>
		{:else}
			<button
				onclick={() => (showNewFolder = true)}
				class="flex cursor-pointer items-center gap-1.5 text-xs text-text-muted transition-colors hover:text-text-primary"
			>
				<LibIcon name="folderPlus" /> New Folder
			</button>
		{/if}
	</div>
{/snippet}

{#snippet newRecipeFolderRow()}
	<div class="mb-3 flex items-center gap-2">
		{#if showNewRecipeFolder}
			<div class="flex items-center gap-1.5">
				<input
					value={newRecipeFolderName}
					oninput={(e) => (newRecipeFolderName = (e.target as HTMLInputElement).value)}
					onkeydown={(e) => {
						if (e.key === 'Enter') handleCreateRecipeFolder();
						if (e.key === 'Escape') {
							showNewRecipeFolder = false;
							newRecipeFolderName = '';
						}
					}}
					placeholder="Folder name…"
					class="w-36 rounded-md border border-accent/40 bg-surface px-2.5 py-1.5 text-xs text-text-primary outline-none focus:border-accent/70 focus:shadow-[var(--shadow-focus)] focus:ring-2 focus:ring-accent/50"
				/>
				<button
					onclick={handleCreateRecipeFolder}
					class="cursor-pointer rounded-lg border border-accent/30 bg-accent/20 px-2.5 py-1.5 text-xs text-accent transition-colors hover:bg-accent/30"
					>Create</button
				>
				<button
					onclick={() => {
						showNewRecipeFolder = false;
						newRecipeFolderName = '';
					}}
					class="cursor-pointer text-xs text-text-muted transition-colors hover:text-text-primary"
				>
					Cancel
				</button>
			</div>
		{:else}
			<button
				onclick={() => (showNewRecipeFolder = true)}
				class="flex cursor-pointer items-center gap-1.5 text-xs text-text-muted transition-colors hover:text-text-primary"
			>
				<LibIcon name="folderPlus" /> New Folder
			</button>
		{/if}
	</div>
{/snippet}

{#snippet recipeCard(recipe: FavoritedRecipe, i: number)}
	{@const key = recipe.crHash ?? String(recipe.recipeId)}
	{@const isRenaming = renamingId === key}
	{@const isSelected = selectedIds.has(key)}
	{@const isMenuOpen = recipeFolderMenuCrHash === key}
	<div
		in:fly={{ y: 10, duration: 350, delay: Math.min(i, 8) * 30 }}
		style={dragRecipeCrHash === key ? 'opacity: 0.45;' : undefined}
	>
		<div
			draggable="true"
			ondragstart={() => (dragRecipeCrHash = key)}
			ondragend={() => {
				dragRecipeCrHash = null;
				dragOverRecipeFolderId = null;
			}}
		>
			<Panel
				padding="sm"
				hoverable
				style={isSelected
					? 'border-color: color-mix(in srgb, var(--color-accent-deep) 70%, transparent);'
					: undefined}
			>
				<div
					class="flex cursor-pointer items-center gap-4 rounded-lg transition-colors select-none"
					onmousedown={(e) => {
						if (selectMode && e.button === 0) {
							e.preventDefault();
							startDragSelect(key);
						}
					}}
					onmouseenter={() => continueDragSelect(key)}
					onclick={() => {
						if (!selectMode && !isRenaming && recipe.crHash)
							goto(`/crafter?import=${encodeURIComponent(recipe.crHash)}`);
					}}
					role="button"
					tabindex="0"
					onkeydown={() => {}}
				>
					{#if selectMode}
						<button
							onclick={(e) => {
								e.stopPropagation();
								toggleSelect(key);
							}}
							class="shrink-0 cursor-pointer"
							title="Select"
						>
							<CheckCircle checked={isSelected} />
						</button>
					{/if}
					<div
						class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-hover text-text-secondary"
					>
						<LibIcon name="crafting" size={16} />
					</div>
					<div class="min-w-0 flex-1">
						{#if isRenaming}
							<RenameInput
								bind:value={renameValue}
								onCommit={() =>
									commitRename((name) =>
										favoritesStore.renameRecipe(recipe.crHash, name, profileStore.userId)
									)}
								onCancel={() => (renamingId = null)}
							/>
						{:else}
							<div class="truncate text-sm font-semibold text-text-primary">
								{recipe.name}
								{#if recipe.skill}
									<span
										class="ml-2 rounded-md bg-surface-hover px-1.5 py-0.5 text-xs font-normal text-text-muted"
										>{SKILL_LABELS[recipe.skill] ?? recipe.skill}</span
									>
								{/if}
							</div>
						{/if}
						<div class="mt-0.5 text-xs text-text-muted">{timeAgo(recipe.savedAt)}</div>
					</div>
					<div
						class="flex shrink-0 items-center gap-1.5"
						onclick={(e) => e.stopPropagation()}
						role="presentation"
					>
						{#if favoritesStore.recipeFolders.length > 0}
							<div class="relative" style="z-index: var(--z-dropdown);">
								<button
									onclick={() => (recipeFolderMenuCrHash = isMenuOpen ? null : key)}
									class="cursor-pointer rounded-lg p-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60 {recipe.folderId
										? 'bg-accent/10 text-accent'
										: 'text-text-muted hover:bg-accent/10 hover:text-accent'}"
									title="Move to folder"
									aria-label="Move recipe to folder"
								>
									<LibIcon name="folderClosed" />
								</button>
								{#if isMenuOpen}
									<div
										class="absolute top-full right-0 mt-1 min-w-[140px] overflow-hidden rounded-lg border border-border bg-bg-deep shadow-lg"
										style="z-index: var(--z-dropdown);"
									>
										{#each favoritesStore.recipeFolders as f (f.id)}
											<button
												onclick={() => {
													favoritesStore.setRecipeFolder(
														recipe.crHash,
														recipe.folderId === f.id ? undefined : f.id,
														profileStore.userId
													);
													recipeFolderMenuCrHash = null;
												}}
												class="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-xs transition-colors {recipe.folderId ===
												f.id
													? 'bg-accent/10 text-accent'
													: 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
											>
												<LibIcon
													name={recipe.folderId === f.id ? 'folderOpen' : 'folderClosed'}
													size={11}
												/>
												{f.name}
											</button>
										{/each}
										{#if recipe.folderId}
											<button
												onclick={() => {
													favoritesStore.setRecipeFolder(
														recipe.crHash,
														undefined,
														profileStore.userId
													);
													recipeFolderMenuCrHash = null;
												}}
												class="flex w-full cursor-pointer items-center gap-2 border-t border-border px-3 py-2 text-xs text-text-muted transition-colors hover:bg-error/10 hover:text-error"
											>
												Remove from folder
											</button>
										{/if}
									</div>
								{/if}
							</div>
						{/if}
						<button
							onclick={() => startRename(key, recipe.name)}
							class="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors outline-none hover:bg-accent/10 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/60"
							title="Rename"
							aria-label="Rename recipe"
						>
							<LibIcon name="pencil" />
						</button>
						{#if confirmDeleteKey === `recipe:${key}`}
							<span class="flex items-center gap-1">
								<button
									onclick={() => {
										favoritesStore.toggleRecipe(recipe, profileStore.userId);
										deselect(key);
										confirmDeleteKey = null;
									}}
									class="cursor-pointer rounded-lg border border-error/40 bg-error/20 px-2 py-1 text-xs font-medium text-error transition-colors hover:bg-error/30"
								>
									Confirm
								</button>
								<button
									onclick={() => (confirmDeleteKey = null)}
									class="cursor-pointer rounded-lg px-2 py-1 text-xs text-text-muted transition-colors hover:text-text-primary"
									>Cancel</button
								>
							</span>
						{:else}
							<button
								onclick={() => (confirmDeleteKey = `recipe:${key}`)}
								class="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors outline-none hover:bg-error/10 hover:text-error focus-visible:ring-2 focus-visible:ring-accent/60"
								title="Delete recipe"
								aria-label="Delete recipe"
							>
								<LibIcon name="trash" />
							</button>
						{/if}
					</div>
				</div>
			</Panel>
		</div>
	</div>
{/snippet}

<div class="mx-auto max-w-5xl px-4 py-8">
	<div
		in:fly={{ y: 20, duration: 450 }}
		class="mb-6 flex flex-wrap items-start justify-between gap-4"
	>
		<div>
			<h1 class="mb-1 text-2xl font-bold text-text-primary">Library</h1>
			<p class="text-sm text-text-muted">
				Your saved builds, items, and crafting recipes
				<span
					class="ml-2 {favoritesStore.builds.length >= 200 ? 'text-error' : 'text-text-muted/60'}"
				>
					({favoritesStore.builds.length}/200 builds)
				</span>
			</p>
		</div>
		<div class="flex shrink-0 flex-wrap items-center gap-2">
			<input
				bind:this={fileInputEl}
				type="file"
				accept=".json"
				class="hidden"
				onchange={handleImportFile}
			/>

			<button
				onclick={() => goto('/browse')}
				class="flex cursor-pointer items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent transition-colors outline-none hover:bg-accent/25 focus-visible:ring-2 focus-visible:ring-accent/60"
			>
				<LibIcon name="globe" size={12} /> Browse Builds
			</button>

			<div class="relative" use:clickOutside={() => (showImportDropdown = false)}>
				<button
					onclick={() => {
						importError = null;
						showImportDropdown = !showImportDropdown;
						showExportMenu = false;
						showImportBuild = false;
					}}
					aria-haspopup="menu"
					aria-expanded={showImportDropdown}
					class="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors outline-none hover:bg-surface-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent/60"
				>
					<LibIcon name="download" /> Import
					<svg
						width="10"
						height="10"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.5"
						stroke-linecap="round"
						stroke-linejoin="round"
						class="transition-transform {showImportDropdown ? 'rotate-180' : ''}"
					>
						<polyline points="6 9 12 15 18 9" />
					</svg>
				</button>
				{#if showImportDropdown}
					<div
						role="menu"
						class="absolute top-full right-0 mt-1 w-[min(300px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-border bg-bg-deep shadow-lg"
						style="z-index: var(--z-dropdown);"
					>
						<button
							role="menuitem"
							onclick={() => {
								showImportDropdown = false;
								showBulkImport = true;
								bulkImportText = '';
								bulkImportResult = null;
							}}
							class="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
						>
							<span class="mt-0.5 shrink-0"><LibIcon name="download" /></span>
							<span class="min-w-0">
								<span class="block text-xs font-medium">Import build(s) from links…</span>
								<span class="block text-[11px] text-text-muted"
									>Paste one or many WynnBuilder / crafter URLs</span
								>
							</span>
						</button>
						<button
							role="menuitem"
							onclick={() => {
								showImportDropdown = false;
								showImportBuild = true;
								importBuildStatus = 'idle';
							}}
							class="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
						>
							<span class="mt-0.5 shrink-0"><LibIcon name="wrench" /></span>
							<span class="min-w-0">
								<span class="block text-xs font-medium">Import single build…</span>
								<span class="block text-[11px] text-text-muted"
									>Add one build, crafter link, or shared folder</span
								>
							</span>
						</button>
						<div class="h-px bg-border"></div>
						<button
							role="menuitem"
							onclick={() => {
								importError = null;
								showImportDropdown = false;
								fileInputEl?.click();
							}}
							class="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
						>
							<span class="mt-0.5 shrink-0"><LibIcon name="upload" /></span>
							<span class="min-w-0">
								<span class="block text-xs font-medium">Import library file…</span>
								<span class="block text-[11px] text-text-muted"
									>Restore an exported .json library</span
								>
							</span>
						</button>
						<button
							role="menuitem"
							onclick={handleImportClipboard}
							class="flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
						>
							<span class="mt-0.5 shrink-0"><LibIcon name="clipboard" /></span>
							<span class="min-w-0">
								<span class="block text-xs font-medium">Paste library from clipboard…</span>
								<span class="block text-[11px] text-text-muted"
									>Restore a library copied to your clipboard</span
								>
							</span>
						</button>
					</div>
				{/if}

				{#if showImportBuild}
					<div
						use:clickOutside={() => (showImportBuild = false)}
						class="absolute top-full right-0 mt-1 w-[min(272px,calc(100vw-2rem))] rounded-lg border border-border bg-bg-deep p-2.5 shadow-lg"
						style="z-index: var(--z-dropdown);"
					>
						<p class="mb-1.5 px-0.5 text-xs text-text-muted">
							Paste a WynnBuilder URL, crafter URL, or shared folder
						</p>
						<div class="flex gap-1.5">
							<input
								value={importBuildUrl}
								oninput={(e) => {
									importBuildUrl = (e.target as HTMLInputElement).value;
									importBuildStatus = 'idle';
								}}
								onkeydown={(e) => {
									if (e.key === 'Enter') handleImportBuild();
									if (e.key === 'Escape') showImportBuild = false;
								}}
								placeholder="https://wynnbuilder.github.io/..."
								class="flex-1 rounded-lg border border-border bg-bg-base px-2 py-1.5 text-xs text-text-primary placeholder-text-muted outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] focus:ring-2 focus:ring-accent/50"
							/>
							<button
								onclick={handleImportBuild}
								class="cursor-pointer rounded-lg border border-accent/30 bg-accent/20 px-2.5 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/30"
								>Save</button
							>
						</div>
						{#if importBuildStatus === 'success'}
							<p class="mt-1.5 px-0.5 text-xs text-success">Saved</p>
						{/if}
						{#if importBuildStatus === 'error'}
							<p class="mt-1.5 px-0.5 text-xs text-error">
								Invalid URL. Try a WynnBuilder or crafter link.
							</p>
						{/if}
					</div>
				{/if}
			</div>

			<div class="relative" use:clickOutside={() => (showExportMenu = false)}>
				<button
					onclick={() => {
						if (isLibraryEmpty) return;
						showExportMenu = !showExportMenu;
						showImportDropdown = false;
					}}
					disabled={isLibraryEmpty}
					title={isLibraryEmpty ? 'Your library is empty. Nothing to export yet.' : undefined}
					aria-haspopup="menu"
					aria-expanded={showExportMenu}
					class="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors outline-none hover:bg-surface-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface disabled:hover:text-text-secondary"
				>
					<LibIcon name="upload" /> Export Library
				</button>
				{#if showExportMenu && !isLibraryEmpty}
					<div
						role="menu"
						class="absolute top-full right-0 mt-1 min-w-[170px] overflow-hidden rounded-lg border border-border bg-bg-deep shadow-lg"
						style="z-index: var(--z-dropdown);"
					>
						<button
							role="menuitem"
							onclick={() => {
								exportBuilds();
								showExportMenu = false;
							}}
							class="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-xs text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
						>
							<LibIcon name="upload" /> Export JSON File
						</button>
						<button
							role="menuitem"
							onclick={() => exportToClipboard()}
							class="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-xs transition-colors {exportCopied
								? 'text-success'
								: 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
						>
							<LibIcon name="clipboard" />
							{exportCopied ? 'Copied!' : 'Copy to Clipboard'}
						</button>
					</div>
				{/if}
			</div>
		</div>
	</div>

	{#if importError}
		<div class="mb-4 rounded-lg border border-error/20 bg-error/10 px-3 py-2 text-xs text-error">
			{importError}
		</div>
	{/if}

	<div
		in:fly={{ y: 16, duration: 400, delay: 100 }}
		class="mb-4 flex w-fit flex-wrap gap-1 rounded-lg border border-border bg-surface p-1"
	>
		{#each tabs as { key, label, count } (key)}
			<button
				onclick={() => switchTab(key)}
				class="flex cursor-pointer items-center gap-1.5 rounded-md px-4 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60 {tab ===
				key
					? 'bg-accent/20 text-accent'
					: 'text-text-muted hover:text-text-primary'}"
			>
				{label}
				<span
					class="rounded px-1.5 py-0.5 text-xs {tab === key
						? 'bg-accent/25 text-accent'
						: 'bg-surface-hover text-text-muted'}">{count}</span
				>
			</button>
		{/each}
	</div>

	{#if tab === 'builds'}
		<div transition:slide={{ duration: 200 }} class="mb-3 overflow-hidden">
			<div class="flex flex-wrap items-center gap-1.5 pb-1">
				{#each ['all', 'warrior', 'archer', 'mage', 'assassin', 'shaman'] as const as c (c)}
					<button
						onclick={() => {
							filterClass = c;
							filterArchetypes = new Set();
						}}
						class="flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors {filterClass ===
						c
							? 'border-accent/40 bg-accent/20 text-accent'
							: 'border-border bg-surface text-text-muted hover:border-border/80 hover:text-text-secondary'}"
					>
						{#if c !== 'all'}<ClassIcon classType={c} size={13} />{/if}
						{c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)}
					</button>
				{/each}

				<div class="mx-0.5 h-4 w-px bg-border/60"></div>

				{#each PREDEFINED_TAGS as tag (tag)}
					<button
						onclick={() => toggleFilterTag(tag)}
						class="cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors"
						style={filterTags.has(tag)
							? `background-color: ${TAG_COLORS[tag]}; border-color: ${TAG_COLORS[tag]}; color: white; box-shadow: 0 0 8px ${TAG_COLORS[tag]}55;`
							: `border-color: ${TAG_COLORS[tag]}55; color: ${TAG_COLORS[tag]}; background: ${TAG_COLORS[tag]}12;`}
					>
						{tag}
					</button>
				{/each}

				{#if filterClass !== 'all' && CLASS_ARCHETYPES[filterClass]}
					<div class="mx-0.5 h-4 w-px bg-border/60"></div>
					{#each CLASS_ARCHETYPES[filterClass] as arch (arch)}
						{@const color = ARCHETYPE_COLORS[arch]}
						{@const active = filterArchetypes.has(arch)}
						<button
							onclick={() => toggleFilterArchetype(arch)}
							class="cursor-pointer rounded-md border px-2.5 py-0.5 text-xs transition-colors"
							style={active
								? `background-color: ${color}33; border-color: ${color}77; color: ${color};`
								: `border-color: ${color}33; color: ${color}99; background: transparent;`}
						>
							{arch}
						</button>
					{/each}
				{/if}

				{#if hasActiveFilters}
					<button
						onclick={resetFilters}
						class="cursor-pointer rounded-md border border-border/50 px-2 py-0.5 text-[11px] text-text-muted transition-colors hover:border-border hover:text-text-primary"
					>
						&times; Clear
					</button>
				{/if}
			</div>
		</div>
	{/if}

	<div in:fly={{ y: 12, duration: 400, delay: 180 }} class="mb-5 space-y-2">
		<div class="flex gap-2">
			<div class="relative flex-1">
				<svg
					class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					viewBox="0 0 24 24"
				>
					<circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
				</svg>
				<input
					value={query}
					oninput={(e) => (query = (e.target as HTMLInputElement).value)}
					placeholder={tab === 'builds' ? 'Filter by name or weapon…' : `Filter ${tab}…`}
					class="w-full rounded-lg border border-border bg-surface py-2 pr-4 pl-9 text-sm text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] focus:ring-2 focus:ring-accent/50"
				/>
			</div>
			<button
				onclick={() => {
					selectMode = !selectMode;
					if (selectMode) clearSelection();
				}}
				class="shrink-0 cursor-pointer rounded-lg border px-3 py-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60 {selectMode
					? 'border-accent/40 bg-accent/20 text-accent'
					: 'border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
			>
				Select
			</button>
		</div>

		{#if selCount > 0}
			<div
				transition:slide={{ duration: 180 }}
				class="flex flex-wrap items-center gap-2 rounded-lg border border-accent/20 bg-accent/10 px-3 py-2"
			>
				<span class="flex-1 text-xs font-medium text-accent">{selCount} selected</span>
				{#if tab === 'builds'}
					<div class="relative" use:clickOutside={() => (showSelExportMenu = false)}>
						<button
							onclick={() => {
								showSelExportMenu = !showSelExportMenu;
								showExportMenu = false;
							}}
							class="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1 text-xs font-medium text-text-secondary transition-colors outline-none hover:bg-surface-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent/60"
						>
							<LibIcon name="upload" /> Export
						</button>
						{#if showSelExportMenu}
							<div
								class="absolute top-full left-0 mt-1 min-w-[170px] overflow-hidden rounded-lg border border-border bg-bg-deep shadow-lg"
								style="z-index: var(--z-dropdown);"
							>
								<button
									onclick={() => {
										exportBuilds(selectedIds);
										showSelExportMenu = false;
									}}
									class="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-xs text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
								>
									<LibIcon name="upload" /> Export JSON File
								</button>
								<button
									onclick={() => exportToClipboard(selectedIds)}
									class="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-xs transition-colors {exportCopied
										? 'text-success'
										: 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
								>
									<LibIcon name="clipboard" />
									{exportCopied ? 'Copied!' : 'Copy to Clipboard'}
								</button>
							</div>
						{/if}
					</div>
				{/if}
				{#if confirmDeleteKey === 'bulk'}
					<span class="flex items-center gap-1">
						<span class="text-xs font-medium text-error">Delete {selectedIds.size}?</span>
						<button
							onclick={() => {
								deleteSelected();
								confirmDeleteKey = null;
							}}
							class="cursor-pointer rounded-lg border border-error/40 bg-error/20 px-2 py-1 text-xs font-medium text-error transition-colors hover:bg-error/30"
						>
							Confirm
						</button>
						<button
							onclick={() => (confirmDeleteKey = null)}
							class="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-text-muted transition-colors hover:text-text-primary"
							>Cancel</button
						>
					</span>
				{:else}
					<button
						onclick={() => (confirmDeleteKey = 'bulk')}
						class="flex cursor-pointer items-center gap-1.5 rounded-lg border border-error/20 bg-error/10 px-3 py-1 text-xs font-medium text-error transition-colors hover:bg-error/20"
					>
						<LibIcon name="trash" /> Delete
					</button>
				{/if}
				<button
					onclick={clearSelection}
					class="cursor-pointer rounded-lg px-3 py-1 text-xs font-medium text-text-muted transition-colors hover:text-text-primary"
					>Clear</button
				>
			</div>
		{/if}
	</div>

	{#if tab === 'builds'}
		{#if favoritesStore.folders.length === 0}
			<div class="space-y-2">
				{@render newFolderRow()}
				{#if filteredBuilds.length === 0}
					<EmptyState
						empty={favoritesStore.builds.length === 0}
						emptyMsg="No saved builds yet. Click the star in the builder to save a build."
						filteredMsg="No builds match your filter."
						tab="builds"
					/>
				{/if}
				{#each filteredBuilds as build, i (build.id)}
					{@render buildCard(build, i)}
				{/each}
			</div>
		{:else}
			<div class="space-y-1">
				{@render newFolderRow()}
				{#if filteredBuilds.length === 0 && favoritesStore.builds.length === 0}
					<EmptyState
						empty
						emptyMsg="No saved builds yet. Click the star in the builder to save a build."
						filteredMsg=""
						tab="builds"
					/>
				{/if}
				{#each favoritesStore.folders as folder (folder.id)}
					{@const folderBuilds = filteredBuilds.filter((b) =>
						getBuildFolderIds(b).includes(folder.id)
					)}
					{@const isCollapsed = !expandedFolders.has(folder.id)}
					{@const isRenamingThisFolder = renamingFolderId === folder.id}
					{@const isDragOver = dragOverFolderId === folder.id}
					<div
						class="mb-3"
						ondragover={(e) => {
							e.preventDefault();
							dragOverFolderId = folder.id;
						}}
						ondragleave={(e) => {
							if (!e.currentTarget.contains(e.relatedTarget as Node)) dragOverFolderId = null;
						}}
						ondrop={(e) => {
							e.preventDefault();
							if (dragBuildId) {
								const build = favoritesStore.builds.find((b) => b.id === dragBuildId);
								if (build && !getBuildFolderIds(build).includes(folder.id))
									toggleBuildFolder(dragBuildId, folder.id);
							}
							dragOverFolderId = null;
						}}
						role="group"
					>
						<div
							class="group mb-1 flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors {isDragOver
								? 'bg-accent/15 ring-1 ring-accent/40'
								: 'hover:bg-surface/50'}"
						>
							<button
								onclick={() => toggleFolderCollapse(folder.id)}
								class="flex shrink-0 cursor-pointer items-center gap-1 text-accent/70 transition-colors hover:text-accent"
							>
								<svg
									width="10"
									height="10"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2.5"
									stroke-linecap="round"
									stroke-linejoin="round"
									class="transition-transform {isCollapsed ? '' : 'rotate-90'}"
								>
									<polyline points="9 18 15 12 9 6" />
								</svg>
								<LibIcon name={isCollapsed ? 'folderClosed' : 'folderOpen'} size={15} />
							</button>
							{#if isRenamingThisFolder}
								<input
									value={renameFolderValue}
									oninput={(e) => (renameFolderValue = (e.target as HTMLInputElement).value)}
									onblur={commitFolderRename}
									onkeydown={(e) => {
										if (e.key === 'Enter') commitFolderRename();
										if (e.key === 'Escape') renamingFolderId = null;
									}}
									class="flex-1 rounded-md border border-accent/50 bg-surface px-2 py-1 text-sm font-medium text-text-primary outline-none focus:shadow-[var(--shadow-focus)]"
								/>
							{:else}
								<span
									class="flex-1 cursor-pointer truncate text-sm font-medium text-text-secondary transition-colors select-none hover:text-text-primary"
									onclick={() => toggleFolderCollapse(folder.id)}
									role="button"
									tabindex="0"
									onkeydown={() => {}}
								>
									{folder.name}
								</span>
							{/if}
							<span class="shrink-0 text-xs text-text-muted">{folderBuilds.length}</span>
							{#if isDragOver}<span class="shrink-0 text-[10px] text-accent/70">Drop to add</span
								>{/if}
							<button
								onclick={() => startRenameFolder(folder.id, folder.name)}
								class="cursor-pointer rounded p-1 text-text-muted opacity-60 transition-[opacity,color] hover:text-accent hover:opacity-100"
								title="Rename folder"
								aria-label="Rename folder"
							>
								<LibIcon name="pencil" />
							</button>
							<button
								onclick={() => shareFolder(folder, folderBuilds)}
								class="cursor-pointer rounded p-1 opacity-60 transition-[opacity,color] hover:opacity-100 {copiedFolderId ===
								folder.id
									? 'text-success opacity-100'
									: 'text-text-muted hover:text-accent'}"
								title="Copy folder to clipboard"
								aria-label="Copy folder to clipboard"
							>
								<LibIcon name={copiedFolderId === folder.id ? 'clipboard' : 'share'} />
							</button>
							{#if confirmDeleteKey === `folder:${folder.id}`}
								<span class="flex items-center gap-1">
									<span class="mr-0.5 hidden text-[10px] text-text-muted sm:inline"
										>(builds stay in your library)</span
									>
									<button
										onclick={() => {
											favoritesStore.deleteFolder(folder.id, profileStore.userId);
											confirmDeleteKey = null;
										}}
										class="cursor-pointer rounded-lg border border-error/40 bg-error/20 px-2 py-1 text-xs font-medium text-error transition-colors hover:bg-error/30"
									>
										Confirm
									</button>
									<button
										onclick={() => (confirmDeleteKey = null)}
										class="cursor-pointer rounded-lg px-2 py-1 text-xs text-text-muted transition-colors hover:text-text-primary"
										>Cancel</button
									>
								</span>
							{:else}
								<button
									onclick={() => (confirmDeleteKey = `folder:${folder.id}`)}
									class="cursor-pointer rounded p-1 text-text-muted opacity-60 transition-[opacity,color] hover:text-error hover:opacity-100"
									title="Delete folder"
									aria-label="Delete folder"
								>
									<LibIcon name="trash" />
								</button>
							{/if}
						</div>
						{#if !isCollapsed}
							<div transition:slide={{ duration: 200 }} class="overflow-hidden">
								<div class="ml-2.5 space-y-2 border-l border-border/30 pl-5">
									{#if folderBuilds.length === 0}
										<p class="py-2 pl-1 text-xs text-text-muted">
											{dragBuildId
												? 'Drop here to add build'
												: 'Empty. Drag a build here or use the ⊞ tag panel.'}
										</p>
									{:else}
										{#each folderBuilds as b, i (b.id)}
											{@render buildCard(b, i)}
										{/each}
									{/if}
								</div>
							</div>
						{/if}
					</div>
				{/each}
				<div class="mb-3">
					<div class="mb-1 flex items-center gap-2 px-2 py-1.5">
						<span class="text-xs font-medium tracking-wider text-text-muted uppercase">Unfiled</span
						>
						<span class="text-xs text-text-muted">{unfiledBuilds.length}</span>
					</div>
					<div class="space-y-2">
						{#if unfiledBuilds.length === 0}
							<p class="py-1 pl-1 text-xs text-text-muted">No unfiled builds.</p>
						{:else}
							{#each unfiledBuilds as b, i (b.id)}
								{@render buildCard(b, i)}
							{/each}
						{/if}
					</div>
				</div>
			</div>
		{/if}
	{/if}

	{#if tab === 'items'}
		<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
			{#if filteredItems.length === 0}
				<div class="col-span-2">
					<EmptyState
						empty={favoritesStore.items.length === 0}
						emptyMsg="No saved items yet. Click the star on an equipped item to save it."
						filteredMsg="No items match your filter."
						tab="items"
					/>
				</div>
			{/if}
			{#each filteredItems as item, i (item.name)}
				{@const color = (RARITY_COLORS as Record<string, string>)[item.rarity] ?? '#FFFFFF'}
				{@const isRenaming = renamingId === item.name}
				{@const isSelected = selectedIds.has(item.name)}
				<div in:fly={{ y: 10, duration: 350, delay: Math.min(i, 8) * 30 }}>
					<Panel
						padding="sm"
						style={isSelected
							? 'border-color: color-mix(in srgb, var(--color-accent-deep) 70%, transparent);'
							: undefined}
					>
						<div
							class="flex items-center gap-3 rounded-lg transition-colors select-none"
							onmousedown={(e) => {
								if (selectMode && e.button === 0) {
									e.preventDefault();
									startDragSelect(item.name);
								}
							}}
							onmouseenter={() => continueDragSelect(item.name)}
						>
							{#if selectMode}
								<button
									onclick={(e) => {
										e.stopPropagation();
										toggleSelect(item.name);
									}}
									class="shrink-0 cursor-pointer"
									title="Select"
								>
									<CheckCircle checked={isSelected} />
								</button>
							{/if}
							<div
								class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
								style="background: {color}18; border: 1px solid {color}33;"
							>
								<ItemIcon
									itemType={item.type as ItemType}
									class="h-8 w-8"
									alt={item.displayName ?? item.name}
								/>
							</div>
							<div class="min-w-0 flex-1">
								{#if isRenaming}
									<RenameInput
										bind:value={renameValue}
										onCommit={() =>
											commitRename((name) =>
												favoritesStore.renameItem(item.name, name, profileStore.userId)
											)}
										onCancel={() => (renamingId = null)}
										{color}
									/>
								{:else}
									<div class="truncate text-sm font-medium" style="color: {color};">
										{item.displayName ?? item.name}
									</div>
								{/if}
								<div class="mt-0.5 truncate text-xs text-text-muted capitalize">
									<span class="font-medium" style="color: {color};">{item.rarity}</span>
									&middot; {item.type.replace(/_/g, ' ')} &middot; Lv.&nbsp;{item.level} &middot; {timeAgo(
										item.savedAt
									)}
								</div>
							</div>
							<div
								class="flex shrink-0 items-center gap-1"
								onclick={(e) => e.stopPropagation()}
								role="presentation"
							>
								{#if item.crHash}
									<button
										onclick={() => goto(`/crafter?import=${encodeURIComponent(item.crHash!)}`)}
										class="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors outline-none hover:bg-accent/10 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/60"
										title="Show recipe"
										aria-label="Show recipe"
									>
										<LibIcon name="wrench" />
									</button>
								{/if}
								<button
									onclick={() => startRename(item.name, item.displayName ?? item.name)}
									class="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors outline-none hover:bg-accent/10 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/60"
									title="Rename"
									aria-label="Rename item"
								>
									<LibIcon name="pencil" />
								</button>
								{#if confirmDeleteKey === `item:${item.name}`}
									<span class="flex items-center gap-1">
										<button
											onclick={() => {
												favoritesStore.removeItem(item.name, profileStore.userId);
												deselect(item.name);
												confirmDeleteKey = null;
											}}
											class="cursor-pointer rounded-lg border border-error/40 bg-error/20 px-2 py-1 text-xs font-medium text-error transition-colors hover:bg-error/30"
										>
											Confirm
										</button>
										<button
											onclick={() => (confirmDeleteKey = null)}
											class="cursor-pointer rounded-lg px-2 py-1 text-xs text-text-muted transition-colors hover:text-text-primary"
											>Cancel</button
										>
									</span>
								{:else}
									<button
										onclick={() => (confirmDeleteKey = `item:${item.name}`)}
										class="cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors outline-none hover:bg-error/10 hover:text-error focus-visible:ring-2 focus-visible:ring-accent/60"
										title="Delete item"
										aria-label="Delete item"
									>
										<LibIcon name="trash" />
									</button>
								{/if}
							</div>
						</div>
					</Panel>
				</div>
			{/each}
		</div>
	{/if}

	{#if recipeFolderMenuCrHash}
		<div
			class="fixed inset-0"
			style="z-index: var(--z-dropdown);"
			onclick={() => (recipeFolderMenuCrHash = null)}
			role="presentation"
		></div>
	{/if}

	{#if tab === 'recipes'}
		{#if favoritesStore.recipeFolders.length === 0}
			<div class="space-y-2">
				{@render newRecipeFolderRow()}
				{#if filteredRecipes.length === 0}
					<EmptyState
						empty={favoritesStore.recipes.length === 0}
						emptyMsg="No saved recipes yet. Star a crafted item in the builder or use the star in the crafter."
						filteredMsg="No recipes match your filter."
						tab="recipes"
					/>
				{/if}
				{#each filteredRecipes as r, i (r.crHash ?? r.recipeId)}
					{@render recipeCard(r, i)}
				{/each}
			</div>
		{:else}
			<div class="space-y-1">
				{@render newRecipeFolderRow()}
				{#if filteredRecipes.length === 0 && favoritesStore.recipes.length === 0}
					<EmptyState
						empty
						emptyMsg="No saved recipes yet. Star a crafted item in the builder or use the star in the crafter."
						filteredMsg=""
						tab="recipes"
					/>
				{/if}
				{#each favoritesStore.recipeFolders as folder (folder.id)}
					{@const folderRecipes = filteredRecipes.filter((r) => r.folderId === folder.id)}
					{@const isCollapsed = !recipeExpandedFolders.has(folder.id)}
					{@const isRenamingThisFolder = renamingRecipeFolderId === folder.id}
					{@const isDragOver = dragOverRecipeFolderId === folder.id}
					<div
						class="mb-3"
						ondragover={(e) => {
							e.preventDefault();
							dragOverRecipeFolderId = folder.id;
						}}
						ondragleave={(e) => {
							if (!e.currentTarget.contains(e.relatedTarget as Node)) dragOverRecipeFolderId = null;
						}}
						ondrop={(e) => {
							e.preventDefault();
							if (dragRecipeCrHash)
								favoritesStore.setRecipeFolder(dragRecipeCrHash, folder.id, profileStore.userId);
							dragOverRecipeFolderId = null;
						}}
						role="group"
					>
						<div
							class="group mb-1 flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors {isDragOver
								? 'bg-accent/15 ring-1 ring-accent/40'
								: 'hover:bg-surface/50'}"
						>
							<button
								onclick={() => toggleRecipeFolderCollapse(folder.id)}
								class="flex shrink-0 cursor-pointer items-center gap-1 text-accent/70 transition-colors hover:text-accent"
							>
								<svg
									width="10"
									height="10"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2.5"
									stroke-linecap="round"
									stroke-linejoin="round"
									class="transition-transform {isCollapsed ? '' : 'rotate-90'}"
								>
									<polyline points="9 18 15 12 9 6" />
								</svg>
								<LibIcon name={isCollapsed ? 'folderClosed' : 'folderOpen'} size={15} />
							</button>
							{#if isRenamingThisFolder}
								<input
									value={renamingRecipeFolderValue}
									oninput={(e) =>
										(renamingRecipeFolderValue = (e.target as HTMLInputElement).value)}
									onblur={commitRecipeFolderRename}
									onkeydown={(e) => {
										if (e.key === 'Enter') commitRecipeFolderRename();
										if (e.key === 'Escape') renamingRecipeFolderId = null;
									}}
									class="flex-1 rounded-md border border-accent/50 bg-surface px-2 py-1 text-sm font-medium text-text-primary outline-none focus:shadow-[var(--shadow-focus)]"
								/>
							{:else}
								<span
									class="flex-1 cursor-pointer truncate text-sm font-medium text-text-secondary transition-colors select-none hover:text-text-primary"
									onclick={() => toggleRecipeFolderCollapse(folder.id)}
									role="button"
									tabindex="0"
									onkeydown={() => {}}
								>
									{folder.name}
								</span>
							{/if}
							<span class="shrink-0 text-xs text-text-muted">{folderRecipes.length}</span>
							<button
								onclick={() => {
									renamingRecipeFolderValue = folder.name;
									renamingRecipeFolderId = folder.id;
								}}
								class="cursor-pointer rounded p-1 text-text-muted opacity-60 transition-[opacity,color] hover:text-accent hover:opacity-100"
								title="Rename folder"
								aria-label="Rename folder"
							>
								<LibIcon name="pencil" />
							</button>
							<button
								onclick={() => shareRecipeFolder(folder, folderRecipes)}
								class="cursor-pointer rounded p-1 opacity-60 transition-[opacity,color] hover:opacity-100 {copiedRecipeFolderId ===
								folder.id
									? 'text-success opacity-100'
									: 'text-text-muted hover:text-accent'}"
								title="Copy folder to clipboard"
								aria-label="Copy folder to clipboard"
							>
								<LibIcon name={copiedRecipeFolderId === folder.id ? 'clipboard' : 'share'} />
							</button>
							{#if confirmDeleteKey === `rfolder:${folder.id}`}
								<span class="flex items-center gap-1">
									<button
										onclick={() => {
											favoritesStore.deleteRecipeFolder(folder.id, profileStore.userId);
											confirmDeleteKey = null;
										}}
										class="cursor-pointer rounded-lg border border-error/40 bg-error/20 px-2 py-1 text-xs font-medium text-error transition-colors hover:bg-error/30"
									>
										Confirm
									</button>
									<button
										onclick={() => (confirmDeleteKey = null)}
										class="cursor-pointer rounded-lg px-2 py-1 text-xs text-text-muted transition-colors hover:text-text-primary"
										>Cancel</button
									>
								</span>
							{:else}
								<button
									onclick={() => (confirmDeleteKey = `rfolder:${folder.id}`)}
									class="cursor-pointer rounded p-1 text-text-muted opacity-60 transition-[opacity,color] hover:text-error hover:opacity-100"
									title="Delete folder"
									aria-label="Delete folder"
								>
									<LibIcon name="trash" />
								</button>
							{/if}
						</div>
						{#if !isCollapsed}
							<div transition:slide={{ duration: 200 }} class="overflow-hidden">
								<div class="ml-2.5 space-y-2 border-l border-border/30 pl-5">
									{#if folderRecipes.length === 0}
										<p class="py-2 pl-1 text-xs text-text-muted">
											{dragRecipeCrHash
												? 'Drop here to add recipe'
												: 'Empty. Drag a recipe here or use the folder icon.'}
										</p>
									{:else}
										{#each folderRecipes as r, i (r.crHash)}
											{@render recipeCard(r, i)}
										{/each}
									{/if}
								</div>
							</div>
						{/if}
					</div>
				{/each}
				<div class="mb-3">
					<div class="mb-1 flex items-center gap-2 px-2 py-1.5">
						<span class="text-xs font-medium tracking-wider text-text-muted uppercase">Unfiled</span
						>
						<span class="text-xs text-text-muted">{unfiledRecipes.length}</span>
					</div>
					<div class="space-y-2">
						{#if unfiledRecipes.length === 0}
							<p class="py-1 pl-1 text-xs text-text-muted">No unfiled recipes.</p>
						{:else}
							{#each unfiledRecipes as r, i (r.crHash)}
								{@render recipeCard(r, i)}
							{/each}
						{/if}
					</div>
				</div>
			</div>
		{/if}
	{/if}

	<Modal
		isOpen={showBulkImport}
		onClose={() => (showBulkImport = false)}
		title="Bulk Import"
		size="md"
	>
		<p class="mb-3 text-xs text-text-muted">
			Paste any text containing WynnBuilder URLs. Builder links are saved as builds named "Class -
			Archetype"; crafter links are saved as recipes named by their top IDs.
		</p>
		<textarea
			value={bulkImportText}
			oninput={(e) => {
				bulkImportText = (e.target as HTMLTextAreaElement).value;
				bulkImportResult = null;
			}}
			placeholder={'spell dmg food\nhttps://wynnbuilder.github.io/crafter/#4aMaMaMaMaMaMac00\n\nFallen warrior\nhttps://wynnbuilder.github.io/builder/#...'}
			class="h-48 w-full resize-none rounded-lg border border-border bg-bg-base px-3 py-2 font-mono text-xs text-text-primary placeholder-text-muted outline-none focus:border-accent/50 focus:ring-2 focus:ring-accent/50"
		></textarea>
		<div class="mt-3 flex items-center gap-2">
			<button
				onclick={processBulkImport}
				disabled={!bulkImportText.trim() || !dataStore.isLoaded}
				class="cursor-pointer rounded-lg border border-accent/30 bg-accent/20 px-4 py-2 text-sm font-medium text-accent transition-colors hover:bg-accent/30 disabled:cursor-not-allowed disabled:opacity-40"
			>
				Import
			</button>
			{#if bulkImportResult}
				<span class="text-xs text-text-muted">
					{#if bulkImportResult.buildsAdded > 0}<span class="text-success"
							>{bulkImportResult.buildsAdded} build{bulkImportResult.buildsAdded !== 1 ? 's' : ''} added</span
						>{/if}
					{#if bulkImportResult.buildsAdded > 0 && bulkImportResult.recipesAdded > 0}<span
							class="text-text-muted"
						>
							&middot;
						</span>{/if}
					{#if bulkImportResult.recipesAdded > 0}<span class="text-success"
							>{bulkImportResult.recipesAdded} recipe{bulkImportResult.recipesAdded !== 1
								? 's'
								: ''} added</span
						>{/if}
					{#if bulkImportResult.buildsAdded === 0 && bulkImportResult.recipesAdded === 0 && bulkImportResult.errors.length === 0}<span
							class="text-text-muted">Nothing new found</span
						>{/if}
				</span>
			{/if}
		</div>
		{#if bulkImportResult?.errors.length}
			<div class="mt-2 space-y-0.5">
				{#each bulkImportResult.errors as e, i (i)}
					<p class="text-xs text-error">{e}</p>
				{/each}
			</div>
		{/if}
	</Modal>

	<Modal
		isOpen={publishBuildId !== null}
		onClose={() => (publishBuildId = null)}
		title="Publish Build"
		size="md"
	>
		<div class="space-y-4">
			<div>
				<label class="mb-1 block text-xs text-text-muted" for="publish-name">Name</label>
				<input
					id="publish-name"
					value={publishName}
					oninput={(e) => (publishName = (e.target as HTMLInputElement).value)}
					class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary transition-colors outline-none focus:border-accent/50 focus:ring-2 focus:ring-accent/50"
				/>
			</div>

			<div>
				<span class="mb-1.5 block text-xs text-text-muted">Tags</span>
				<div class="flex flex-wrap gap-1.5">
					{#each PREDEFINED_TAGS as tag (tag)}
						{@const active = publishTags.includes(tag)}
						<button
							onclick={() =>
								(publishTags = active
									? publishTags.filter((t) => t !== tag)
									: [...publishTags, tag])}
							class="cursor-pointer rounded-md border px-2.5 py-1 text-xs font-bold transition-colors"
							style={active
								? `background-color: ${TAG_COLORS[tag]}; border-color: ${TAG_COLORS[tag]}; color: white; box-shadow: 0 0 8px ${TAG_COLORS[tag]}44;`
								: `border-color: ${TAG_COLORS[tag]}55; color: ${TAG_COLORS[tag]}; background: ${TAG_COLORS[tag]}12;`}
						>
							{tag}
						</button>
					{/each}
				</div>
			</div>

			{#if publishBuildId}
				{@const build = favoritesStore.builds.find((b) => b.id === publishBuildId)}
				{@const archs = build ? (CLASS_ARCHETYPES[build.classType] ?? []) : []}
				{#if archs.length > 0}
					<div>
						<span class="mb-1.5 block text-xs text-text-muted">Archetypes</span>
						<div class="flex flex-wrap gap-1.5">
							{#each archs as arch (arch)}
								{@const active = publishArchetypes.includes(arch)}
								{@const color = ARCHETYPE_COLORS[arch] ?? '#34D399'}
								<button
									onclick={() =>
										(publishArchetypes = active
											? publishArchetypes.filter((a) => a !== arch)
											: [...publishArchetypes, arch])}
									class="cursor-pointer rounded-md border px-2.5 py-1 text-xs transition-colors"
									style={active
										? `background-color: ${color}22; border-color: ${color}55; color: ${color};`
										: `border-color: color-mix(in srgb, var(--color-text-muted) 40%, transparent); color: var(--color-text-muted); background: transparent;`}
								>
									{arch}
								</button>
							{/each}
						</div>
					</div>
				{/if}
			{/if}

			<div>
				<label class="mb-1 block text-xs text-text-muted" for="publish-desc">Description</label>
				<textarea
					id="publish-desc"
					value={publishDesc}
					oninput={(e) => (publishDesc = (e.target as HTMLTextAreaElement).value)}
					rows="3"
					placeholder="Describe your build: playstyle, gear choices, tips..."
					class="w-full resize-none rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:ring-2 focus:ring-accent/50"
				></textarea>
			</div>

			{#if publishError}<p class="text-xs text-error">{publishError}</p>{/if}

			<div class="flex justify-end gap-2 pt-1">
				<button
					onclick={() => (publishBuildId = null)}
					class="cursor-pointer rounded-lg px-4 py-2 text-sm text-text-muted transition-colors hover:text-text-primary"
					>Cancel</button
				>
				<button
					onclick={handlePublish}
					disabled={publishing || publishDone}
					class="cursor-pointer rounded-lg border px-5 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-60 {publishDone
						? 'border-success/30 bg-success/20 text-success'
						: 'border-accent/30 bg-accent/20 text-accent hover:bg-accent/30'}"
				>
					{publishDone ? '✓ Published!' : publishing ? 'Publishing...' : 'Publish'}
				</button>
			</div>
		</div>
	</Modal>
</div>
