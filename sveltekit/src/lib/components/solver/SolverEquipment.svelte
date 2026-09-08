<script lang="ts">
	import { buildStore, type EquipmentSlot } from '$lib/stores/buildStore.svelte';
	import { solverStore } from '$lib/stores/solverStore.svelte';
	import ItemSearch from '$lib/components/builder/ItemSearch.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import ItemIcon from '$lib/components/ui/ItemIcon.svelte';
	import { RARITY_COLORS } from '$lib/theme/colors';
	import { handleImportFromBuilder } from './solverImport';

	const ARMOR_SLOTS: { slot: EquipmentSlot; label: string }[] = [
		{ slot: 'helmet', label: 'Helmet' },
		{ slot: 'chestplate', label: 'Chestplate' },
		{ slot: 'leggings', label: 'Leggings' },
		{ slot: 'boots', label: 'Boots' }
	];

	const ACCESSORY_SLOTS: { slot: EquipmentSlot; label: string }[] = [
		{ slot: 'ring1', label: 'Ring 1' },
		{ slot: 'ring2', label: 'Ring 2' },
		{ slot: 'bracelet', label: 'Bracelet' },
		{ slot: 'necklace', label: 'Necklace' }
	];

	let openSlot = $state<EquipmentSlot | null>(null);

	function toggleLock(slot: EquipmentSlot, e: MouseEvent) {
		e.stopPropagation();
		if (slot === 'weapon') return;
		const item = buildStore.equipment[slot];
		if (!item) return;
		if (solverStore.lockedSlots[slot]) {
			solverStore.unlockSlot(slot);
		} else {
			solverStore.lockSlot(slot, item);
		}
	}

	function handleSlotClick(slot: EquipmentSlot) {
		openSlot = openSlot === slot ? null : slot;
	}

	function handleSearchClose() {
		openSlot = null;
		// Re-import from builder to pick up equipment changes
		setTimeout(() => handleImportFromBuilder(), 50);
	}
</script>

{#snippet slotRow(slot: EquipmentSlot, label: string)}
	{@const item = buildStore.equipment[slot]}
	{@const isLocked = !!solverStore.lockedSlots[slot]}
	{@const isWeapon = slot === 'weapon'}
	{@const isSearchOpen = openSlot === slot}
	{@const rarityColor = item ? RARITY_COLORS[item.rarity] ?? '#AAAAAA' : '#555'}
	{@const borderColor = isWeapon ? '#34D399' : isLocked ? '#DEC178' : '#444'}
	<div class="relative">
		<div
			onclick={() => handleSlotClick(slot)}
			class="flex items-center gap-1.5 py-1 px-1.5 rounded transition-colors cursor-pointer hover:bg-white/5"
			style="border: 1px solid {borderColor};"
			role="presentation"
		>
			<!-- Lock toggle -->
			{#if !isWeapon}
				<button
					type="button"
					onclick={(e) => toggleLock(slot, e)}
					class="w-4 h-4 flex items-center justify-center shrink-0 cursor-pointer"
					title={isLocked ? 'Unlock — solver can replace this item' : 'Lock — solver will keep this item'}
					style="color: {isLocked ? '#2ecc71' : '#666'};"
				>
					{#if isLocked}
						<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
							<path d="M11 6V4a3 3 0 0 0-6 0v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1zM7 4a1 1 0 0 1 2 0v2H7V4z" />
						</svg>
					{:else}
						<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
							<path d="M11 4a3 3 0 0 0-6 0H7a1 1 0 0 1 2 0v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1V4z" />
						</svg>
					{/if}
				</button>
			{:else}
				<div class="w-4 h-4 flex items-center justify-center shrink-0" title="Weapon is always locked">
					<svg viewBox="0 0 16 16" width="12" height="12" fill="#34D399">
						<path d="M11 6V4a3 3 0 0 0-6 0v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1zM7 4a1 1 0 0 1 2 0v2H7V4z" />
					</svg>
				</div>
			{/if}

			<!-- Item icon -->
			{#if item}
				<div class="w-6 h-6 shrink-0">
					<ItemIcon {item} class="w-6 h-6" />
				</div>
			{/if}

			<!-- Item name or empty label -->
			<div class="flex-1 min-w-0">
				{#if item}
					<div class="text-[10px] font-medium truncate" style="color: {rarityColor};" title={`${item.displayName || item.name} (Lv. ${item.level})`}>
						{item.displayName || item.name}
					</div>
				{:else}
					<div class="text-[10px] text-accent/60 italic">{label} — click to search</div>
				{/if}
			</div>

			<!-- Level badge -->
			{#if item}
				<span class="text-[9px] text-text-dim shrink-0">Lv.{item.level}</span>
			{/if}
		</div>

		<!-- Item search dropdown -->
		{#if isSearchOpen}
			<div class="absolute z-50 left-0 right-0 top-full mt-1" style="min-width: 320px;">
				<ItemSearch {slot} onClose={handleSearchClose} currentItem={item} />
			</div>
		{/if}
	</div>
{/snippet}

<Panel padding="sm">
	<h3 class="text-xs text-text-muted uppercase tracking-wider mb-2">Equipment</h3>
	<p class="text-[9px] text-text-dim mb-2">Click slot to change item. Click lock to keep it during solve.</p>

	<div class="grid grid-cols-2 gap-x-2">
		<!-- Left: Armor -->
		<div class="flex flex-col gap-0.5">
			{#each ARMOR_SLOTS as s (s.slot)}
				{@render slotRow(s.slot, s.label)}
			{/each}
		</div>
		<!-- Right: Accessories -->
		<div class="flex flex-col gap-0.5">
			{#each ACCESSORY_SLOTS as s (s.slot)}
				{@render slotRow(s.slot, s.label)}
			{/each}
		</div>
	</div>

	<!-- Weapon — always locked, full width -->
	<div class="mt-1">
		{@render slotRow('weapon', 'Weapon')}
	</div>
</Panel>
