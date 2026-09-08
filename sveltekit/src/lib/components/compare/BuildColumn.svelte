<script lang="ts">
	import Panel from '$lib/components/ui/Panel.svelte';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import SlotSearch from './SlotSearch.svelte';
	import { RARITY_TEXT_COLORS } from '$lib/theme/colors';
	import type { EquipmentSlot } from '$lib/stores/buildStore.svelte';
	import type { Item } from '$lib/data/items';
	import type { DecodedBuild } from '$lib/compare/compareLogic';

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
	const SLOT_LABELS: Record<EquipmentSlot, string> = {
		helmet: 'Helmet',
		chestplate: 'Chest',
		leggings: 'Legs',
		boots: 'Boots',
		weapon: 'Weapon',
		ring1: 'Ring 1',
		ring2: 'Ring 2',
		bracelet: 'Bracelet',
		necklace: 'Necklace'
	};

	let {
		label,
		hash,
		onHashChange,
		build,
		onSlotChange
	}: {
		label: string;
		hash: string;
		onHashChange: (h: string) => void;
		build: DecodedBuild | null;
		onSlotChange: (slot: EquipmentSlot, item: Item | null) => void;
	} = $props();

	let openSlot = $state<EquipmentSlot | null>(null);
</script>

<Panel padding="sm" class="flex flex-col gap-3">
	<div class="text-[10px] tracking-wider text-text-muted uppercase">{label}</div>
	<input
		type="text"
		value={hash}
		oninput={(e) => onHashChange(e.currentTarget.value)}
		placeholder="Paste WynnBuilder or WPB1: hash…"
		class="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-text-primary placeholder-text-muted outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
	/>
	{#if build}
		<div>
			<div class="mb-2 flex items-center gap-2">
				<ClassIcon classType={build.classType} size={18} />
				<span class="truncate text-sm font-medium text-text-primary">{build.buildName}</span>
				<span class="ml-auto text-xs text-text-muted">Lv. {build.level}</span>
			</div>
			<div class="grid grid-cols-1 gap-0.5 text-[11px]">
				{#each OUR_SLOTS as slot (slot)}
					{@const item = build.equipment[slot]}
					{@const isOpen = openSlot === slot}
					<div class="relative">
						<button
							type="button"
							onclick={() => (openSlot = isOpen ? null : slot)}
							class="group -mx-1 flex w-full cursor-pointer justify-between gap-2 rounded px-1 py-0.5 text-left transition-colors hover:bg-surface/40"
							title="Click to change item"
						>
							<span class="shrink-0 text-text-dim">{SLOT_LABELS[slot]}</span>
							{#if item}
								<span
									class="truncate font-medium"
									style="color: {RARITY_TEXT_COLORS[item.rarity] ?? 'var(--color-text-primary)'};"
								>
									{item.displayName || item.name}
								</span>
							{:else}
								<span class="text-text-dim italic transition-colors group-hover:text-text-muted"
									>empty</span
								>
							{/if}
						</button>
						{#if isOpen}
							<SlotSearch
								{slot}
								classType={build.classType}
								onSelect={(newItem) => {
									onSlotChange(slot, newItem);
									openSlot = null;
								}}
								onClose={() => (openSlot = null)}
							/>
						{/if}
					</div>
				{/each}
			</div>
			<!-- Clear item hint -->
			<div class="mt-2 text-[10px] text-text-dim">Click any slot to swap items</div>
		</div>
	{/if}
	{#if !build && hash}
		<div class="text-xs text-red-400">Could not decode hash</div>
	{/if}
</Panel>
