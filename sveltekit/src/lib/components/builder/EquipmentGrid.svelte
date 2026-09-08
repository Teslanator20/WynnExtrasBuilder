<script lang="ts">
	import EquipmentSlot from './EquipmentSlot.svelte';
	import type { EquipmentSlot as EquipmentSlotType } from '$lib/stores/buildStore.svelte';

	const SLOT_PAIRS: { armor: { slot: EquipmentSlotType; label: string }; accessory: { slot: EquipmentSlotType; label: string } }[] = [
		{ armor: { slot: 'helmet', label: 'Helmet' }, accessory: { slot: 'ring1', label: 'Ring 1' } },
		{ armor: { slot: 'chestplate', label: 'Chestplate' }, accessory: { slot: 'ring2', label: 'Ring 2' } },
		{ armor: { slot: 'leggings', label: 'Leggings' }, accessory: { slot: 'bracelet', label: 'Bracelet' } },
		{ armor: { slot: 'boots', label: 'Boots' }, accessory: { slot: 'necklace', label: 'Necklace' } }
	];
</script>

<div class="flex flex-col gap-2">
	<!-- 2-column grid: armor left, accessories right — interleaved for row alignment.
	     Single column below 480px so item names stay readable. -->
	<div class="grid grid-cols-1 min-[480px]:grid-cols-2 gap-2">
		{#each SLOT_PAIRS as { armor, accessory } (armor.slot)}
			<EquipmentSlot slot={armor.slot} label={armor.label} />
			<EquipmentSlot slot={accessory.slot} label={accessory.label} />
		{/each}
	</div>

	<!-- Weapon: full width at bottom -->
	<div>
		<EquipmentSlot slot="weapon" label="Weapon" />
	</div>
</div>
