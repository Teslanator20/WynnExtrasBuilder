<script lang="ts">
	import {
		buildStore,
		type EquipmentSlot,
		type PowderAssignment
	} from '$lib/stores/buildStore.svelte';
	import type { Element } from '$lib/data/items';
	import { ELEMENT_COLORS } from '$lib/theme/elements';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import { getGameConstants } from '$lib/data/powders';

	let { slot }: { slot: EquipmentSlot } = $props();

	const ELEMENTS: { element: Element; label: string; color: string }[] = [
		{ element: 'earth', label: 'E', color: ELEMENT_COLORS.earth },
		{ element: 'thunder', label: 'T', color: ELEMENT_COLORS.thunder },
		{ element: 'water', label: 'W', color: ELEMENT_COLORS.water },
		{ element: 'fire', label: 'F', color: ELEMENT_COLORS.fire },
		{ element: 'air', label: 'A', color: ELEMENT_COLORS.air }
	];

	const ALL_TIER_LABELS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

	const source = getDataSource();
	const maxTiers = getGameConstants(source).powderTiers;
	const tierLabels = $derived(ALL_TIER_LABELS.slice(0, maxTiers));

	const item = $derived(buildStore.equipment[slot]);
	const powders = $derived(buildStore.powders[slot]);

	let selectedTier = $state(maxTiers);
	const effectiveSelectedTier = $derived(Math.min(selectedTier, maxTiers));

	function handleAddPowder(element: Element) {
		const powder: PowderAssignment = { element, tier: effectiveSelectedTier };
		buildStore.addPowder(slot, powder);
	}

	function handleRemovePowder(index: number) {
		buildStore.removePowder(slot, index);
	}
</script>

{#if item && item.powderSlots > 0}
	{@const maxSlots = item.powderSlots}
	{@const filledCount = powders.length}
	<div class="panel-subtle rounded-lg p-2.5">
		<div class="mb-2 flex items-center justify-between">
			<span class="text-xs font-medium text-text-secondary capitalize">{slot}</span>
			<span class="text-[10px] text-text-muted">{filledCount}/{maxSlots}</span>
		</div>

		<!-- Filled powder slots -->
		<div class="mb-2 flex flex-wrap gap-1.5">
			{#each Array(maxSlots) as _, i (i)}
				{@const powder = powders[i]}
				{#if powder}
					{@const color = ELEMENT_COLORS[powder.element]}
					<button
						onclick={() => handleRemovePowder(i)}
						class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[10px] font-bold transition-[transform,filter] hover:scale-110 hover:brightness-125"
						style="background-color: {color}33; border: 2px solid {color}; color: {color};"
						title={`${powder.element} T${powder.tier} - Click to remove`}
					>
						{powder.element.charAt(0).toUpperCase()}
						<span class="text-[7px] leading-none">{powder.tier}</span>
					</button>
				{:else}
					<div
						class="flex h-7 w-7 items-center justify-center rounded-full border-2 border-dashed border-border text-[10px] text-text-dim"
					>
						+
					</div>
				{/if}
			{/each}
		</div>

		<!-- Tier selector -->
		{#if filledCount < maxSlots}
			<div class="mb-1.5 flex gap-0.5">
				{#each tierLabels as label, idx (idx)}
					{@const tier = idx + 1}
					<button
						onclick={() => (selectedTier = tier)}
						class="h-6 flex-1 cursor-pointer rounded text-[10px] font-bold transition-colors {effectiveSelectedTier ===
						tier
							? 'border border-accent bg-accent/35 text-accent-soft'
							: 'border border-white/10 bg-surface text-text-muted hover:bg-surface-hover'}"
						title={`Tier ${tier}`}
					>
						{label}
					</button>
				{/each}
			</div>

			<!-- Element picker -->
			<div class="flex gap-1">
				{#each ELEMENTS as { element, label, color } (element)}
					<button
						onclick={() => handleAddPowder(element)}
						class="h-6 flex-1 cursor-pointer rounded text-[10px] font-bold transition-[transform,filter] hover:scale-105 hover:brightness-125"
						style="background-color: {color}22; border: 1px solid {color}66; color: {color};"
						title={`Add ${element} T${effectiveSelectedTier} powder`}
					>
						{label}
					</button>
				{/each}
			</div>
		{/if}
	</div>
{/if}
