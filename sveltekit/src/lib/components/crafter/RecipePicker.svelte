<script lang="ts">
	import Panel from '$lib/components/ui/Panel.svelte';
	import DarkSelect from '$lib/components/ui/DarkSelect.svelte';
	import type { CraftingRecipe, CraftingSkill, CraftingType } from '$lib/data/crafting';
	import { SKILL_LABELS, TYPE_LABELS } from '$lib/data/crafting';

	const EQUIPMENT_TYPE_ORDER: CraftingType[] = [
		'HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS',
		'RING', 'BRACELET', 'NECKLACE'
	];
	const CONSUMABLE_TYPE_ORDER: CraftingType[] = ['FOOD', 'POTION', 'SCROLL'];
	const WEAPON_TYPE_ORDER: CraftingType[] = ['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK'];

	let {
		recipes,
		selected,
		onSelect,
		minLevel,
		maxLevel
	}: {
		recipes: CraftingRecipe[];
		selected: CraftingRecipe | null;
		onSelect: (r: CraftingRecipe) => void;
		minLevel: number;
		maxLevel: number;
	} = $props();

	let skillFilter = $state<CraftingSkill | ''>('');

	const recipeByType = $derived.by(() => {
		const map = new Map<CraftingType, CraftingRecipe>();
		for (const r of recipes) {
			if (r.level.minimum < minLevel || r.level.maximum > maxLevel) continue;
			if (skillFilter && r.skill !== skillFilter) continue;
			if (!map.has(r.type)) map.set(r.type, r);
		}
		return map;
	});

	const skills = $derived(
		Array.from(new Set(recipes.map((r) => r.skill)))
			.sort()
			.map((sk) => ({ value: sk, label: SKILL_LABELS[sk as CraftingSkill] || sk }))
	);

	const equipmentTypes = $derived(EQUIPMENT_TYPE_ORDER.filter((t) => recipeByType.has(t)));
	const consumableTypes = $derived(CONSUMABLE_TYPE_ORDER.filter((t) => recipeByType.has(t)));
	const weaponTypes = $derived(WEAPON_TYPE_ORDER.filter((t) => recipeByType.has(t)));
	const anyResults = $derived(
		equipmentTypes.length > 0 || consumableTypes.length > 0 || weaponTypes.length > 0
	);
</script>

{#snippet typeButton(type: CraftingType)}
	{@const recipe = recipeByType.get(type)}
	{#if recipe}
		{@const isSelected = selected?.type === type}
		<button
			type="button"
			onclick={() => onSelect(recipe)}
			class="w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer {isSelected
				? 'bg-accent/20 border border-accent/40 text-white'
				: 'hover:bg-surface-hover text-text-secondary border border-transparent'}"
		>
			{TYPE_LABELS[type]}
		</button>
	{/if}
{/snippet}

<Panel padding="sm">
	<div class="flex items-center justify-between mb-2.5">
		<h3 class="text-sm font-medium text-text-secondary">Recipe</h3>
		<DarkSelect
			value={skillFilter}
			onChange={(v) => (skillFilter = v as CraftingSkill | '')}
			options={skills}
			placeholder="All Skills"
			class="w-32"
		/>
	</div>

	<div class="flex flex-col gap-0.5">
		{#if equipmentTypes.length > 0}
			<div class="text-[9px] uppercase tracking-wider text-text-dim px-2.5 mb-0.5">Equipment</div>
			{#each equipmentTypes as type (type)}
				{@render typeButton(type)}
			{/each}
		{/if}
		{#if consumableTypes.length > 0}
			<div class="text-[9px] uppercase tracking-wider text-text-dim px-2.5 mt-2 mb-0.5">Consumables</div>
			{#each consumableTypes as type (type)}
				{@render typeButton(type)}
			{/each}
		{/if}
		{#if weaponTypes.length > 0}
			<div class="text-[9px] uppercase tracking-wider text-text-dim px-2.5 mt-2 mb-0.5">Weapons</div>
			{#each weaponTypes as type (type)}
				{@render typeButton(type)}
			{/each}
		{/if}
		{#if !anyResults}
			<p class="text-xs text-text-muted px-2 py-2">No recipes at this level</p>
		{/if}
	</div>
</Panel>
