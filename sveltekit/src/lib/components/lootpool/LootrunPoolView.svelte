<script lang="ts">
	import Panel from '$lib/components/ui/Panel.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import { fetchLootrunPool, type LootrunType, type LootrunItem } from '$lib/api/wynnExtrasApi';

	const LOOTRUNS: { id: LootrunType; label: string }[] = [
		{ id: 'SE', label: 'Silent Expanse' },
		{ id: 'SI', label: 'Sky Islands' },
		{ id: 'MH', label: 'Molten Heights' },
		{ id: 'CORK', label: 'Corkus' },
		{ id: 'COTL', label: 'Canyon of the Lost' }
	];

	const RARITY_ORDER = ['Mythic', 'Fabled', 'Legendary', 'Rare', 'Unique', 'Set', 'Normal'];

	function normalizeRarity(r: string): string {
		const lower = r.toLowerCase();
		return RARITY_ORDER.find((k) => k.toLowerCase() === lower) ?? r;
	}

	const EXCLUDED = new Set(['Emerald Block', 'Liquid Emerald']);

	let activeRegion = $state<LootrunType>('SE');
	let items = $state<LootrunItem[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);

	function handleRegionSelect(region: LootrunType) {
		if (region === activeRegion) return;
		loading = true;
		error = null;
		activeRegion = region;
	}

	$effect(() => {
		const region = activeRegion;
		let cancelled = false;
		fetchLootrunPool(region)
			.then((data) => {
				if (!cancelled) items = data.items ?? [];
			})
			.catch((e) => {
				if (!cancelled) error = e.message;
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});
		return () => {
			cancelled = true;
		};
	});

	const sorted = $derived(
		[...items]
			.filter((item) => !EXCLUDED.has(item.name))
			.sort((a, b) => {
				const ra = normalizeRarity(a.rarity);
				const rb = normalizeRarity(b.rarity);
				return RARITY_ORDER.indexOf(ra) - RARITY_ORDER.indexOf(rb);
			})
	);

	const activeLabel = $derived(LOOTRUNS.find((r) => r.id === activeRegion)?.label);
</script>

<div>
	<!-- Region selector -->
	<div class="flex gap-1.5 mb-5 flex-wrap">
		{#each LOOTRUNS as r (r.id)}
			<button
				onclick={() => handleRegionSelect(r.id)}
				class="px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 cursor-pointer {activeRegion ===
				r.id
					? 'text-white'
					: 'text-text-muted hover:text-text-secondary'}"
				style={activeRegion === r.id
					? 'background: rgba(52, 211, 153,0.2); border: 1px solid rgba(52, 211, 153,0.5); box-shadow: 0 0 16px rgba(52, 211, 153,0.15);'
					: 'background: var(--color-surface); border: 1px solid var(--color-surface-light);'}
			>
				{r.id}
			</button>
		{/each}
	</div>

	<p class="text-text-primary font-semibold text-sm mb-4">{activeLabel}</p>

	{#if loading && items.length === 0}
		<div class="space-y-2">
			{#each Array(6) as _, i (i)}
				<div class="panel rounded-lg p-3.5 animate-pulse flex gap-3">
					<div class="w-2 h-2 rounded-full bg-white/15 mt-1 shrink-0"></div>
					<div class="flex-1 h-3 bg-white/10 rounded"></div>
				</div>
			{/each}
		</div>
	{/if}

	{#if error}
		<Panel>
			<p class="text-red-400 text-sm">{error}</p>
		</Panel>
	{/if}

	{#if items.length > 0 && !error}
		<div class="space-y-2" style="opacity: {loading ? 0.5 : 1}; transition: opacity 150ms;">
			{#if sorted.length === 0}
				<p class="text-text-muted text-sm text-center py-6">No items in this pool.</p>
			{/if}
			{#each sorted as item, i (activeRegion + '-' + item.name + '-' + i)}
				{@const rarity = normalizeRarity(item.rarity)}
				{@const rarityKey = rarity.toLowerCase() as
					| 'mythic'
					| 'fabled'
					| 'legendary'
					| 'rare'
					| 'unique'
					| 'set'
					| 'normal'}
				<div class="panel rounded-lg px-4 py-3 flex items-center gap-3">
					<span class="text-text-primary text-sm flex-1">{item.name}</span>
					{#if item.shiny}
						<span class="text-sm" title="Shiny">✨</span>
					{/if}
					<Badge variant={rarityKey} size="sm">{rarity}</Badge>
				</div>
			{/each}
		</div>
	{/if}
</div>
