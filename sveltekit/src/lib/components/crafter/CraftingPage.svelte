<script lang="ts">
	import { fly } from 'svelte/transition';
	import { page } from '$app/stores';
	import { replaceState } from '$app/navigation';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { favoritesStore } from '$lib/stores/favoritesStore.svelte';
	import { profileStore } from '$lib/stores/profileStore.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import { craftedItemName } from '$lib/calc/crafting';
	import type { AttackSpeedCraft } from '$lib/calc/crafting';
	import { encodeCraftedWBHash, decodeCraftedWBHash } from '$lib/calc/encoding';
	import type { CraftingSlot } from '$lib/calc/crafting';
	import type { CraftingRecipe, CraftingIngredient } from '$lib/data/crafting';
	import { SKILL_LABELS } from '$lib/data/crafting';
	import type { ReverseSearchResult } from '$lib/calc/craftReverse';
	import RecipePicker from './RecipePicker.svelte';
	import IngredientSlotCard from './IngredientSlotCard.svelte';
	import CraftResultPanel from './CraftResultPanel.svelte';
	import ReverseSearchPanel from './ReverseSearchPanel.svelte';
	import { TIER_COLORS, TIER_LABELS, TIER_NAMES, MAT_TIER_COLORS } from './craftShared';

	const CRAFTER_LAST_KEY = 'wynnextras-crafter-last-hash';
	const ATK_SPD_OPTIONS: AttackSpeedCraft[] = ['SLOW', 'NORMAL', 'FAST'];
	const WEAPON_TYPES = new Set(['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK']);
	const SLOT_COUNT = 6;

	const isLoading = $derived(dataStore.isLoading && !dataStore.isLoaded);
	const recipes = $derived(dataStore.recipes);
	const ingredients = $derived(dataStore.ingredients);

	let selectedRecipe = $state<CraftingRecipe | null>(null);
	let slots = $state<CraftingSlot[]>(
		Array(SLOT_COUNT)
			.fill(null)
			.map(() => ({ ingredient: null }))
	);
	let craftMinLevel = $state(103);
	let craftMaxLevel = $state(105);
	let materialTiers = $state<[number, number]>([3, 3]);
	let speedMode = $state(false);
	let attackSpeed = $state<AttackSpeedCraft>('NORMAL');
	let itemName = $state('Crafted Item');
	let professionLevel = $state(1);
	let recentIngredientIds = $state<number[]>([]);
	let importCROpen = $state(false);
	let importCRInput = $state('');
	let importCRError = $state<string | null>(null);

	const levelRangeOptions = $derived.by(() => {
		const pairs = new Set<string>();
		recipes.forEach((r) => pairs.add(`${r.level.minimum}-${r.level.maximum}`));
		return Array.from(pairs).sort((a, b) => parseInt(b) - parseInt(a));
	});

	function applyImportedCraftHash(importHash: string) {
		if (!importHash || recipes.length === 0 || ingredients.length === 0) return;
		const srcData = decodeCraftedWBHash(importHash);
		if (!srcData) return;
		const recipe = recipes.find((r) => r.id === srcData.recipeId);
		if (!recipe) return;

		const newSlots: CraftingSlot[] = srcData.ingredientIds.map((id) => ({
			ingredient: id === 4000 ? null : (ingredients.find((i) => i.id === id) ?? null)
		}));

		selectedRecipe = recipe;
		slots = newSlots;
		materialTiers = srcData.materialTiers;
		attackSpeed = ATK_SPD_OPTIONS[srcData.attackSpeedIndex] ?? 'NORMAL';
		craftMinLevel = recipe.level.minimum;
		craftMaxLevel = recipe.level.maximum;

		const savedName = favoritesStore.recipes.find((r) => r.crHash === importHash)?.name;
		itemName = savedName || craftedItemName(recipe);

		const url = new URL($page.url);
		url.searchParams.delete('import');
		replaceState(url, {});
	}

	let initialImportDone = false;
	$effect(() => {
		const importHash = $page.url.searchParams.get('import');
		if (importHash) {
			queueMicrotask(() => applyImportedCraftHash(importHash));
			return;
		}
		if (initialImportDone) return;
		const fragment = window.location.hash.slice(1);
		const fromFragment = fragment.startsWith('CR-')
			? fragment
			: fragment.length >= 17
				? fragment
				: null;
		const fromStorage = fromFragment ? null : localStorage.getItem(CRAFTER_LAST_KEY);
		const hash = fromFragment ?? fromStorage;
		if (!hash) {
			initialImportDone = true;
			return;
		}
		if (recipes.length === 0 || ingredients.length === 0) return;
		initialImportDone = true;
		queueMicrotask(() => applyImportedCraftHash(hash));
	});

	function handleRecipeSelect(recipe: CraftingRecipe) {
		selectedRecipe = recipe;
		slots = Array(SLOT_COUNT)
			.fill(null)
			.map(() => ({ ingredient: null }));
		materialTiers = [1, 1];
		attackSpeed = 'NORMAL';
		itemName = craftedItemName(recipe);
	}

	function handleIngredientSelect(slotIdx: number, ing: CraftingIngredient) {
		slots = slots.map((s, i) => (i === slotIdx ? { ingredient: ing } : s));
		recentIngredientIds = [ing.id, ...recentIngredientIds.filter((id) => id !== ing.id)].slice(
			0,
			20
		);
	}

	function handleIngredientClear(slotIdx: number) {
		slots = slots.map((s, i) => (i === slotIdx ? { ingredient: null } : s));
	}

	function handleLevelChange(min: number, max: number) {
		craftMinLevel = min;
		craftMaxLevel = max;
		if (selectedRecipe) {
			const matching = recipes.find(
				(r) => r.type === selectedRecipe!.type && r.level.minimum >= min && r.level.maximum <= max
			);
			if (!matching) {
				selectedRecipe = null;
				materialTiers = [1, 1];
			} else if (matching.id !== selectedRecipe.id) {
				selectedRecipe = matching;
				materialTiers = [1, 1];
				itemName = craftedItemName(matching);
			}
		}
	}

	const effectivenessPerSlot = $derived.by(() => {
		const eff: number[][] = [
			[100, 100],
			[100, 100],
			[100, 100]
		];
		for (let n = 0; n < 6; n++) {
			const ing = slots[n]?.ingredient;
			if (!ing) continue;
			const i = Math.floor(n / 2);
			const j = n % 2;
			const { above, under, left, right, touching, notTouching } = ing.posMods;
			if (above !== 0) {
				for (let k = i - 1; k > -1; k--) eff[k][j] += above;
			}
			if (under !== 0) {
				for (let k = i + 1; k < 3; k++) eff[k][j] += under;
			}
			if (left !== 0 && j === 1) eff[i][0] += left;
			if (right !== 0 && j === 0) eff[i][1] += right;
			if (touching !== 0) {
				for (let k = 0; k < 3; k++)
					for (let l = 0; l < 2; l++) {
						if (
							(Math.abs(k - i) === 1 && Math.abs(l - j) === 0) ||
							(Math.abs(k - i) === 0 && Math.abs(l - j) === 1)
						)
							eff[k][l] += touching;
					}
			}
			if (notTouching !== 0) {
				for (let k = 0; k < 3; k++)
					for (let l = 0; l < 2; l++) {
						if (Math.abs(k - i) > 1 || (Math.abs(k - i) === 1 && Math.abs(l - j) === 1))
							eff[k][l] += notTouching;
					}
			}
		}
		return [eff[0][0], eff[0][1], eff[1][0], eff[1][1], eff[2][0], eff[2][1]];
	});

	function buildCraftSourceData() {
		if (!selectedRecipe) return undefined;
		return {
			ingredientIds: slots.map((s) => s.ingredient?.id ?? 4000),
			recipeId: selectedRecipe.id,
			materialTiers,
			attackSpeedIndex: Math.max(0, ATK_SPD_OPTIONS.indexOf(attackSpeed))
		};
	}

	const currentCRHash = $derived.by(() => {
		if (!selectedRecipe) return null;
		if (slots.some((s) => !s.ingredient)) return null;
		return encodeCraftedWBHash({
			ingredientIds: slots.map((s) => s.ingredient!.id),
			recipeId: selectedRecipe.id,
			materialTiers,
			attackSpeedIndex: Math.max(0, ATK_SPD_OPTIONS.indexOf(attackSpeed))
		});
	});

	const shareableCRHash = $derived.by(() => {
		if (!selectedRecipe) return null;
		return encodeCraftedWBHash({
			ingredientIds: slots.map((s) => s.ingredient?.id ?? 4000),
			recipeId: selectedRecipe.id,
			materialTiers,
			attackSpeedIndex: Math.max(0, ATK_SPD_OPTIONS.indexOf(attackSpeed))
		});
	});

	$effect(() => {
		const next = shareableCRHash ?? '';
		const current = window.location.hash.slice(1);
		if (current !== next) {
			const base = window.location.pathname + window.location.search;
			window.history.replaceState(null, '', next ? `${base}#${next}` : base);
		}
		try {
			if (next) localStorage.setItem(CRAFTER_LAST_KEY, next);
			else localStorage.removeItem(CRAFTER_LAST_KEY);
		} catch {
			/* storage unavailable — non-fatal */
		}
	});

	function handleImportCR() {
		const raw = importCRInput.trim();
		if (!raw) return;
		importCRError = null;
		const urlMatch = raw.match(/crafter\/#([A-Za-z0-9+\-_]+)/);
		const hash = urlMatch ? urlMatch[1] : raw;
		const srcData = decodeCraftedWBHash(hash);
		if (!srcData) {
			importCRError = 'Invalid CR hash';
			return;
		}
		const recipe = recipes.find((r) => r.id === srcData.recipeId);
		if (!recipe) {
			importCRError = 'Recipe not found in database';
			return;
		}
		const newSlots: CraftingSlot[] = srcData.ingredientIds.map((id) => ({
			ingredient: id === 4000 ? null : (ingredients.find((i) => i.id === id) ?? null)
		}));
		selectedRecipe = recipe;
		slots = newSlots;
		materialTiers = srcData.materialTiers;
		attackSpeed = ATK_SPD_OPTIONS[srcData.attackSpeedIndex] ?? 'NORMAL';
		craftMinLevel = recipe.level.minimum;
		craftMaxLevel = recipe.level.maximum;
		importCRInput = '';
		importCROpen = false;
	}

	const isRecipeFavorited = $derived(
		currentCRHash ? favoritesStore.recipes.some((r) => r.crHash === currentCRHash) : false
	);

	function handleFavoriteRecipe() {
		if (!selectedRecipe || !currentCRHash) return;
		favoritesStore.toggleRecipe(
			{
				recipeId: selectedRecipe.id,
				name: itemName.trim() || selectedRecipe.name,
				skill: selectedRecipe.skill,
				type: selectedRecipe.type,
				crHash: currentCRHash
			},
			profileStore.userId
		);
	}

	async function handleCopyCRHash(): Promise<void> {
		const srcData = buildCraftSourceData();
		if (!srcData) return;
		const hash = encodeCraftedWBHash(srcData);
		try {
			await navigator.clipboard.writeText(hash);
		} catch {
			const input = document.createElement('input');
			input.value = hash;
			document.body.appendChild(input);
			input.select();
			document.execCommand('copy');
			document.body.removeChild(input);
		}
	}

	async function handleCopyCraftLink(): Promise<void> {
		const srcData = buildCraftSourceData();
		if (!srcData) return;
		const hash = encodeCraftedWBHash(srcData);
		const base = `${window.location.origin}/crafter/#${hash}`;
		try {
			await navigator.clipboard.writeText(base);
		} catch {
			const input = document.createElement('input');
			input.value = base;
			document.body.appendChild(input);
			input.select();
			document.execCommand('copy');
			document.body.removeChild(input);
		}
	}

	const isWeaponRecipe = $derived(selectedRecipe ? WEAPON_TYPES.has(selectedRecipe.type) : false);
</script>

{#if isLoading}
	<div class="flex min-h-[60vh] items-center justify-center">
		<div class="text-center">
			<div
				class="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent"
			></div>
			<p class="text-sm text-text-muted">Loading crafting data...</p>
		</div>
	</div>
{:else}
	<div class="mx-auto max-w-7xl px-4 py-8 pb-[50vh]">
		<div
			in:fly={{ y: 20, duration: 450 }}
			class="mb-6 flex flex-wrap items-start justify-between gap-4"
		>
			<div>
				<h1 class="mb-1 text-2xl font-bold text-white">Crafting Simulator</h1>
				<p class="text-sm text-text-muted">
					Select a recipe, material tiers, and up to 6 ingredients to preview the crafted item's
					stats.
				</p>
			</div>
			<div class="flex shrink-0 items-center gap-2">
				{#if importCROpen}
					<input
						type="text"
						bind:value={importCRInput}
						oninput={() => (importCRError = null)}
						onkeydown={(e) => {
							if (e.key === 'Enter') handleImportCR();
							if (e.key === 'Escape') {
								importCROpen = false;
								importCRError = null;
							}
						}}
						placeholder="Paste CR- hash or WynnBuilder URL..."
						class="w-72 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-primary placeholder-text-muted outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
					/>
					<button
						onclick={handleImportCR}
						disabled={!importCRInput.trim()}
						class="cursor-pointer rounded-lg border border-accent/30 bg-accent/20 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/30 disabled:cursor-not-allowed disabled:opacity-40"
					>
						Import
					</button>
					<button
						onclick={() => {
							importCROpen = false;
							importCRError = null;
						}}
						class="cursor-pointer px-1 text-text-muted transition-colors hover:text-text-primary"
					>
						<svg
							width="14"
							height="14"
							viewBox="0 0 14 14"
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linecap="round"
						>
							<line x1="3" y1="3" x2="11" y2="11" /><line x1="11" y1="3" x2="3" y2="11" />
						</svg>
					</button>
					{#if importCRError}
						<span class="text-xs text-red-400">{importCRError}</span>
					{/if}
				{:else}
					<button
						onclick={() => (importCROpen = true)}
						class="cursor-pointer rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:border-accent/30 hover:text-text-primary"
					>
						Import CR
					</button>
				{/if}
			</div>
		</div>

		<div
			in:fly={{ y: 16, duration: 400, delay: 120 }}
			class="grid grid-cols-1 gap-6 lg:grid-cols-12"
		>
			<div class="lg:col-span-4">
				<RecipePicker
					{recipes}
					selected={selectedRecipe}
					onSelect={handleRecipeSelect}
					minLevel={craftMinLevel}
					maxLevel={craftMaxLevel}
				/>
			</div>

			<div class="flex flex-col gap-4 lg:col-span-4">
				<Panel padding="sm">
					<div class="mb-2.5 flex items-center justify-between">
						<h3 class="text-sm font-medium text-text-secondary">Ingredients</h3>
						{#if selectedRecipe}
							<span class="text-[10px] text-text-muted">{SKILL_LABELS[selectedRecipe.skill]}</span>
						{/if}
					</div>
					{#if !selectedRecipe}
						<div class="py-4 text-center">
							<p class="mb-2 text-xs text-text-muted">Select a recipe first.</p>
							<p class="text-xs text-text-dim">
								Click <a href="/atlas" class="text-accent hover:underline">here</a> to search for ingredients
							</p>
						</div>
					{:else}
						<div class="grid grid-cols-2 gap-1.5">
							{#each slots as slot, i (i)}
								<IngredientSlotCard
									slotIdx={i}
									ingredient={slot.ingredient}
									recipeSkill={selectedRecipe.skill}
									effectiveness={effectivenessPerSlot[i]}
									recentIds={recentIngredientIds}
									onSelect={handleIngredientSelect}
									onClear={handleIngredientClear}
								/>
							{/each}
						</div>
						<div class="mt-2.5 border-t border-white/[0.06] pt-2">
							<div class="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-text-muted">
								{#each TIER_NAMES as name, i (name)}
									<span class="flex items-center gap-1">
										<span class="font-bold" style="color: {TIER_COLORS[i]};"
											>[{TIER_LABELS[i]}]</span
										>
										{name}
									</span>
								{/each}
							</div>
						</div>
					{/if}
				</Panel>

				{#if selectedRecipe}
					<Panel padding="sm">
						<div class="mb-2.5 flex items-center justify-between">
							<h3 class="text-sm font-medium text-text-secondary">Material Tiers</h3>
							<label class="flex cursor-pointer items-center gap-1.5 select-none">
								<input
									type="checkbox"
									bind:checked={speedMode}
									class="h-3 w-3 cursor-pointer accent-teal-400"
								/>
								<span class="text-[10px] text-text-muted">Speed</span>
							</label>
						</div>
						<div class="flex flex-col gap-2">
							{#each selectedRecipe.materials as mat, idx (idx)}
								<div class="flex items-center gap-2">
									<span class="flex-1 truncate text-[10px] text-text-muted" title={mat.item}>
										&times;{speedMode ? Math.ceil(mat.amount / 2) : mat.amount}
										{mat.item}
									</span>
									<div class="flex gap-1">
										{#each [1, 2, 3] as tier (tier)}
											<button
												onclick={() => {
													const next: [number, number] = [...materialTiers] as [number, number];
													next[idx] = tier;
													materialTiers = next;
												}}
												class="h-6 w-7 cursor-pointer rounded border text-[10px] font-bold transition-colors {materialTiers[
													idx
												] === tier
													? 'border-current opacity-100'
													: 'border-white/10 text-text-muted opacity-60 hover:opacity-80'}"
												style={materialTiers[idx] === tier
													? `color: ${MAT_TIER_COLORS[tier - 1]}; border-color: ${MAT_TIER_COLORS[tier - 1]};`
													: ''}
											>
												{tier}
											</button>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					</Panel>
				{/if}

				{#if isWeaponRecipe}
					<Panel padding="sm">
						<h3 class="mb-2.5 text-sm font-medium text-text-secondary">Attack Speed</h3>
						<div class="flex gap-2">
							{#each ATK_SPD_OPTIONS as spd (spd)}
								<button
									onclick={() => (attackSpeed = spd)}
									class="flex-1 cursor-pointer rounded-lg border py-1.5 text-xs font-medium transition-colors {attackSpeed ===
									spd
										? 'border-accent/40 bg-accent/20 text-accent'
										: 'border-white/10 text-text-muted hover:bg-white/5'}"
								>
									{spd}
								</button>
							{/each}
						</div>
					</Panel>
				{/if}
			</div>

			<div class="lg:col-span-4">
				<CraftResultPanel
					recipe={selectedRecipe}
					{slots}
					{materialTiers}
					{attackSpeed}
					durabilityBonus={0}
					{itemName}
					onItemNameChange={(v) => (itemName = v)}
					onCopyCRHash={selectedRecipe ? handleCopyCRHash : undefined}
					onCopyCraftLink={selectedRecipe ? handleCopyCraftLink : undefined}
					onFavoriteRecipe={selectedRecipe ? handleFavoriteRecipe : undefined}
					{isRecipeFavorited}
					canFavorite={!!currentCRHash}
					minLevel={craftMinLevel}
					maxLevel={craftMaxLevel}
					onLevelRangeChange={handleLevelChange}
					{levelRangeOptions}
					{professionLevel}
					onProfessionLevelChange={(v) => (professionLevel = v)}
				/>
			</div>
		</div>

		<ReverseSearchPanel
			{recipes}
			{ingredients}
			onLoadResult={(result: ReverseSearchResult, recipe: CraftingRecipe) => {
				selectedRecipe = recipe;
				craftMinLevel = recipe.level.minimum;
				craftMaxLevel = recipe.level.maximum;
				slots = result.ingredients.map((ing) => ({ ingredient: ing }));
				materialTiers = result.materialTiers;
				attackSpeed = 'NORMAL';
				itemName = craftedItemName(recipe);
			}}
		/>
	</div>
{/if}
