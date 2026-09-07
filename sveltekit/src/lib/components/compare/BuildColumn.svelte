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
	<div class="text-[10px] text-text-muted uppercase tracking-wider">{label}</div>
	<input
		type="text"
		value={hash}
		oninput={(e) => onHashChange(e.currentTarget.value)}
		placeholder="Paste WynnBuilder or WPB1: hash…"
		class="w-full rounded-lg text-xs text-text-primary bg-surface border border-border placeholder-text-muted outline-none focus:border-accent/50 px-3 py-2 font-mono"
	/>
	{#if build}
		<div>
			<div class="flex items-center gap-2 mb-2">
				<ClassIcon classType={build.classType} size={18} />
				<span class="text-sm font-medium text-text-primary truncate">{build.buildName}</span>
				<span class="text-xs text-text-muted ml-auto">Lv. {build.level}</span>
			</div>
			<div class="grid grid-cols-1 gap-0.5 text-[11px]">
				{#each OUR_SLOTS as slot (slot)}
					{@const item = build.equipment[slot]}
					{@const isOpen = openSlot === slot}
					<div class="relative">
						<button
							type="button"
							onclick={() => (openSlot = isOpen ? null : slot)}
							class="w-full flex justify-between py-0.5 gap-2 hover:bg-surface/40 rounded px-1 -mx-1 cursor-pointer transition-colors text-left group"
							title="Click to change item"
						>
							<span class="text-text-dim shrink-0">{SLOT_LABELS[slot]}</span>
							{#if item}
								<span
									class="font-medium truncate"
									style="color: {RARITY_TEXT_COLORS[item.rarity] ?? 'var(--color-text-primary)'};"
								>
									{item.displayName || item.name}
								</span>
							{:else}
								<span class="text-text-dim italic group-hover:text-text-muted transition-colors"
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
			<div class="text-[10px] text-text-dim mt-2">Click any slot to swap items</div>
		</div>
	{/if}
	{#if !build && hash}
		<div class="text-xs text-red-400">Could not decode hash</div>
	{/if}
</Panel>
