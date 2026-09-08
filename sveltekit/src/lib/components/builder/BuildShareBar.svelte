<script lang="ts">
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { fade } from 'svelte/transition';
	import { portal } from '$lib/actions/portal';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import { buildStore, EQUIPMENT_SLOTS, type EquipmentSlot } from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import type { DataSource } from '$lib/stores/dataStore.svelte';
	import { favoritesStore } from '$lib/stores/favoritesStore.svelte';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import { fetchPublishedBuildById, publishBuild } from '$lib/supabase';
	import {
		encodeWynnBuilderHash,
		encodeWBAtreeBits,
		encodeWPBHash,
		compressWPBHash,
		decodeWPBHashAsync,
		extractWynnBuilderHash,
		decodeWynnBuilderHash,
		decodeWBAtreeBits,
		decodeCraftedWBHash,
		type WPBDecodeResult,
		type WynnBuilderImportResult
	} from '$lib/calc/encoding';
	import { reconstructCraftedItem } from '$lib/calc/crafting';
	import { optimizeSkillPoints, MAX_SUPPORTED_MANUAL_SP } from '$lib/calc/skillpoints';
	import { getMaxSkillPoints, getTomeSkillBonuses } from '$lib/calc/stats';
	import { getGameConstants } from '$lib/data/powders';
	import type { ClassType, Element } from '$lib/data/items';

	const OUR_SLOTS: EquipmentSlot[] = [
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

	const TOME_SLOT_KEYS = [
		'weapon_tome_1',
		'armor_tome_1',
		'guild_tome_1',
		'guild_tome_2',
		'guild_tome_3',
		'guild_tome_4',
		'guild_tome_5',
		'guild_tome_6',
		'guild_tome_7',
		'guild_tome_8',
		'guild_tome_9',
		'guild_tome_10',
		'guild_tome_11',
		'guild_tome_12'
	] as const;

	const dataSource = getDataSource();

	let copied = $state(false);
	let showImport = $state(false);
	let showReset = $state(false);
	let showShareMenu = $state(false);
	let showPublishForm = $state(false);
	let publishDesc = $state('');
	let isPublishing = $state(false);
	let publishStatus = $state<'idle' | 'success' | 'error'>('idle');
	let publishError = $state<string | null>(null);
	let shareBtnEl: HTMLButtonElement | undefined;
	let shareRect = $state<DOMRect | null>(null);

	let importUrl = $state('');
	let importStatus = $state<'idle' | 'success' | 'error'>('idle');
	let importWarnings = $state<string[]>([]);
	// Track the last hash we pushed so we don't re-decode our own URL updates
	let autoSyncedHash: string | null = null;
	// Guard: initial URL hash captured at mount, and whether we've done the first decode
	const initialHash = typeof window !== 'undefined' ? window.location.hash.slice(1) : '';
	let hasDecodedGuard = false;
	let hasDecoded = $state(false);
	let resetBtnEl: HTMLButtonElement | undefined;
	let importBtnEl: HTMLButtonElement | undefined;
	let resetRect = $state<DOMRect | null>(null);
	let importRect = $state<DOMRect | null>(null);

	const urlBuildHash = $derived($page.url.hash.slice(1));

	// Encode in WynnBuilder binary format (cross-compatible with wynnbuilder.github.io)
	const buildHash = $derived.by(() => {
		const itemIds = EQUIPMENT_SLOTS.map((slot) => {
			const item = buildStore.equipment[slot];
			if (!item || item.isCrafted) return null;
			return item.id ?? null;
		});
		// Prefer explicit per-slot source (set on WB/CR import) but fall back to the
		// craftSourceData embedded on the Item itself — crafted items picked from the
		// saved-crafted list go through setEquipment only and never populate craftedSources.
		const craftedSourceArray = EQUIPMENT_SLOTS.map((slot) => {
			const explicit = buildStore.craftedSources[slot];
			if (explicit) return explicit;
			const item = buildStore.equipment[slot];
			return item?.isCrafted ? (item.craftSourceData ?? null) : null;
		});
		const powderArrays = EQUIPMENT_SLOTS.map((slot) => buildStore.powders[slot]);

		const tomeNameToId = new Map(dataStore.tomes.map((t) => [t.name, t.id]));
		const tomeIds = TOME_SLOT_KEYS.map((slot) => {
			const name = buildStore.tomes[slot];
			if (!name) return null;
			return tomeNameToId.get(name) ?? null;
		});

		const classAspects = dataStore.aspects.filter((a) => a.class === buildStore.classType);
		const aspectNameToId = new Map(classAspects.map((a) => [a.name, a.id]));
		const aspectIds = buildStore.aspects.slice(0, 5).map((name, i) => {
			if (!name) return null;
			const id = aspectNameToId.get(name);
			if (id === undefined) return null;
			return { id, tier: buildStore.aspectTiers[i] || 0 };
		});

		const atreeBits = encodeWBAtreeBits(
			buildStore.activeAbilityNodes,
			buildStore.classType,
			dataStore.atreeData
		);

		return encodeWynnBuilderHash({
			itemIds,
			craftedSources: craftedSourceArray,
			powders: powderArrays,
			skillPoints: buildStore.skillPoints,
			level: buildStore.level,
			tomeIds,
			aspectIds,
			atreeBits,
			dataSource
		});
	});

	// Encode in WPB format for the auto-sync URL. WPB stores ability tree node
	// IDs directly (the `abn` array) instead of encoding them as lossy WB DFS
	// bits, which drop nodes that aren't reachable through active parents.
	const wpbHash = $derived.by(() => {
		const items = EQUIPMENT_SLOTS.map((slot) => buildStore.equipment[slot]);
		const powderArrays = EQUIPMENT_SLOTS.map((slot) => buildStore.powders[slot]);
		const tomeNames = TOME_SLOT_KEYS.map((slot) => buildStore.tomes[slot]);
		return encodeWPBHash({
			buildName: buildStore.buildName,
			classType: buildStore.classType,
			level: buildStore.level,
			items,
			powders: powderArrays,
			skillPoints: buildStore.skillPoints,
			aspects: buildStore.aspects,
			aspectTiers: buildStore.aspectTiers,
			tomes: tomeNames,
			activeAbilityNodes: buildStore.activeAbilityNodes,
			dataSource
		});
	});

	// Auto-sync URL with current build — only fires after initial decode to avoid
	// overwriting the original URL hash before we've had a chance to decode it.
	$effect(() => {
		if (!dataStore.isLoaded || !hasDecoded) return;
		autoSyncedHash = buildHash;
		const url = new URL(window.location.href);
		url.hash = '#' + buildHash;
		if (buildStore.buildName) url.searchParams.set('name', buildStore.buildName);
		else url.searchParams.delete('name');
		window.history.replaceState(null, '', url.toString());
	});

	// Redirect to the correct route if the decoded build's source doesn't match.
	// Only redirects legacy→builder (production hash on legacy page).
	function redirectIfNeeded(detectedSource: DataSource | undefined, hash: string) {
		if (!detectedSource) return;
		const currentPath = $page.url.pathname.replace(/\/$/, '');
		if (currentPath === '/legacy' && detectedSource !== 'legacy') {
			goto(`/builder/#${hash}`, { replaceState: true });
		}
	}

	/** If the user navigated here from Browse with a link label, build a name
	 *  that prepends the weapon name when it's not already present in the label. */
	function applyLinkName(weaponName: string | undefined) {
		const linkName = ($page.state as { linkName?: string } | null)?.linkName;
		if (!linkName) return;
		// Clear the state so refreshing the page doesn't re-apply
		window.history.replaceState(null, '', window.location.href);
		if (weaponName && !linkName.toLowerCase().includes(weaponName.toLowerCase())) {
			const name = `${weaponName} - ${linkName}`;
			buildStore.setBuildName(name);
			buildStore.setCustomBuildName(name);
		} else {
			buildStore.setBuildName(linkName);
			buildStore.setCustomBuildName(linkName);
		}
	}

	function applyWPBResult(result: WPBDecodeResult) {
		buildStore.setBuildName(result.buildName);
		buildStore.setCustomBuildName(result.buildName || null);
		// Set class AND ability nodes atomically to prevent the tree component
		// from seeing the intermediate empty state (setClass clears activeAbilityNodes)
		const abilityNodes = result.activeAbilityNodes?.length ? result.activeAbilityNodes : [];
		buildStore.classType = result.classType;
		buildStore.aspects = result.aspects.length > 0 ? result.aspects : Array(5).fill(null);
		buildStore.aspectTiers = result.aspectTiers.length > 0 ? result.aspectTiers : Array(5).fill(0);
		buildStore.activeAbilityNodes = abilityNodes;
		buildStore.atreeToggles = {};
		buildStore.atreeSliders = {};
		buildStore.setLevel(result.level, getGameConstants(result.dataSource).maxLevel);
		if (result.tomes) {
			for (let i = 0; i < TOME_SLOT_KEYS.length; i++) {
				buildStore.setTome(TOME_SLOT_KEYS[i], result.tomes[i] ?? null);
			}
		}
		for (const slot of OUR_SLOTS) buildStore.setEquipment(slot, null);
		let weaponName: string | undefined;
		const weaponCraftSrc = result.craftedSourceData?.[4];
		if (weaponCraftSrc) {
			const w = reconstructCraftedItem(weaponCraftSrc, dataStore.recipes, dataStore.ingredients);
			weaponName = w?.displayName ?? w?.name;
		} else if (result.craftedItems[4]) {
			weaponName = result.craftedItems[4].displayName ?? result.craftedItems[4].name;
		} else if (result.itemIds[4] !== null) {
			const w = dataStore.getItemById(result.itemIds[4]);
			weaponName = w?.displayName ?? w?.name;
		}
		for (let i = 0; i < 9; i++) {
			const slot = OUR_SLOTS[i];
			const craftedItem = result.craftedItems[i];
			const craftSrc = result.craftedSourceData?.[i];
			const itemId = result.itemIds[i];
			if (craftSrc) {
				const prefix = i !== 4 ? weaponName : undefined;
				const item = reconstructCraftedItem(
					craftSrc,
					dataStore.recipes,
					dataStore.ingredients,
					prefix
				);
				if (item) {
					buildStore.saveCraftedItem(item);
					buildStore.setEquipment(slot, item);
					buildStore.setCraftedSource(slot, craftSrc);
					if (result.powders[i]?.length > 0) buildStore.setPowders(slot, result.powders[i]);
					if (i === 4) weaponName = item.displayName ?? item.name;
				}
			} else if (craftedItem) {
				buildStore.saveCraftedItem(craftedItem);
				buildStore.setEquipment(slot, craftedItem);
				if (result.powders[i]?.length > 0) buildStore.setPowders(slot, result.powders[i]);
				if (i === 4) weaponName = craftedItem.displayName ?? craftedItem.name;
			} else if (itemId !== null) {
				const item = dataStore.getItemById(itemId);
				if (item) {
					buildStore.setEquipment(slot, item);
					if (result.powders[i]?.length > 0) buildStore.setPowders(slot, result.powders[i]);
					if (i === 4) weaponName = item.displayName ?? item.name;
				}
			}
		}
		// Preserve stored manual skill points from our own format as long as they stay
		// within the builder's supported per-skill input range.
		const storedValues = Object.values(result.skillPoints);
		const hasStoredSkillPoints = storedValues.some((value) => value > 0);
		const withinSupportedCap = storedValues.every((value) => value <= MAX_SUPPORTED_MANUAL_SP);
		if (hasStoredSkillPoints && withinSupportedCap) {
			buildStore.setSkillPoints(result.skillPoints);
		} else {
			const tomeSP = getTomeSkillBonuses(buildStore.tomes, dataStore.tomes);
			const guildSP = buildStore.guildTomeSkillPoints;
			buildStore.setSkillPoints(
				optimizeSkillPoints(buildStore.equipment, getMaxSkillPoints(result.level), {
					strength: guildSP.strength + tomeSP.strength,
					dexterity: guildSP.dexterity + tomeSP.dexterity,
					intelligence: guildSP.intelligence + tomeSP.intelligence,
					defense: guildSP.defense + tomeSP.defense,
					agility: guildSP.agility + tomeSP.agility
				})
			);
		}
		applyLinkName(weaponName);
	}

	function applyWBResult(result: WynnBuilderImportResult) {
		buildStore.setCustomBuildName(null); // reset to auto-naming on load
		const warnings: string[] = [];
		let detectedClass = buildStore.classType;

		let weaponName: string | undefined;
		const weaponId = result.itemIds[4];
		const weaponCraftedSrc = result.craftedSourceData?.[4];
		if (weaponCraftedSrc) {
			try {
				const weaponItem = reconstructCraftedItem(
					weaponCraftedSrc,
					dataStore.recipes,
					dataStore.ingredients
				);
				weaponName = weaponItem?.displayName ?? weaponItem?.name;
				const WEAPON_TYPE_TO_CLASS: Record<string, ClassType> = {
					spear: 'warrior',
					bow: 'archer',
					wand: 'mage',
					dagger: 'assassin',
					relik: 'shaman'
				};
				const inferred = weaponItem ? WEAPON_TYPE_TO_CLASS[weaponItem.type] : undefined;
				if (inferred) detectedClass = inferred;
				if (!weaponItem)
					warnings.push(
						'Crafted weapon could not be reconstructed (recipe or ingredients may have changed)'
					);
			} catch {
				warnings.push('Crafted weapon failed to reconstruct');
			}
		} else if (weaponId !== null) {
			const weaponItem = dataStore.getItemById(weaponId);
			if (weaponItem?.classReq) detectedClass = weaponItem.classReq;
			weaponName = weaponItem?.displayName ?? weaponItem?.name;
			if (!weaponItem) warnings.push(`Weapon (ID ${weaponId}) not found in current data`);
		}
		if (result.detectedClassType) detectedClass = result.detectedClassType;

		{
			const atreeIds =
				result.atreeBits && result.atreeBits.length > 0
					? decodeWBAtreeBits(result.atreeBits, detectedClass, dataStore.atreeData)
					: [];
			if (atreeIds.length === 0 && result.atreeBits?.some((b) => b === 1)) {
				warnings.push('Ability tree could not be decoded (tree structure may have changed)');
			}
			buildStore.classType = detectedClass;
			buildStore.aspects = Array(5).fill(null);
			buildStore.aspectTiers = Array(5).fill(0);
			buildStore.activeAbilityNodes = atreeIds;
			buildStore.atreeToggles = {};
			buildStore.atreeSliders = {};
		}
		buildStore.setLevel(result.level, getGameConstants(result.dataSource).maxLevel);
		for (const slot of OUR_SLOTS) buildStore.setEquipment(slot, null);
		for (let i = 0; i < 9; i++) {
			const slot = OUR_SLOTS[i];
			const craftedSrc = result.craftedSourceData?.[i];
			const itemId = result.itemIds[i];
			if (craftedSrc) {
				try {
					const prefix = i !== 4 ? weaponName : undefined;
					const item = reconstructCraftedItem(
						craftedSrc,
						dataStore.recipes,
						dataStore.ingredients,
						prefix
					);
					if (item) {
						buildStore.saveCraftedItem(item);
						buildStore.setEquipment(slot, item);
						buildStore.setCraftedSource(slot, craftedSrc);
						if (result.powders[i]?.length > 0)
							buildStore.setPowders(
								slot,
								result.powders[i] as { element: Element; tier: number }[]
							);
					} else {
						warnings.push(`Crafted ${slot} could not be reconstructed`);
					}
				} catch {
					warnings.push(`Crafted ${slot} failed to reconstruct`);
				}
			} else if (itemId !== null) {
				const item = dataStore.getItemById(itemId);
				if (item) {
					buildStore.setEquipment(slot, item);
					if (result.powders[i]?.length > 0)
						buildStore.setPowders(slot, result.powders[i] as { element: Element; tier: number }[]);
				} else {
					warnings.push(`${slot} item (ID ${itemId}) not found in current data`);
				}
			}
		}

		if (result.aspectIds?.some((a) => a !== null)) {
			const classAspectsData = dataStore.aspects.filter((a) => a.class === detectedClass);
			const idToName = new Map(classAspectsData.map((a) => [a.id, a.name]));
			const aspectNames = result.aspectIds.map((entry) =>
				entry ? (idToName.get(entry.id) ?? null) : null
			);
			const tiers = result.aspectIds.map((entry) => (entry ? entry.tier : 0));
			const missingAspects = result.aspectIds.filter(
				(entry) => entry && !idToName.has(entry.id)
			).length;
			if (missingAspects > 0)
				warnings.push(`${missingAspects} aspect(s) not found in current data`);
			buildStore.setAspects(aspectNames);
			buildStore.setAspectTiers(tiers);
		}

		if (result.tomeIds?.some((t) => t !== null)) {
			const idToTome = new Map(dataStore.tomes.map((t) => [t.id, t.name]));
			let missingTomes = 0;
			for (let i = 0; i < TOME_SLOT_KEYS.length; i++) {
				const tomeId = result.tomeIds[i];
				const tomeName = tomeId !== null ? (idToTome.get(tomeId) ?? null) : null;
				if (tomeId !== null && !tomeName) missingTomes++;
				buildStore.setTome(TOME_SLOT_KEYS[i], tomeName);
			}
			if (missingTomes > 0) warnings.push(`${missingTomes} tome(s) not found in current data`);
		}

		importWarnings = warnings;
		{
			const tomeSP = getTomeSkillBonuses(buildStore.tomes, dataStore.tomes);
			const guildSP = buildStore.guildTomeSkillPoints;
			buildStore.setSkillPoints(
				optimizeSkillPoints(buildStore.equipment, getMaxSkillPoints(result.level), {
					strength: guildSP.strength + tomeSP.strength,
					dexterity: guildSP.dexterity + tomeSP.dexterity,
					intelligence: guildSP.intelligence + tomeSP.intelligence,
					defense: guildSP.defense + tomeSP.defense,
					agility: guildSP.agility + tomeSP.agility
				})
			);
		}
		applyLinkName(weaponName);
	}

	// Initial URL decode — fires exactly once when data is ready.
	$effect(() => {
		if (!dataStore.isLoaded || hasDecodedGuard) return;
		hasDecodedGuard = true;
		const hash = window.location.hash.slice(1);
		if (hash && hash.length <= 4000) {
			const applyNameFromUrl = () => {
				const nameFromUrl = new URLSearchParams(window.location.search).get('name');
				if (nameFromUrl) {
					buildStore.setBuildName(nameFromUrl);
					buildStore.setCustomBuildName(nameFromUrl);
					const cleanUrl = new URL(window.location.href);
					cleanUrl.searchParams.delete('name');
					window.history.replaceState(null, '', cleanUrl.toString());
				}
			};
			if (hash.startsWith('ID:')) {
				const buildId = hash.substring(3);
				fetchPublishedBuildById(buildId).then((pb) => {
					if (pb?.hash) {
						window.history.replaceState(null, '', '#' + pb.hash);
						if (pb.hash.startsWith('WPB1:') || pb.hash.startsWith('WPB2:')) {
							decodeWPBHashAsync(pb.hash).then((r) => {
								if (r) {
									redirectIfNeeded(r.dataSource, pb.hash);
									applyWPBResult(r);
								}
								if (pb.name) {
									buildStore.setBuildName(pb.name);
									buildStore.setCustomBuildName(pb.name);
								}
								hasDecoded = true;
							});
						} else {
							const r = decodeWynnBuilderHash(pb.hash);
							if (r) {
								redirectIfNeeded(r.dataSource, pb.hash);
								applyWBResult(r);
							}
							if (pb.name) {
								buildStore.setBuildName(pb.name);
								buildStore.setCustomBuildName(pb.name);
							}
							hasDecoded = true;
						}
					} else {
						hasDecoded = true;
					}
				});
				return;
			}
			if (hash.startsWith('WPB1:') || hash.startsWith('WPB2:')) {
				decodeWPBHashAsync(hash).then((r) => {
					if (r) {
						redirectIfNeeded(r.dataSource, hash);
						applyWPBResult(r);
					}
					applyNameFromUrl();
					hasDecoded = true;
				});
				return;
			} else {
				const r = decodeWynnBuilderHash(hash);
				if (r) {
					redirectIfNeeded(r.dataSource, hash);
					applyWBResult(r);
				}
			}
			applyNameFromUrl();
		}
		hasDecoded = true;
	});

	// Subsequent navigation — user clicks a Recent build or pastes an external link.
	$effect(() => {
		const current = urlBuildHash;
		if (!dataStore.isLoaded || !hasDecoded) return;
		if (!current || current === autoSyncedHash) return;
		if (current === initialHash) return; // startup hash already decoded
		const scrollY = window.scrollY;
		const restoreScroll = () => requestAnimationFrame(() => window.scrollTo(0, scrollY));
		if (current.startsWith('WPB1:') || current.startsWith('WPB2:')) {
			decodeWPBHashAsync(current).then((r) => {
				if (r) {
					redirectIfNeeded(r.dataSource, current);
					applyWPBResult(r);
					restoreScroll();
				}
			});
			return;
		}
		const r = decodeWynnBuilderHash(current);
		if (r) {
			redirectIfNeeded(r.dataSource, current);
			applyWBResult(r);
			restoreScroll();
		}
		const nameFromUrl = new URLSearchParams(window.location.search).get('name');
		if (nameFromUrl) {
			buildStore.setBuildName(nameFromUrl);
			buildStore.setCustomBuildName(nameFromUrl);
		}
	});

	// Map crafted item type → equipment slot (ring fills ring1 first, then ring2)
	function crafterTypeToSlot(type: string): EquipmentSlot | null {
		switch (type) {
			case 'helmet':
				return 'helmet';
			case 'chestplate':
				return 'chestplate';
			case 'leggings':
				return 'leggings';
			case 'boots':
				return 'boots';
			case 'spear':
			case 'bow':
			case 'wand':
			case 'dagger':
			case 'relik':
				return 'weapon';
			case 'ring':
				return !buildStore.equipment.ring1 ? 'ring1' : 'ring2';
			case 'bracelet':
				return 'bracelet';
			case 'necklace':
				return 'necklace';
			default:
				return null;
		}
	}

	// Shared import logic — returns true if successfully imported (or async import started)
	function doImport(input: string): boolean {
		if (!input) return false;
		const scrollY = window.scrollY;
		const restoreScroll = () => requestAnimationFrame(() => window.scrollTo(0, scrollY));
		const fragment = input.includes('#') ? input.slice(input.indexOf('#') + 1) : input;
		if (fragment.startsWith('WPB1:') || fragment.startsWith('WPB2:')) {
			decodeWPBHashAsync(fragment).then((wpbResult) => {
				if (wpbResult) {
					redirectIfNeeded(wpbResult.dataSource, fragment);
					applyWPBResult(wpbResult);
					restoreScroll();
				}
			});
			return true;
		}
		const crafterUrlMatch = input.match(/crafter\/#([A-Za-z0-9+-]+)/);
		const crafterHash = crafterUrlMatch?.[1] ?? (input.startsWith('CR-') ? input : null);
		if (crafterHash) {
			const src = decodeCraftedWBHash(crafterHash);
			if (src) {
				const item = reconstructCraftedItem(src, dataStore.recipes, dataStore.ingredients);
				if (item) {
					buildStore.saveCraftedItem(item);
					const slot = crafterTypeToSlot(item.type);
					if (slot) {
						buildStore.setEquipment(slot, item);
						buildStore.setCraftedSource(slot, src);
					}
					restoreScroll();
					return true;
				}
			}
		}
		const extracted = extractWynnBuilderHash(input);
		if (extracted) {
			const result = decodeWynnBuilderHash(extracted.hash, extracted.isBeta);
			if (result) {
				redirectIfNeeded(result.dataSource, extracted.hash);
				applyWBResult(result);
				restoreScroll();
				return true;
			}
		}
		return false;
	}

	const isSaved = $derived(favoritesStore.hasBuild(wpbHash));
	const atLimit = $derived(favoritesStore.builds.length >= 200);

	function handleSave() {
		if (isSaved) {
			const found = favoritesStore.builds.find((b) => b.hash === wpbHash);
			if (found) favoritesStore.removeBuild(found.id, profileStore.userId);
		} else {
			if (atLimit) return;
			favoritesStore.addBuild(
				{
					name: buildStore.buildName,
					hash: wpbHash,
					classType: buildStore.classType,
					level: buildStore.level,
					dataSource
				},
				profileStore.userId
			);
		}
	}

	async function copyToClipboard(text: string) {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			const input = document.createElement('input');
			input.value = text;
			document.body.appendChild(input);
			input.select();
			document.execCommand('copy');
			document.body.removeChild(input);
		}
	}

	async function handleCopy() {
		const url = new URL(window.location.href);
		if (buildStore.buildName) url.searchParams.set('name', buildStore.buildName);
		await copyToClipboard(url.toString());
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	async function handleCopyLong() {
		const compressed = await compressWPBHash(wpbHash);
		const url = new URL(window.location.href);
		url.hash = '#' + compressed;
		if (buildStore.buildName) url.searchParams.set('name', buildStore.buildName);
		await copyToClipboard(url.toString());
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	function handleShareToggle() {
		if (!showShareMenu && shareBtnEl) {
			shareRect = shareBtnEl.getBoundingClientRect();
		}
		showShareMenu = !showShareMenu;
		showPublishForm = false;
		publishStatus = 'idle';
		publishError = null;
		showReset = false;
		showImport = false;
	}

	async function handlePublishSubmit() {
		if (!profileStore.userId) {
			publishError = 'Sign in to publish.';
			return;
		}
		isPublishing = true;
		publishError = null;
		try {
			await publishBuild(profileStore.userId, profileStore.username ?? 'Anonymous', {
				authorName: profileStore.username ?? 'Anonymous',
				name: buildStore.buildName,
				hash: wpbHash,
				classType: buildStore.classType,
				level: buildStore.level,
				tags: [],
				description: publishDesc.trim(),
				weaponName: buildStore.equipment.weapon
					? (buildStore.equipment.weapon.displayName ?? buildStore.equipment.weapon.name)
					: undefined
			});
			publishStatus = 'success';
			setTimeout(() => {
				showShareMenu = false;
				showPublishForm = false;
				publishStatus = 'idle';
				publishDesc = '';
			}, 2000);
		} catch (e) {
			publishError = e instanceof Error ? e.message : 'Failed to publish.';
		} finally {
			isPublishing = false;
		}
	}

	function handleResetToggle() {
		if (!showReset && resetBtnEl) {
			resetRect = resetBtnEl.getBoundingClientRect();
		}
		showReset = !showReset;
		showImport = false;
	}

	function handleExportWB() {
		const wbUrl =
			dataSource === 'legacy'
				? `https://wynnbuilder.github.io/builder/#${buildHash}`
				: `https://wynnbuilder-beta.github.io/builder/#${buildHash}`;
		window.open(wbUrl, '_blank', 'noopener,noreferrer');
	}

	// Click Import → try clipboard first; fall back to input panel
	async function handleImportClick() {
		try {
			const text = (await navigator.clipboard.readText()).trim();
			if (text && doImport(text)) {
				importStatus = 'success';
				setTimeout(() => (importStatus = 'idle'), 2000);
				return;
			}
			if (text) importUrl = text;
		} catch {
			/* Clipboard permission denied or unavailable — fall through */
		}
		if (!showImport && importBtnEl) {
			importRect = importBtnEl.getBoundingClientRect();
		}
		showImport = !showImport;
		showReset = false;
	}

	function handleImportSubmit() {
		const input = importUrl.trim();
		if (doImport(input)) {
			importStatus = 'success';
			importUrl = '';
			showImport = false;
			setTimeout(() => (importStatus = 'idle'), 2000);
		} else {
			importStatus = 'error';
			setTimeout(() => (importStatus = 'idle'), 2000);
		}
	}

	// Auto-dismiss import warnings after 8 seconds
	$effect(() => {
		if (importWarnings.length === 0) return;
		const t = setTimeout(() => (importWarnings = []), 8000);
		return () => clearTimeout(t);
	});
</script>

<div class="flex flex-wrap items-center gap-2">
	<!-- Import warnings banner -->
	{#if importWarnings.length > 0}
		<div
			use:portal
			class="panel-overlay fixed top-16 left-1/2 max-w-md -translate-x-1/2 cursor-pointer rounded-lg px-5 py-3 text-sm text-warning shadow-raised"
			style="z-index: var(--z-toast);"
			onclick={() => (importWarnings = [])}
			role="alert"
		>
			<div class="mb-1 font-medium">Build loaded with warnings:</div>
			{#each importWarnings as w, i (i)}
				<div class="text-xs text-warning/80">- {w}</div>
			{/each}
		</div>
	{/if}

	<!-- Star / Save to Library -->
	<button
		onclick={handleSave}
		disabled={!isSaved && atLimit}
		title={!isSaved && atLimit
			? 'Build limit reached (200/200)'
			: isSaved
				? 'Remove from Library'
				: 'Save to Library'}
		class="rounded-lg px-2.5 py-1.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none {!isSaved &&
		atLimit
			? 'cursor-not-allowed border border-border/50 text-text-muted/50 opacity-50'
			: isSaved
				? 'cursor-pointer border border-yellow-400/25 bg-yellow-400/10 text-yellow-400 hover:bg-yellow-400/20'
				: 'cursor-pointer border border-border text-text-muted hover:border-yellow-400/25 hover:bg-yellow-400/10 hover:text-yellow-400'}"
	>
		<div
			class="relative flex items-center justify-center transition-transform duration-200"
			style="transform: scale({isSaved ? 1.1 : 1});"
		>
			<svg
				width="14"
				height="14"
				viewBox="0 0 24 24"
				fill={isSaved ? 'currentColor' : 'none'}
				stroke="currentColor"
				stroke-width="1.5"
			>
				<polygon
					points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
				/>
			</svg>
		</div>
	</button>

	<!-- Reset button with confirm -->
	<button
		bind:this={resetBtnEl}
		onclick={handleResetToggle}
		class="cursor-pointer rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-error/25 hover:bg-error/10 hover:text-error focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none"
	>
		Reset
	</button>
	{#if showReset && resetRect}
		<div use:portal>
			<div
				class="fixed inset-0"
				style="z-index: var(--z-modal);"
				onclick={() => (showReset = false)}
				role="presentation"
			></div>
			<div
				class="panel-overlay w-52 rounded-lg border border-border p-3"
				style="position: fixed; top: {resetRect.bottom + 8}px; right: {window.innerWidth -
					resetRect.right}px; z-index: calc(var(--z-modal) + 1);"
			>
				<div class="mb-1 text-xs font-medium text-text-primary">Reset build?</div>
				<div class="mb-3 text-xs text-text-muted">
					All gear, skills, tomes, and aspects will be cleared.
				</div>
				<div class="flex gap-2">
					<button
						onclick={() => {
							buildStore.resetBuild();
							showReset = false;
						}}
						class="flex-1 cursor-pointer rounded-lg bg-error/20 px-3 py-1.5 text-xs font-medium text-error transition-colors hover:bg-error/30"
					>
						Reset
					</button>
					<button
						onclick={() => (showReset = false)}
						class="flex-1 cursor-pointer rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover"
					>
						Cancel
					</button>
				</div>
			</div>
		</div>
	{/if}

	<button
		bind:this={shareBtnEl}
		onclick={handleShareToggle}
		class="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none {copied ||
		publishStatus === 'success'
			? 'border border-success/30 bg-success/20 text-success'
			: showShareMenu
				? 'border border-accent/40 bg-accent/25 text-accent'
				: 'border border-accent/25 bg-accent/15 text-accent hover:bg-accent/25'}"
	>
		{#key copied ? 'copied' : publishStatus === 'success' ? 'published' : 'share'}
			<span class="inline-flex items-center gap-1.5" transition:fade={{ duration: 180 }}>
				{#if copied || publishStatus === 'success'}
					<svg
						width="11"
						height="11"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="3"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M5 13l4 4L19 7" />
					</svg>
				{/if}
				{copied ? 'Copied!' : publishStatus === 'success' ? 'Published!' : 'Share'}
			</span>
		{/key}
	</button>
	{#if showShareMenu && shareRect}
		<div use:portal>
			<div
				class="fixed inset-0 bg-black/30"
				style="z-index: var(--z-modal);"
				onclick={() => {
					showShareMenu = false;
					showPublishForm = false;
				}}
				role="presentation"
			></div>
			<div
				class="panel-overlay overflow-hidden rounded-lg border border-border"
				style="position: fixed; top: {shareRect.bottom + 8}px; right: {window.innerWidth -
					shareRect.right}px; z-index: calc(var(--z-modal) + 1); min-width: {showPublishForm
					? 260
					: 160}px;"
			>
				{#if !showPublishForm}
					<div class="py-1">
						<button
							type="button"
							onclick={(e) => {
								e.stopPropagation();
								handleCopy();
								showShareMenu = false;
							}}
							class="flex w-full cursor-pointer items-center gap-2 px-4 py-2 text-left text-xs text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
						>
							<svg
								width="12"
								height="12"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path
									d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
								/>
							</svg>
							Copy link
						</button>
						<button
							type="button"
							onclick={(e) => {
								e.stopPropagation();
								handleCopyLong();
								showShareMenu = false;
							}}
							class="flex w-full cursor-pointer items-center gap-2 px-4 py-2 text-left text-xs text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
						>
							<svg
								width="12"
								height="12"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path
									d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
								/>
							</svg>
							Copy long link
							<span class="ml-auto text-[10px] text-text-muted">embeds gear</span>
						</button>
						<button
							type="button"
							onclick={(e) => {
								e.stopPropagation();
								showPublishForm = true;
							}}
							class="flex w-full cursor-pointer items-center gap-2 px-4 py-2 text-left text-xs text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
						>
							<svg
								width="12"
								height="12"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle
									cx="18"
									cy="19"
									r="3"
								/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line
									x1="15.41"
									y1="6.51"
									x2="8.59"
									y2="10.49"
								/>
							</svg>
							Share publicly
						</button>
					</div>
				{:else}
					<div class="p-3" onclick={(e) => e.stopPropagation()} role="presentation">
						<div class="mb-2.5 text-xs font-medium text-text-primary">Share publicly</div>
						{#if !profileStore.isLoggedIn}
							<p class="text-xs text-text-muted">Sign in to publish builds to the community.</p>
						{:else}
							<textarea
								bind:value={publishDesc}
								placeholder="Description (optional)"
								rows="2"
								class="mb-2 w-full resize-none rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
							></textarea>
							{#if publishError}
								<p class="mb-2 text-[10px] text-error">{publishError}</p>
							{/if}
							<div class="flex gap-2">
								<button
									type="button"
									onclick={() => (showPublishForm = false)}
									class="flex-1 cursor-pointer rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-text-secondary transition-colors hover:bg-surface-hover"
								>
									Back
								</button>
								<button
									type="button"
									onclick={handlePublishSubmit}
									disabled={isPublishing}
									class="flex-1 cursor-pointer rounded-lg bg-accent/20 px-2.5 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/30 disabled:opacity-50"
								>
									{isPublishing ? 'Publishing…' : 'Publish'}
								</button>
							</div>
						{/if}
					</div>
				{/if}
			</div>
		</div>
	{/if}

	<button
		onclick={() => goto(`/compare?a=${encodeURIComponent(wpbHash)}`)}
		title="Compare with another build"
		class="cursor-pointer rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none"
	>
		Compare
	</button>

	<button
		onclick={handleExportWB}
		class="cursor-pointer rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none"
		title="Open in WynnBuilder"
	>
		WynnBuilder
	</button>

	<button
		bind:this={importBtnEl}
		onclick={handleImportClick}
		class="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none {importStatus ===
		'success'
			? 'border border-success/30 bg-success/20 text-success'
			: importStatus === 'error'
				? 'border border-error/30 bg-error/20 text-error'
				: 'border border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'}"
	>
		{importStatus === 'success' ? 'Imported!' : importStatus === 'error' ? 'Invalid' : 'Import'}
	</button>
	{#if showImport && importRect}
		<div use:portal>
			<div
				class="fixed inset-0"
				style="z-index: var(--z-modal);"
				onclick={() => (showImport = false)}
				role="presentation"
			></div>
			<div
				class="panel-overlay w-80 rounded-lg border border-border p-3"
				style="position: fixed; top: {importRect.bottom + 8}px; right: {window.innerWidth -
					importRect.right}px; z-index: calc(var(--z-modal) + 1);"
			>
				<div class="mb-2 text-xs text-text-muted">Paste WynnBuilder URL or hash</div>
				<div class="flex gap-2">
					<input
						type="text"
						bind:value={importUrl}
						oninput={() => (importStatus = 'idle')}
						onkeydown={(e) => {
							if (e.key === 'Enter') handleImportSubmit();
							if (e.key === 'Escape') showImport = false;
						}}
						placeholder="wynnbuilder.github.io/builder/#..."
						class="flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 font-mono text-xs text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
					/>
					<button
						onclick={handleImportSubmit}
						class="shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors {importStatus ===
						'success'
							? 'bg-success/20 text-success'
							: importStatus === 'error'
								? 'bg-error/20 text-error'
								: 'bg-accent/20 text-accent hover:bg-accent/30'}"
					>
						{importStatus === 'success' ? 'Done' : importStatus === 'error' ? 'Invalid' : 'Go'}
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>
