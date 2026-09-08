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
	<h3 class="mb-2.5 text-xs tracking-wider text-text-muted uppercase">Tomes</h3>

	<!-- Weapon Tome -->
	<div class="mb-2">
		<span class="mb-1 block text-[10px] tracking-wider text-text-muted uppercase">Weapon Tome</span>
		{#each WEAPON_TOME_SLOTS as slot (slot)}
			<TomeSlotCard {slot} />
		{/each}
	</div>

	<!-- Armor Tome -->
	<div class="mb-3">
		<span class="mb-1 block text-[10px] tracking-wider text-text-muted uppercase">Armor Tome</span>
		{#each ARMOR_TOME_SLOTS as slot (slot)}
			<TomeSlotCard {slot} />
		{/each}
	</div>

	<!-- Guild Tome Skill Points -->
	<div>
		<span class="mb-2 block text-[10px] tracking-wider text-text-muted uppercase"
			>Guild Tome SP Bonus</span
		>
		<div class="space-y-1.5">
			{#each GUILD_SKILLS as { key, label, color } (key)}
				{@const current = buildStore.guildTomeSkillPoints[key]}
				<div class="flex items-center gap-2">
					<span class="w-7 shrink-0 text-[10px] font-bold" style="color: {color};">{label}</span>
					<div class="flex gap-1">
						{#each [0, 1, 2, 3, 4] as val (val)}
							<button
								type="button"
								onclick={() => buildStore.setGuildTomeSkillPoint(key, val)}
								class="h-6 w-6 cursor-pointer rounded border font-mono text-[11px] transition-colors {current ===
								val
									? 'border-transparent font-bold text-bg-base'
									: 'border-border text-text-muted hover:border-accent/40 hover:text-text-secondary'}"
								style={current === val
									? `background-color: ${color}; box-shadow: 0 0 4px ${color}33;`
									: ''}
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
