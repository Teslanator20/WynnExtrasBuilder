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
	<div class="mb-5 flex flex-wrap gap-1.5">
		{#each LOOTRUNS as r (r.id)}
			<button
				onclick={() => handleRegionSelect(r.id)}
				class="cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-200 {activeRegion ===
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

	<p class="mb-4 text-sm font-semibold text-text-primary">{activeLabel}</p>

	{#if loading && items.length === 0}
		<div class="space-y-2">
			{#each Array(6) as _, i (i)}
				<div class="panel flex animate-pulse gap-3 rounded-lg p-3.5">
					<div class="mt-1 h-2 w-2 shrink-0 rounded-full bg-white/15"></div>
					<div class="h-3 flex-1 rounded bg-white/10"></div>
				</div>
			{/each}
		</div>
	{/if}

	{#if error}
		<Panel>
			<p class="text-sm text-red-400">{error}</p>
		</Panel>
	{/if}

	{#if items.length > 0 && !error}
		<div class="space-y-2" style="opacity: {loading ? 0.5 : 1}; transition: opacity 150ms;">
			{#if sorted.length === 0}
				<p class="py-6 text-center text-sm text-text-muted">No items in this pool.</p>
			{/if}
			{#each sorted as item, i (activeRegion + '-' + item.name + '-' + i)}
				{@const rarity = normalizeRarity(item.rarity)}
				{@const rarityKey = rarity.toLowerCase() as
					'mythic' | 'fabled' | 'legendary' | 'rare' | 'unique' | 'set' | 'normal'}
				<div class="panel flex items-center gap-3 rounded-lg px-4 py-3">
					<span class="flex-1 text-sm text-text-primary">{item.name}</span>
					{#if item.shiny}
						<span class="text-gold" title="Shiny">
							<svg
								width="13"
								height="13"
								viewBox="0 0 13 13"
								fill="currentColor"
								aria-hidden="true"
							>
								<path
									d="M6.5 0.5L7.7 5.3L12.5 6.5L7.7 7.7L6.5 12.5L5.3 7.7L0.5 6.5L5.3 5.3L6.5 0.5Z"
								/>
							</svg>
						</span>
					{/if}
					<Badge variant={rarityKey} size="sm">{rarity}</Badge>
				</div>
			{/each}
		</div>
	{/if}
</div>
