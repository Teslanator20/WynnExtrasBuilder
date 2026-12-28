<script lang="ts">
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import AspectSlotCard from './AspectSlotCard.svelte';
	import type { ClassType } from '$lib/data/items';
	import type { ParsedAspect } from '$lib/data/parser';

	const RARITY_ORDER: Record<string, number> = {
		mythic: 0,
		fabled: 1,
		legendary: 2,
		rare: 3,
		unique: 4,
		set: 5,
		normal: 6,
		crafted: 7
	};

	const ASPECT_SLOTS = 5;

	const classLabel = $derived(
		buildStore.classType.charAt(0).toUpperCase() + buildStore.classType.slice(1)
	);

	const classAspects = $derived.by(() => {
		const aspects = dataStore.getAspectsForClass(buildStore.classType);
		return [...aspects].sort((a, b) => {
			const ra = RARITY_ORDER[a.rarity] ?? 99;
			const rb = RARITY_ORDER[b.rarity] ?? 99;
			return ra !== rb ? ra - rb : a.name.localeCompare(b.name);
		});
	});

	const classAspectMap = $derived.by(() => {
		const map = new Map<string, ParsedAspect>();
		for (const a of classAspects) map.set(a.name, a);
		return map;
	});

	const selectedAspects = $derived<(ParsedAspect | null)[]>(
		buildStore.aspects.map((name) => (name ? (classAspectMap.get(name) ?? null) : null))
	);

	function handleSelect(index: number, aspect: ParsedAspect | null) {
		buildStore.setAspect(index, aspect?.name ?? null);
		if (!aspect) buildStore.setAspectTier(index, 0);
	}
</script>

<Panel padding="sm">
	<div class="mb-2.5 flex items-center justify-between">
		<h3 class="text-xs tracking-wider text-text-muted uppercase">Aspects</h3>
		<div class="flex items-center gap-1">
			<ClassIcon classType={buildStore.classType as ClassType} size={14} />
			<span class="text-[10px] text-text-muted">{classLabel}</span>
		</div>
	</div>
	<div class="flex flex-col gap-1.5">
		{#each Array(ASPECT_SLOTS) as _, i (buildStore.classType + '-' + i)}
			{@const asp = selectedAspects[i]}
			<div>
				<AspectSlotCard index={i} {classAspects} {selectedAspects} onSelect={handleSelect} />
				{#if asp && asp.tiers.length > 1}
					<div class="mt-0.5 ml-1 flex gap-0.5">
						{#each asp.tiers as tier, ti (ti)}
							{@const isActive =
								buildStore.aspectTiers[i] === ti + 1 ||
								(buildStore.aspectTiers[i] === 0 && ti === 0)}
							<button
								type="button"
								onclick={() => buildStore.setAspectTier(i, ti + 1)}
								class="cursor-pointer rounded px-1.5 py-0.5 text-[9px] transition-colors duration-100"
								style="background: {isActive
									? 'rgba(52, 211, 153,0.25)'
									: 'var(--color-surface)'}; border: 1px solid {isActive
									? 'rgba(52, 211, 153,0.5)'
									: 'var(--color-surface-light)'}; color: {isActive
									? 'var(--color-accent)'
									: 'var(--color-text-dim)'};"
								title={`Tier ${ti + 1} (lv${tier.threshold}+): ${tier.description}`}
							>
								T{ti + 1}
							</button>
						{/each}
					</div>
				{/if}
			</div>
		{/each}
	</div>
</Panel>
