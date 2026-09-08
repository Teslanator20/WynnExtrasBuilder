<script lang="ts">
	import { portal } from '$lib/actions/portal';
	import { clickOutside } from '$lib/actions/clickOutside';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import type { CraftingIngredient, CraftingSkill } from '$lib/data/crafting';
	import { INGRED_STAT_LABELS } from '$lib/data/crafting';
	import { TIER_COLORS, TIER_LABELS } from './craftShared';
	import IngredientTooltipContent from './IngredientTooltipContent.svelte';

	let {
		slotIdx,
		ingredient,
		recipeSkill,
		effectiveness,
		recentIds,
		onSelect,
		onClear
	}: {
		slotIdx: number;
		ingredient: CraftingIngredient | null;
		recipeSkill: CraftingSkill | null;
		effectiveness: number;
		recentIds: number[];
		onSelect: (slot: number, ing: CraftingIngredient) => void;
		onClear: (slot: number) => void;
	} = $props();

	let searching = $state(false);
	let query = $state('');
	let dropdownPos = $state<{ top: number; left: number; width: number } | null>(null);
	let tooltipPos = $state<{ x: number; y: number } | null>(null);
	let inputEl: HTMLInputElement | undefined;
	let buttonEl: HTMLButtonElement | undefined;

	const results = $derived.by(() => {
		if (!searching) return [];
		const base = dataStore.searchIngredients(query, recipeSkill || undefined);
		if (recentIds.length === 0 || query.trim()) return base;
		const recentSet = new Set(recentIds);
		const recent = recentIds
			.map((id) => base.find((i) => i.id === id))
			.filter(Boolean) as CraftingIngredient[];
		const rest = base.filter((i) => !recentSet.has(i.id));
		return [...recent, ...rest];
	});

	function openSearch() {
		if (buttonEl) {
			const rect = buttonEl.getBoundingClientRect();
			dropdownPos = { top: rect.bottom + 4, left: rect.left, width: Math.max(rect.width, 240) };
		}
		searching = true;
		setTimeout(() => inputEl?.focus(), 50);
	}

	function closeSearch() {
		searching = false;
		query = '';
	}

	const effColor = $derived(effectiveness >= 100 ? '#55FF55' : effectiveness >= 50 ? '#FFAA00' : '#FF5555');
</script>

<div>
	<button
		bind:this={buttonEl}
		onclick={() => (ingredient ? onClear(slotIdx) : openSearch())}
		onmouseenter={(e) => {
			if (!ingredient || searching) return;
			const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
			tooltipPos = { x: rect.right + 8, y: rect.top };
		}}
		onmouseleave={() => (tooltipPos = null)}
		class="w-full text-left rounded-lg p-2 transition-all cursor-pointer min-h-[64px] {ingredient
			? 'panel-subtle hover:bg-white/8 border border-white/10'
			: 'border border-dashed border-white/10 hover:border-white/25 hover:bg-white/3'}"
	>
		<div class="flex items-center justify-between mb-0.5">
			<span class="text-[9px] text-text-muted">Slot {slotIdx + 1}</span>
			{#if ingredient}
				<span class="text-[9px] font-mono" style="color: {effColor};">{effectiveness}%</span>
			{/if}
		</div>
		{#if ingredient}
			<div class="flex items-center gap-1">
				<span class="text-[10px] font-bold shrink-0" style="color: {TIER_COLORS[ingredient.tier]};">
					[{TIER_LABELS[ingredient.tier]}]
				</span>
				<span class="text-xs text-white truncate">{ingredient.displayName}</span>
			</div>
		{:else}
			<span class="text-xs text-text-dim">Empty slot</span>
		{/if}
	</button>

	{#if tooltipPos && ingredient}
		<div
			use:portal
			class="fixed rounded-lg px-3 py-2 shadow-xl pointer-events-none"
			style="z-index: var(--z-tooltip); top: {tooltipPos.y}px; left: {tooltipPos.x}px; max-width: 280px; background: var(--tooltip-bg); border: 1px solid var(--tooltip-border);"
		>
			<IngredientTooltipContent {ingredient} />
		</div>
	{/if}

	{#if searching && dropdownPos}
		<div
			use:portal
			use:clickOutside={closeSearch}
			class="fixed rounded-lg overflow-hidden shadow-xl"
			style="z-index: var(--z-dropdown); top: {dropdownPos.top}px; left: {dropdownPos.left}px; width: {dropdownPos.width}px; background: var(--dropdown-bg); border: 1px solid var(--tooltip-border);"
		>
			<input
				bind:this={inputEl}
				type="text"
				bind:value={query}
				onkeydown={(e) => {
					if (e.key === 'Escape') closeSearch();
					else if (e.key === 'Enter' && results.length > 0) {
						onSelect(slotIdx, results[0]);
						closeSearch();
					}
				}}
				placeholder="Search ingredients..."
				class="w-full text-xs text-white border-b border-white/12 placeholder-text-muted outline-none focus:border-accent/60 px-2 py-1.5"
				style="background: transparent;"
			/>
			<div class="overflow-y-auto" style="max-height: 220px;">
				{#if results.length === 0}
					<div class="px-3 py-2 text-xs text-text-muted">No ingredients found</div>
				{:else}
					{#each results as ing (ing.id)}
						<button
							type="button"
							class="w-full text-left px-2 py-1.5 hover:bg-white/10 cursor-pointer transition-colors text-xs"
							onclick={() => {
								onSelect(slotIdx, ing);
								closeSearch();
							}}
						>
							<div class="flex items-center gap-2">
								<span class="text-[10px] font-bold shrink-0" style="color: {TIER_COLORS[ing.tier]};">
									[{TIER_LABELS[ing.tier]}]
								</span>
								<div class="min-w-0">
									<span class="text-white block truncate">{ing.displayName}</span>
									{#if Object.keys(ing.ids).length > 0}
										<span class="text-[10px] text-text-muted">
											{Object.keys(ing.ids)
												.slice(0, 3)
												.map((k) => INGRED_STAT_LABELS[k] || k)
												.join(', ')}
										</span>
									{/if}
								</div>
							</div>
						</button>
					{/each}
				{/if}
			</div>
		</div>
	{/if}
</div>
