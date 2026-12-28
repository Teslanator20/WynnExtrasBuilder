<script lang="ts">
	import { buildStore, EQUIPMENT_SLOTS } from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import type { ItemSet } from '$lib/data/sets';
	import { formatStat } from '$lib/utils/format';
	import { getStatDisplayName } from '$lib/calc/stats';
	import { RAW_ID_TO_NAME } from '$lib/data/parser';
	import Panel from '$lib/components/ui/Panel.svelte';

	interface ActiveSet {
		set: ItemSet;
		equippedCount: number;
	}

	const activeSets = $derived.by((): ActiveSet[] => {
		const setCounts = new Map<string, number>();
		for (const slot of EQUIPMENT_SLOTS) {
			const item = buildStore.equipment[slot];
			if (item?.set) {
				setCounts.set(item.set, (setCounts.get(item.set) || 0) + 1);
			}
		}

		const sets = dataStore.sets || [];
		const result: ActiveSet[] = [];
		for (const [setName, count] of setCounts) {
			const setData = sets.find((s: ItemSet) => s.name === setName);
			if (!setData) continue;
			result.push({ set: setData, equippedCount: count });
		}
		return result;
	});
</script>

{#if activeSets.length > 0}
	<Panel padding="sm">
		<h3 class="text-xs text-text-muted uppercase tracking-wider mb-2.5">Set Bonuses</h3>

		<div class="flex flex-col gap-2.5">
			{#each activeSets as { set, equippedCount } (set.name)}
				<div>
					<!-- Set header -->
					<div class="flex items-center justify-between mb-1">
						<span class="text-sm font-medium text-set-item">{set.name}</span>
						<span class="text-[10px] text-text-muted">{equippedCount}/{set.items.length} pieces</span>
					</div>

					<!-- Bonus tiers -->
					<div class="flex flex-col gap-0.5">
						{#each set.bonuses as bonus (bonus.requiredItems)}
							{@const isActive = equippedCount >= bonus.requiredItems}
							<div class="text-[11px] {isActive ? 'text-text-primary' : 'text-text-dim'}">
								<span class="text-[10px] mr-1.5 {isActive ? 'text-text-muted' : 'text-text-dim'}">
									({bonus.requiredItems}pc)
								</span>
								{#each Object.entries(bonus.bonuses) as [rawStat, value], i (rawStat)}
									{@const stat = RAW_ID_TO_NAME[rawStat] ?? rawStat}
									<span>
										<span class={isActive ? (value > 0 ? 'text-success' : 'text-error') : ''}>
											{formatStat(value)}
										</span>
										<span class="ml-0.5"
											>{getStatDisplayName(stat)}{i < Object.entries(bonus.bonuses).length - 1 ? ', ' : ''}</span
										>
									</span>
								{/each}
							</div>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	</Panel>
{/if}
