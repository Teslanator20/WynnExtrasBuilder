<script lang="ts">
	import type { CraftingIngredient } from '$lib/data/crafting';
	import { INGRED_STAT_LABELS } from '$lib/data/crafting';
	import { TIER_COLORS, TIER_LABELS, TIER_NAMES, POS_MOD_LABELS, fmtVal } from './craftShared';

	let { ingredient }: { ingredient: CraftingIngredient } = $props();

	const color = $derived(TIER_COLORS[ingredient.tier]);
	const statsEntries = $derived(Object.entries(ingredient.ids));
	const posMods = $derived(Object.entries(ingredient.posMods).filter(([, v]) => v !== 0));
	const itemMods = $derived(
		(
			[
				ingredient.itemIDs.dura !== 0 && ['Durability', ingredient.itemIDs.dura],
				ingredient.itemIDs.strReq !== 0 && ['Str Req', ingredient.itemIDs.strReq],
				ingredient.itemIDs.dexReq !== 0 && ['Dex Req', ingredient.itemIDs.dexReq],
				ingredient.itemIDs.intReq !== 0 && ['Int Req', ingredient.itemIDs.intReq],
				ingredient.itemIDs.defReq !== 0 && ['Def Req', ingredient.itemIDs.defReq],
				ingredient.itemIDs.agiReq !== 0 && ['Agi Req', ingredient.itemIDs.agiReq],
				ingredient.consumableIDs.dura !== 0 && ['Durability', ingredient.consumableIDs.dura],
				ingredient.consumableIDs.charges !== 0 && ['Charges', ingredient.consumableIDs.charges]
			].filter(Boolean) as [string, number][]
		)
	);
</script>

<div class="text-xs" style="min-width: 180px;">
	<div class="font-bold mb-0.5" style="color: {color};">
		[{TIER_LABELS[ingredient.tier]}] {ingredient.displayName}
	</div>
	<div class="text-text-muted mb-2">{TIER_NAMES[ingredient.tier]} &middot; Lv. {ingredient.level}</div>

	{#if statsEntries.length > 0}
		<div class="mb-2 space-y-0.5">
			{#each statsEntries as [key, range] (key)}
				{@const label = INGRED_STAT_LABELS[key] || key}
				{@const val =
					range.minimum === range.maximum
						? fmtVal(range.minimum)
						: `${fmtVal(range.minimum)} to ${fmtVal(range.maximum)}`}
				<div class="flex justify-between gap-6">
					<span class="text-text-muted">{label}</span>
					<span class="text-text-primary">{val}</span>
				</div>
			{/each}
		</div>
	{/if}

	{#if itemMods.length > 0}
		<div class="mb-2 space-y-0.5">
			{#each itemMods as [label, val] (label)}
				<div class="flex justify-between gap-6">
					<span class="text-text-muted">{label}</span>
					<span style="color: {val >= 0 ? '#55FF55' : '#FF5555'};">{fmtVal(val)}</span>
				</div>
			{/each}
		</div>
	{/if}

	{#if posMods.length > 0}
		<div class="space-y-0.5">
			<div class="text-[10px] text-text-dim uppercase tracking-wide mb-1">Position</div>
			{#each posMods as [key, val] (key)}
				<div class="flex justify-between gap-6">
					<span class="text-text-muted">{POS_MOD_LABELS[key] ?? key}</span>
					<span style="color: {val >= 0 ? '#55FF55' : '#FF5555'};">{fmtVal(val)}%</span>
				</div>
			{/each}
		</div>
	{/if}
</div>
