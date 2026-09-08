<script lang="ts">
	import { clickOutside } from '$lib/actions/clickOutside';
	import { escapeKey } from '$lib/actions/escapeKey';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import {
		slotToItemType,
		classToWeaponType,
		type EquipmentSlot
	} from '$lib/stores/buildStore.svelte';
	import { RARITY_COLORS, RARITY_TEXT_COLORS } from '$lib/theme/colors';
	import type { Item, ClassType, ItemType } from '$lib/data/items';

	let {
		slot,
		classType,
		onSelect,
		onClose
	}: {
		slot: EquipmentSlot;
		classType: ClassType;
		onSelect: (item: Item) => void;
		onClose: () => void;
	} = $props();

	let query = $state('');
	let inputEl: HTMLInputElement | undefined;

	const validTypes = $derived.by((): ItemType[] => {
		if (slot === 'weapon') return [classToWeaponType(classType)];
		const t = slotToItemType(slot);
		return Array.isArray(t) ? t : [t];
	});

	const results = $derived.by(() => {
		if (!query.trim()) {
			const all: Item[] = [];
			for (const t of validTypes) all.push(...dataStore.getItemsByType(t));
			return all.sort((a, b) => b.level - a.level).slice(0, 30);
		}
		const all: Item[] = [];
		for (const t of validTypes) all.push(...dataStore.searchItems(query, t));
		const seen = new Set<string>();
		return all
			.filter((i) => {
				if (seen.has(i.name)) return false;
				seen.add(i.name);
				return true;
			})
			.slice(0, 50);
	});

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') onClose();
		if (e.key === 'Enter' && results[0]) {
			onSelect(results[0]);
			onClose();
		}
	}

	$effect(() => {
		inputEl?.focus();
	});
</script>

<div
	use:clickOutside={onClose}
	use:escapeKey={onClose}
	class="absolute right-0 left-0 z-50 overflow-hidden rounded-xl border border-border bg-bg-deep shadow-2xl"
	style="top: 100%; margin-top: 4px;"
>
	<div class="p-1.5">
		<input
			bind:this={inputEl}
			type="text"
			bind:value={query}
			onkeydown={handleKeydown}
			placeholder="Search…"
			class="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-text-primary placeholder-text-muted outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
		/>
	</div>
	<div class="max-h-52 overflow-y-auto border-t border-border">
		{#if results.length === 0}
			<div class="px-3 py-3 text-center text-xs text-text-muted">
				{query ? `No items match "${query}"` : 'No items found'}
			</div>
		{/if}
		{#each results as item (item.name)}
			<button
				type="button"
				onclick={() => {
					onSelect(item);
					onClose();
				}}
				class="flex w-full cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-surface-hover"
			>
				<span
					class="w-[3px] shrink-0 self-stretch rounded-full"
					style="background-color: {RARITY_COLORS[item.rarity]};"
				></span>
				<div class="min-w-0 flex-1">
					<div class="truncate text-xs" style="color: {RARITY_TEXT_COLORS[item.rarity]};">
						{item.displayName || item.name}
					</div>
					<div class="text-[10px] text-text-muted">Lv. {item.level} · {item.type}</div>
				</div>
			</button>
		{/each}
	</div>
</div>
