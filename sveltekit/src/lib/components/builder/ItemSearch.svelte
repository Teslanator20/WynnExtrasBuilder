<script lang="ts">
	import ItemTooltip, { type ItemCompareData } from './ItemTooltip.svelte';
	import { portal } from '$lib/actions/portal';
	import {
		buildStore,
		slotToItemType,
		classToWeaponType,
		type EquipmentSlot
	} from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import type { Item, ItemType, ClassType, SkillPoints } from '$lib/data/items';
	import { RARITY_COLORS, hexToRgb } from '$lib/theme/colors';
	import { decodeCraftedId, reconstructCraftedItem } from '$lib/calc/crafting';
	import { decodeCraftedWBHash } from '$lib/calc/encoding';
	import { isWynntilsEncoded, decodeWynntilsToItem } from '$lib/calc/wynntilsEncoding';
	import {
		mergeEquipmentStats,
		applyRadianceBoost,
		getTomeSkillBonuses,
		getTomeIdentifications
	} from '$lib/calc/stats';
	import {
		calculateMeleeDamage,
		calculateSpellDamage,
		calculateSpellCost,
		CLASS_SPELLS,
		getCraftedIngredientPowderPids
	} from '$lib/calc/damage';
	import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '$lib/calc/atreeEffects';
	import { getPowderSpecialDataForSource, getPowderSpecialPowerIndex } from '$lib/data/powders';
	import type { AbilityNode, AbilityNodeEffect } from '$lib/data/atree';
	import ItemIcon from '$lib/components/ui/ItemIcon.svelte';

	let {
		slot,
		onClose,
		currentItem
	}: {
		slot: EquipmentSlot;
		onClose: () => void;
		currentItem?: Item | null;
	} = $props();

	const source = getDataSource();

	const SKILL_LABELS: Record<string, string> = {
		strength: 'Str',
		dexterity: 'Dex',
		intelligence: 'Int',
		defense: 'Def',
		agility: 'Agi'
	};

	const WEAPON_TO_CLASS: Record<string, ClassType> = {
		spear: 'warrior',
		bow: 'archer',
		wand: 'mage',
		dagger: 'assassin',
		relik: 'shaman'
	};

	let query = $state('');
	let hoveredItem = $state<Item | null>(null);
	let hideTimer: ReturnType<typeof setTimeout> | null = null;
	let inputEl: HTMLInputElement | undefined;
	let containerEl: HTMLDivElement | undefined;
	let containerRect = $state<{ left: number; right: number; top: number } | null>(null);

	$effect(() => {
		return () => {
			if (hideTimer) clearTimeout(hideTimer);
		};
	});

	function showTooltip(item: Item) {
		if (hideTimer) {
			clearTimeout(hideTimer);
			hideTimer = null;
		}
		hoveredItem = item;
		if (containerEl) containerRect = containerEl.getBoundingClientRect();
	}
	function scheduleHide() {
		hideTimer = setTimeout(() => (hoveredItem = null), 80);
	}
	function cancelHide() {
		if (hideTimer) {
			clearTimeout(hideTimer);
			hideTimer = null;
		}
	}

	// Effective SP = manual + bonuses from all currently equipped items
	const effectiveSP = $derived.by((): SkillPoints => {
		const bonuses = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 };
		for (const equippedItem of Object.values(buildStore.equipment)) {
			if (!equippedItem) continue;
			for (const [skill, val] of Object.entries(equippedItem.skillBonuses)) {
				if (val) bonuses[skill as keyof SkillPoints] += val;
			}
		}
		return {
			strength: buildStore.skillPoints.strength + bonuses.strength,
			dexterity: buildStore.skillPoints.dexterity + bonuses.dexterity,
			intelligence: buildStore.skillPoints.intelligence + bonuses.intelligence,
			defense: buildStore.skillPoints.defense + bonuses.defense,
			agility: buildStore.skillPoints.agility + bonuses.agility
		};
	});

	function canEquip(item: Item): boolean {
		return Object.entries(item.skillReqs).every(
			([skill, req]) => !req || req < 0 || effectiveSP[skill as keyof SkillPoints] >= req
		);
	}

	// For weapon slot, show all weapon types (selecting a different class weapon auto-swaps class)
	const ALL_WEAPON_TYPES: ItemType[] = ['spear', 'bow', 'wand', 'dagger', 'relik'];
	const validTypes = $derived.by((): ItemType[] => {
		if (slot === 'weapon') return ALL_WEAPON_TYPES;
		const t = slotToItemType(slot);
		return Array.isArray(t) ? t : [t];
	});

	// Saved crafted items matching this slot's types — favorites first
	const matchedCraftedItems = $derived.by(() => {
		const q = query.toLowerCase().trim();
		const matched = buildStore.savedCraftedItems.filter(
			(item) => validTypes.includes(item.type) && (!q || item.name.toLowerCase().includes(q))
		);
		return matched.sort((a, b) => {
			const aFav = buildStore.favoritedCraftedItemNames.includes(a.name);
			const bFav = buildStore.favoritedCraftedItemNames.includes(b.name);
			if (aFav !== bFav) return aFav ? -1 : 1;
			return 0;
		});
	});

	const results = $derived.by(() => {
		let pool: Item[];
		if (query.trim() === '') {
			const allItems: Item[] = [];
			for (const t of validTypes) allItems.push(...dataStore.getItemsByType(t));
			pool = allItems.sort((a, b) => b.level - a.level).slice(0, 50);
		} else {
			const allResults: Item[] = [];
			for (const t of validTypes) allResults.push(...dataStore.searchItems(query, t));
			const seen = new Set<string>();
			pool = allResults
				.filter((item) => {
					if (seen.has(item.name)) return false;
					seen.add(item.name);
					return true;
				})
				.sort((a, b) => {
					const aStarts = a.name.toLowerCase().startsWith(query.toLowerCase());
					const bStarts = b.name.toLowerCase().startsWith(query.toLowerCase());
					if (aStarts !== bStarts) return aStarts ? -1 : 1;
					return b.level - a.level;
				})
				.slice(0, 100);
		}
		// Equippable items first, then current-class weapons first, unequippable at bottom
		const currentWeaponType = slot === 'weapon' ? classToWeaponType(buildStore.classType) : null;
		return pool.sort((a, b) => {
			const aOk = canEquip(a);
			const bOk = canEquip(b);
			if (aOk !== bOk) return aOk ? -1 : 1;
			if (currentWeaponType) {
				const aCur = a.type === currentWeaponType;
				const bCur = b.type === currentWeaponType;
				if (aCur !== bCur) return aCur ? -1 : 1;
			}
			return 0;
		});
	});

	// Build-level comparison for hovered item: compute EHP/damage deltas vs currently equipped item
	const hoveredBuildCompare = $derived.by((): ItemCompareData | null => {
		if (!hoveredItem) return null;

		const s = buildStore;
		const ds = dataStore;
		const classType = s.classType;

		const spellDefs = CLASS_SPELLS[classType] || [];

		const classKey = classType.charAt(0).toUpperCase() + classType.slice(1);
		const nodes = (ds.atreeData[classKey] || []) as AbilityNode[];
		const nodeById = new Map(nodes.map((n) => [n.id, n]));
		const activeNodes = s.activeAbilityNodes
			.map((id) => nodeById.get(id))
			.filter(Boolean) as AbilityNode[];

		const classAspects = ds.aspectsByClass?.get(classType.toLowerCase()) || [];
		const aspectByName = new Map(classAspects.map((a: { name: string }) => [a.name, a]));
		const aspectNodes: AbilityNode[] = [];
		s.aspects.forEach((name, slotIdx) => {
			if (!name) return;
			const aspect = aspectByName.get(name) as
				| {
						tiers: {
							description: string;
							abilities: {
								base_abil: number;
								properties: Record<string, unknown>;
								effects: unknown[];
							}[];
						}[];
				  }
				| undefined;
			if (!aspect) return;
			const tierIdx =
				s.aspectTiers[slotIdx] > 0
					? Math.min(aspect.tiers.length - 1, s.aspectTiers[slotIdx] - 1)
					: 0;
			const tier = aspect.tiers[tierIdx];
			if (!tier) return;
			tier.abilities.forEach((ab, abilIdx) => {
				aspectNodes.push({
					id: -(1000 + slotIdx * 100 + abilIdx),
					display_name: name,
					desc: tier.description,
					parents: [],
					dependencies: [],
					blockers: [],
					cost: 0,
					display: { row: 0, col: 0, icon: '' },
					properties: ab.properties,
					effects: ab.effects as AbilityNodeEffect[],
					base_abil: ab.base_abil
				});
			});
		});
		const allNodes = [...activeNodes, ...aspectNodes];

		const tomeIds = getTomeIdentifications(s.tomes, ds.tomes);
		const rawStatBonuses = computeNonToggleRawStatIdBonuses(allNodes);
		const tomeSPBonuses = getTomeSkillBonuses(s.tomes, ds.tomes);
		const totalTomeSP: SkillPoints = {
			strength: s.guildTomeSkillPoints.strength + tomeSPBonuses.strength,
			dexterity: s.guildTomeSkillPoints.dexterity + tomeSPBonuses.dexterity,
			intelligence: s.guildTomeSkillPoints.intelligence + tomeSPBonuses.intelligence,
			defense: s.guildTomeSkillPoints.defense + tomeSPBonuses.defense,
			agility: s.guildTomeSkillPoints.agility + tomeSPBonuses.agility
		};

		const baseForAtree = mergeEquipmentStats(
			s.equipment,
			s.powders,
			s.level,
			undefined,
			undefined,
			undefined,
			undefined,
			undefined,
			undefined,
			undefined,
			source
		);
		const preScaleForAtree: Record<string, number> = { ...baseForAtree.identifications };
		for (const [k, v] of Object.entries(tomeIds))
			preScaleForAtree[k] = (preScaleForAtree[k] ?? 0) + v;
		for (const [k, v] of Object.entries(rawStatBonuses))
			preScaleForAtree[k] = (preScaleForAtree[k] ?? 0) + v;
		applyRadianceBoost(preScaleForAtree, s.radianceEnabled, s.divineHonorEnabled);

		const {
			spells: atreeSpells,
			meleeSpell,
			extraIdentifications,
			damMult: atreeDamMult,
			defMult: atreeDefMult,
			healMult: atreeHealMult
		} = applyAtreeEffects(classType, allNodes, preScaleForAtree, s.atreeToggles, s.atreeSliders);

		const damMult: Record<string, number> = { ...atreeDamMult };
		if (s.emboldCryEnabled) damMult['Strength'] = (damMult['Strength'] ?? 0) + 8;
		if (s.vengefulSpiritEnabled || s.fortitudeEnabled) {
			damMult['Potion'] = Math.max(
				damMult['Potion'] ?? 0,
				s.vengefulSpiritEnabled ? 20 : 0,
				s.fortitudeEnabled ? 40 : 0
			);
		}
		if (s.eldritchCallEnabled)
			damMult['Vulnerability'] = Math.max(damMult['Vulnerability'] ?? 0, 15);
		const WEAPON_ELEM_IDX: Record<string, number> = { Courage: 3, Curse: 2, 'Wind Prison': 4 };
		const ELEMS = ['earth', 'thunder', 'water', 'fire', 'air'] as const;
		for (const [name, enabled] of Object.entries(s.powderSpecialToggles || {})) {
			if (!enabled) continue;
			const ei = WEAPON_ELEM_IDX[name];
			if (ei === undefined) continue;
			const sp = getPowderSpecialDataForSource(source)[ei];
			const boost = sp?.weaponEffects.find((e) => e.label === 'Damage Boost');
			if (!boost) continue;
			const wp = (s.powders.weapon || [])
				.filter((p) => p.element === ELEMS[ei])
				.map((p) => p.tier)
				.sort((a: number, b: number) => b - a);
			if (wp.length < 2) continue;
			const pi = getPowderSpecialPowerIndex(wp[0], wp[1], source);
			if (pi >= 0) damMult[name] = (damMult[name] ?? 0) + boost.values[pi];
		}
		const defMult: Record<string, number> = { ...atreeDefMult };
		if (s.warScreamEnabled) defMult['Potion'] = Math.max(defMult['Potion'] ?? 0, 20);
		if (s.emboldCryEnabled) defMult['Strength'] = (defMult['Strength'] ?? 0) + 5;

		const spells = atreeSpells.length > 0 ? atreeSpells : spellDefs;

		function computeBuildData(equip: Record<EquipmentSlot, Item | null>) {
			const w = equip.weapon;

			const baseS = mergeEquipmentStats(
				equip,
				s.powders,
				s.level,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				source
			);
			const effSP: SkillPoints = {
				strength: s.skillPoints.strength + baseS.skillBonuses.strength + totalTomeSP.strength,
				dexterity: s.skillPoints.dexterity + baseS.skillBonuses.dexterity + totalTomeSP.dexterity,
				intelligence:
					s.skillPoints.intelligence + baseS.skillBonuses.intelligence + totalTomeSP.intelligence,
				defense: s.skillPoints.defense + baseS.skillBonuses.defense + totalTomeSP.defense,
				agility: s.skillPoints.agility + baseS.skillBonuses.agility + totalTomeSP.agility
			};

			const preScale: Record<string, number> = { ...baseS.identifications };
			for (const [k, v] of Object.entries(tomeIds)) preScale[k] = (preScale[k] ?? 0) + v;
			for (const [k, v] of Object.entries(rawStatBonuses)) preScale[k] = (preScale[k] ?? 0) + v;
			applyRadianceBoost(preScale, s.radianceEnabled, s.divineHonorEnabled);
			const mergedIds: Record<string, number> = { ...preScale };
			for (const [k, v] of Object.entries(extraIdentifications))
				mergedIds[k] = (mergedIds[k] || 0) + v;
			const ELEM_DAM: Record<string, string> = {
				earth: 'earthDamage',
				thunder: 'thunderDamage',
				water: 'waterDamage',
				fire: 'fireDamage',
				air: 'airDamage'
			};
			for (const [elem, val] of Object.entries(s.armorPowderBoosts || {})) {
				if (!val) continue;
				const n = ELEM_DAM[elem];
				if (n) mergedIds[n] = (mergedIds[n] || 0) + val;
			}

			const healMult: Record<string, number> = { ...atreeHealMult };
			const healPct = mergedIds['healingBonus'] || 0;
			if (healPct) healMult['item'] = (healMult['item'] ?? 0) + healPct;

			const fullStats = mergeEquipmentStats(
				equip,
				s.powders,
				s.level,
				effSP,
				w?.type,
				defMult,
				ds.sets || [],
				s.radianceEnabled,
				s.divineHonorEnabled,
				tomeIds,
				source
			);

			if (!w)
				return {
					fullStats,
					meleeDmg: null,
					spellDmgs: null as null,
					spellCosts: null as null,
					mergedIds
				};

			const wpPowders = s.powders.weapon || [];
			const ingredPowders = getCraftedIngredientPowderPids(w);
			const meleeDmg = calculateMeleeDamage(
				w,
				effSP,
				mergedIds,
				wpPowders,
				damMult,
				ingredPowders,
				meleeSpell ?? undefined,
				source
			);
			const spellDmgs = spells.map((sp) =>
				calculateSpellDamage(
					sp,
					w,
					effSP,
					mergedIds,
					wpPowders,
					damMult,
					fullStats.health,
					healMult,
					ingredPowders,
					source
				)
			);
			const spellCosts = spells.map((sp) =>
				calculateSpellCost(sp.base_spell, classType, effSP, mergedIds, sp.manaCost || undefined)
			);
			return { fullStats, meleeDmg, spellDmgs, spellCosts, mergedIds };
		}

		const candEquip: Record<EquipmentSlot, Item | null> = { ...s.equipment };
		candEquip[slot] = hoveredItem;
		const currEquip: Record<EquipmentSlot, Item | null> = { ...s.equipment };

		const cand = computeBuildData(candEquip);
		const curr = computeBuildData(currEquip);

		const ehpDelta = cand.fullStats.ehp - curr.fullStats.ehp;
		const manaRegenDelta = (cand.mergedIds['manaRegen'] ?? 0) - (curr.mergedIds['manaRegen'] ?? 0);
		const manaStealDelta = (cand.mergedIds['manaSteal'] ?? 0) - (curr.mergedIds['manaSteal'] ?? 0);

		const spellEntries = spells.map((sp, i) => {
			const candDmg = cand.spellDmgs?.[i];
			const currDmg = curr.spellDmgs?.[i];
			const candVal = candDmg
				? candDmg.type === 'heal'
					? candDmg.healAmount
					: candDmg.averageDamage
				: 0;
			const currVal = currDmg
				? currDmg.type === 'heal'
					? currDmg.healAmount
					: currDmg.averageDamage
				: 0;
			const delta = Math.round(candVal - currVal);
			const isHeal = candDmg?.type === 'heal' || sp.parts.some((p) => p.type === 'heal');
			const costCand = cand.spellCosts?.[i] ?? 0;
			const costDelta = (cand.spellCosts?.[i] ?? 0) - (curr.spellCosts?.[i] ?? 0);
			return { name: sp.name, costCand, costDelta, avgDmgDelta: delta, isHeal };
		});

		return { ehpDelta, manaRegenDelta, manaStealDelta, spells: spellEntries };
	});

	$effect(() => {
		const timer = setTimeout(() => inputEl?.focus(), 50);
		return () => clearTimeout(timer);
	});

	$effect(() => {
		function handleClickOutside(e: MouseEvent) {
			if (containerEl && !containerEl.contains(e.target as Node)) onClose();
		}
		document.addEventListener('mousedown', handleClickOutside);
		return () => document.removeEventListener('mousedown', handleClickOutside);
	});

	$effect(() => {
		function handleKeyDown(e: KeyboardEvent) {
			if (e.key === 'Escape') onClose();
		}
		document.addEventListener('keydown', handleKeyDown);
		return () => document.removeEventListener('keydown', handleKeyDown);
	});

	function handleSelect(item: Item) {
		if (slot === 'weapon' && item.type in WEAPON_TO_CLASS) {
			const weaponClass = WEAPON_TO_CLASS[item.type];
			if (weaponClass !== buildStore.classType) buildStore.setClass(weaponClass);
		}
		buildStore.setEquipment(slot, item);
		onClose();
	}

	function getSkillReqText(item: Item): string {
		const reqs: string[] = [];
		for (const [skill, val] of Object.entries(item.skillReqs)) {
			if (val && val > 0) reqs.push(`${SKILL_LABELS[skill] || skill} ${val}`);
		}
		return reqs.join(' · ');
	}

	function handleQueryInput(v: string) {
		// If user pastes a crafted item ID, decode and equip it immediately
		if (v.startsWith('crafted:')) {
			const decoded = decodeCraftedId(v);
			if (decoded && validTypes.includes(decoded.type)) {
				const scrollY = window.scrollY;
				buildStore.saveCraftedItem(decoded);
				handleSelect(decoded);
				requestAnimationFrame(() => window.scrollTo(0, scrollY));
				return;
			}
		}
		// If user pastes a Wynntils SPUA-encoded item, decode and equip
		if (isWynntilsEncoded(v)) {
			const item = decodeWynntilsToItem(v);
			if (item && validTypes.includes(item.type)) {
				const scrollY = window.scrollY;
				buildStore.saveCraftedItem(item);
				handleSelect(item);
				requestAnimationFrame(() => window.scrollTo(0, scrollY));
				return;
			}
		}
		// If user pastes a WynnBuilder CR- hash, reconstruct and equip
		if (v.startsWith('CR-')) {
			const srcData = decodeCraftedWBHash(v);
			if (srcData) {
				const item = reconstructCraftedItem(srcData, dataStore.recipes, dataStore.ingredients);
				if (item && validTypes.includes(item.type)) {
					const scrollY = window.scrollY;
					buildStore.saveCraftedItem(item);
					handleSelect(item);
					buildStore.setCraftedSource(slot, srcData);
					requestAnimationFrame(() => window.scrollTo(0, scrollY));
					return;
				}
			}
		}
		query = v;
	}

	const tooltipStyle = $derived.by(() => {
		if (!containerRect) return '';
		const tooltipW = 280;
		const rawLeft = containerRect.right + 8;
		const left = Math.max(0, Math.min(rawLeft, window.innerWidth - tooltipW - 8));
		const top = Math.max(0, Math.min(containerRect.top, window.innerHeight - 320));
		return `position: fixed; left: ${left}px; top: ${top}px; z-index: var(--z-tooltip);`;
	});
</script>

<div
	bind:this={containerEl}
	class="overflow-hidden rounded-xl border border-border bg-bg-deep shadow-2xl"
	style="min-width: 280px;"
>
	<div class="p-2">
		<input
			bind:this={inputEl}
			type="text"
			value={query}
			oninput={(e) => handleQueryInput(e.currentTarget.value)}
			placeholder="Search items, paste crafted ID or CR-hash..."
			class="w-full rounded-lg border border-border bg-surface px-4 py-2.5 text-sm text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
			onkeydown={(e) => {
				if (e.key === 'Enter') {
					const first = matchedCraftedItems[0] ?? results[0];
					if (first) handleSelect(first);
				}
			}}
		/>
	</div>

	<div class="max-h-[400px] overflow-y-auto border-t border-border">
		{#if matchedCraftedItems.length > 0}
			<div
				class="border-b border-border bg-accent/5 px-3 py-1 text-[10px] tracking-wider text-text-muted uppercase"
			>
				Saved Crafted
			</div>
			{#each matchedCraftedItems as item (item.name)}
				{@const reqText = getSkillReqText(item)}
				{@const equippable = canEquip(item)}
				{@const isFav = buildStore.favoritedCraftedItemNames.includes(item.name)}
				<div
					class="rarity-hover-row flex items-center {!equippable ? 'opacity-55' : ''}"
					style="--rarity-rgb: {hexToRgb(RARITY_COLORS[item.rarity])};"
				>
					<button
						type="button"
						class="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-3 py-2 text-left"
						onclick={() => handleSelect(item)}
					>
						<span
							class="w-[3px] shrink-0 self-stretch rounded-full"
							style="background-color: {RARITY_COLORS[item.rarity]};"
						></span>
						<ItemIcon {item} class="h-4 w-4 shrink-0 rounded-sm" alt="" />
						<div class="min-w-0 flex-1">
							<div
								class="truncate text-sm font-medium"
								style="color: {RARITY_COLORS[item.rarity]};"
							>
								{item.name}
							</div>
							<div class="flex items-center gap-2 text-xs">
								<span class="text-text-muted">Lv. {item.level}</span>
								<span class="text-text-dim opacity-50">|</span>
								<span class="text-accent/70">crafted</span>
								{#if reqText}
									<span class="text-text-dim opacity-50">|</span>
									<span class={equippable ? 'text-text-muted' : 'text-red-400'}>{reqText}</span>
								{/if}
							</div>
						</div>
						{#if !equippable}
							<svg
								width="12"
								height="12"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								class="shrink-0 text-red-400"
								><path
									d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
								/><line x1="12" y1="9" x2="12" y2="13" /><line
									x1="12"
									y1="17"
									x2="12.01"
									y2="17"
								/></svg
							>
						{/if}
					</button>
					<button
						type="button"
						onclick={(e) => {
							e.stopPropagation();
							buildStore.toggleFavoriteCraftedItem(item.name);
						}}
						class="shrink-0 cursor-pointer px-2 py-2 text-sm transition-colors"
						title={isFav ? 'Unfavorite' : 'Favorite'}
						style="color: {isFav ? '#FFAA00' : 'var(--color-text-dim)'};"
					>
						<svg
							width="13"
							height="13"
							viewBox="0 0 24 24"
							fill={isFav ? 'currentColor' : 'none'}
							stroke="currentColor"
							stroke-width="1.5"
						>
							<polygon
								points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
							/>
						</svg>
					</button>
				</div>
			{/each}
			{#if results.length > 0}
				<div class="border-t border-border"></div>
			{/if}
		{/if}
		{#if results.length === 0 && matchedCraftedItems.length === 0}
			<div class="px-4 py-6 text-center text-sm text-text-muted">
				{query ? `No items match "${query}"` : 'No items found'}
			</div>
		{:else}
			{#each results as item (item.name)}
				{@const reqText = getSkillReqText(item)}
				{@const equippable = canEquip(item)}
				<button
					type="button"
					class="rarity-hover-row flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left {!equippable
						? 'opacity-55'
						: ''}"
					style="--rarity-rgb: {hexToRgb(RARITY_COLORS[item.rarity])};"
					onclick={() => handleSelect(item)}
					onmouseenter={() => showTooltip(item)}
					onmouseleave={scheduleHide}
				>
					<span
						class="w-[3px] shrink-0 self-stretch rounded-full"
						style="background-color: {RARITY_COLORS[item.rarity]};"
					></span>
					<ItemIcon {item} class="h-4 w-4 shrink-0 rounded-sm" alt="" />
					<div class="min-w-0 flex-1">
						<div class="truncate text-sm font-medium" style="color: {RARITY_COLORS[item.rarity]};">
							{item.displayName || item.name}
						</div>
						<div class="flex items-center gap-2 text-xs">
							<span class="text-text-muted">Lv. {item.level}</span>
							<span class="text-text-dim opacity-50">|</span>
							<span class="text-text-muted capitalize">{item.type}</span>
							{#if reqText}
								<span class="text-text-dim opacity-50">|</span>
								<span class={equippable ? 'text-text-muted' : 'text-red-400'}>{reqText}</span>
							{/if}
						</div>
					</div>
					{#if !equippable}
						<svg
							width="12"
							height="12"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							class="shrink-0 text-red-400"
							><path
								d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
							/><line x1="12" y1="9" x2="12" y2="13" /><line
								x1="12"
								y1="17"
								x2="12.01"
								y2="17"
							/></svg
						>
					{/if}
				</button>
			{/each}
		{/if}
	</div>
</div>

{#if hoveredItem}
	<div
		use:portal
		style={tooltipStyle}
		onmouseenter={cancelHide}
		onmouseleave={() => (hoveredItem = null)}
		role="presentation"
	>
		<ItemTooltip
			item={hoveredItem}
			compareWith={currentItem ?? undefined}
			buildCompare={hoveredBuildCompare ?? undefined}
		/>
	</div>
{/if}
