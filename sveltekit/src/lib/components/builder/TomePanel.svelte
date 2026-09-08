<script lang="ts">
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import type { TomeSlot } from '$lib/data/tomes';
	import type { SkillPoints } from '$lib/data/items';
	import Panel from '$lib/components/ui/Panel.svelte';
	import TomeSlotCard from './TomeSlotCard.svelte';
	import { ELEMENT_COLORS } from '$lib/theme/elements';

	const WEAPON_TOME_SLOTS: TomeSlot[] = ['weapon_tome_1'];
	const ARMOR_TOME_SLOTS: TomeSlot[] = ['armor_tome_1'];

	const GUILD_SKILLS: { key: keyof SkillPoints; label: string; color: string }[] = [
		{ key: 'strength', label: 'STR', color: ELEMENT_COLORS.earth },
		{ key: 'dexterity', label: 'DEX', color: ELEMENT_COLORS.thunder },
		{ key: 'intelligence', label: 'INT', color: ELEMENT_COLORS.water },
		{ key: 'defense', label: 'DEF', color: ELEMENT_COLORS.fire },
		{ key: 'agility', label: 'AGI', color: ELEMENT_COLORS.air }
	];
</script>

<Panel padding="sm">
	<h3 class="text-xs text-text-muted uppercase tracking-wider mb-2.5">Tomes</h3>

	<!-- Weapon Tome -->
	<div class="mb-2">
		<span class="text-[10px] text-text-muted uppercase tracking-wider block mb-1">Weapon Tome</span>
		{#each WEAPON_TOME_SLOTS as slot (slot)}
			<TomeSlotCard {slot} />
		{/each}
	</div>

	<!-- Armor Tome -->
	<div class="mb-3">
		<span class="text-[10px] text-text-muted uppercase tracking-wider block mb-1">Armor Tome</span>
		{#each ARMOR_TOME_SLOTS as slot (slot)}
			<TomeSlotCard {slot} />
		{/each}
	</div>

	<!-- Guild Tome Skill Points -->
	<div>
		<span class="text-[10px] text-text-muted uppercase tracking-wider block mb-2">Guild Tome SP Bonus</span>
		<div class="space-y-1.5">
			{#each GUILD_SKILLS as { key, label, color } (key)}
				{@const current = buildStore.guildTomeSkillPoints[key]}
				<div class="flex items-center gap-2">
					<span class="text-[10px] font-bold w-7 shrink-0" style="color: {color};">{label}</span>
					<div class="flex gap-1">
						{#each [0, 1, 2, 3, 4] as val (val)}
							<button
								type="button"
								onclick={() => buildStore.setGuildTomeSkillPoint(key, val)}
								class="w-6 h-6 rounded text-[11px] font-mono transition-all cursor-pointer border {current === val
									? 'border-transparent text-bg-base font-bold'
									: 'border-border text-text-muted hover:border-accent/40 hover:text-text-secondary'}"
								style={current === val ? `background-color: ${color}; box-shadow: 0 0 4px ${color}33;` : ''}
							>
								{val}
							</button>
						{/each}
					</div>
					{#if current > 0}
						<span class="text-[10px] text-text-muted">+{current}</span>
					{/if}
				</div>
			{/each}
		</div>
	</div>
</Panel>
