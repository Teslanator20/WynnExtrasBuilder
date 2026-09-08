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
	{@const rarityColor = item ? (RARITY_COLORS[item.rarity] ?? '#AAAAAA') : '#555'}
	{@const borderColor = isWeapon ? '#34D399' : isLocked ? '#DEC178' : '#444'}
	<div class="relative">
		<div
			onclick={() => handleSlotClick(slot)}
			class="flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-1 transition-colors hover:bg-white/5"
			style="border: 1px solid {borderColor};"
			role="presentation"
		>
			<!-- Lock toggle -->
			{#if !isWeapon}
				<button
					type="button"
					onclick={(e) => toggleLock(slot, e)}
					class="flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center"
					title={isLocked
						? 'Unlock. Solver can replace this item.'
						: 'Lock. Solver will keep this item.'}
					style="color: {isLocked ? '#2ecc71' : '#666'};"
				>
					{#if isLocked}
						<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
							<path
								d="M11 6V4a3 3 0 0 0-6 0v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1zM7 4a1 1 0 0 1 2 0v2H7V4z"
							/>
						</svg>
					{:else}
						<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
							<path
								d="M11 4a3 3 0 0 0-6 0H7a1 1 0 0 1 2 0v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1V4z"
							/>
						</svg>
					{/if}
				</button>
			{:else}
				<div
					class="flex h-4 w-4 shrink-0 items-center justify-center"
					title="Weapon is always locked"
				>
					<svg viewBox="0 0 16 16" width="12" height="12" fill="#34D399">
						<path
							d="M11 6V4a3 3 0 0 0-6 0v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1zM7 4a1 1 0 0 1 2 0v2H7V4z"
						/>
					</svg>
				</div>
			{/if}

			<!-- Item icon -->
			{#if item}
				<div class="h-6 w-6 shrink-0">
					<ItemIcon {item} class="h-6 w-6" />
				</div>
			{/if}

			<!-- Item name or empty label -->
			<div class="min-w-0 flex-1">
				{#if item}
					<div
						class="truncate text-[10px] font-medium"
						style="color: {rarityColor};"
						title={`${item.displayName || item.name} (Lv. ${item.level})`}
					>
						{item.displayName || item.name}
					</div>
				{:else}
					<div class="text-[10px] text-accent/60 italic">{label}: click to search</div>
				{/if}
			</div>

			<!-- Level badge -->
			{#if item}
				<span class="shrink-0 text-[9px] text-text-dim">Lv.{item.level}</span>
			{/if}
		</div>

		<!-- Item search dropdown -->
		{#if isSearchOpen}
			<div class="absolute top-full right-0 left-0 z-50 mt-1" style="min-width: 320px;">
				<ItemSearch {slot} onClose={handleSearchClose} currentItem={item} />
			</div>
		{/if}
	</div>
{/snippet}

<Panel padding="sm">
	<h3 class="mb-2 text-xs tracking-wider text-text-muted uppercase">Equipment</h3>
	<p class="mb-2 text-[9px] text-text-dim">
		Click slot to change item. Click lock to keep it during solve.
	</p>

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
