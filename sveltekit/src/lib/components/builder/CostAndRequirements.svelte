<script lang="ts">
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';

	const EMPTY_INGREDIENT_ID = 4000;

	let speedMode = $state(false);

	const recipesById = $derived(new Map(dataStore.recipes.map((r) => [r.id, r])));
	const ingredientsById = $derived(new Map(dataStore.ingredients.map((i) => [i.id, i])));

	const data = $derived.by(() => {
		const quests: string[] = [];
		const materialMap = new Map<string, number>();
		// Profession Speed halves the cost of each individual craft, rounded down —
		// so it has to be applied per item before summing, not on the total.
		const materialSpeedMap = new Map<string, number>();
		const ingredientMap = new Map<string, number>();

		for (const item of Object.values(buildStore.equipment)) {
			if (!item) continue;

			if (item.quest && !quests.includes(item.quest)) {
				quests.push(item.quest);
			}

			if (item.isCrafted && item.craftSourceData) {
				const { recipeId, ingredientIds } = item.craftSourceData;

				const recipe = recipesById.get(recipeId);
				if (recipe) {
					for (const mat of recipe.materials) {
						materialMap.set(mat.item, (materialMap.get(mat.item) ?? 0) + mat.amount);
						materialSpeedMap.set(mat.item, (materialSpeedMap.get(mat.item) ?? 0) + Math.floor(mat.amount / 2));
					}
				}

				for (const ingId of ingredientIds) {
					if (ingId === EMPTY_INGREDIENT_ID) continue;
					const ing = ingredientsById.get(ingId);
					if (ing) {
						ingredientMap.set(ing.displayName, (ingredientMap.get(ing.displayName) ?? 0) + 1);
					}
				}
			}
		}

		return {
			quests,
			materials: [...materialMap.entries()].map(
				([name, amount]) => [name, amount, materialSpeedMap.get(name) ?? 0] as const
			),
			ingredientCounts: [...ingredientMap.entries()].sort((a, b) => b[1] - a[1])
		};
	});

	const hasContent = $derived(data.quests.length > 0 || data.materials.length > 0 || data.ingredientCounts.length > 0);
</script>

{#if hasContent}
	<Panel padding="sm">
		<div class="flex items-center justify-between mb-3">
			<h2 class="text-xs text-text-muted uppercase tracking-wider">Cost &amp; Requirements</h2>
			{#if data.materials.length > 0}
				<label class="flex items-center gap-1.5 cursor-pointer select-none">
					<input type="checkbox" bind:checked={speedMode} class="w-3.5 h-3.5 accent-accent cursor-pointer" />
					<span class="text-[10px] text-text-muted">Profession Speed</span>
				</label>
			{/if}
		</div>

		<div class="flex flex-col gap-3">
			{#if data.quests.length > 0}
				<div>
					<div class="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Quests</div>
					<div class="flex flex-col gap-0.5">
						{#each data.quests as q (q)}
							<div class="flex items-center gap-1.5 text-xs text-text-secondary">
								<span class="text-warning">◆</span>
								{q}
							</div>
						{/each}
					</div>
				</div>
			{/if}

			{#if data.materials.length > 0}
				<div>
					<div class="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Materials</div>
					<div class="flex flex-col gap-0.5">
						{#each data.materials as [name, amount, speedAmount] (name)}
							<div class="flex items-center justify-between text-xs">
								<span class="text-text-secondary">{name}</span>
								<span class="font-mono text-text-muted">×{speedMode ? speedAmount : amount}</span>
							</div>
						{/each}
					</div>
				</div>
			{/if}

			{#if data.ingredientCounts.length > 0}
				<div>
					<div class="text-[10px] uppercase tracking-wider text-text-muted mb-1.5">Ingredients</div>
					<div class="flex flex-col gap-0.5">
						{#each data.ingredientCounts as [name, count] (name)}
							<div class="flex items-center justify-between text-xs">
								<span class="text-text-secondary">{name}</span>
								{#if count > 1}
									<span class="font-mono text-text-muted">×{count}</span>
								{/if}
							</div>
						{/each}
					</div>
				</div>
			{/if}
		</div>
	</Panel>
{/if}
