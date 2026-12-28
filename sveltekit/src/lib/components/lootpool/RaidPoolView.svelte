<script lang="ts">
	import Panel from '$lib/components/ui/Panel.svelte';
	import Badge from '$lib/components/ui/Badge.svelte';
	import ProgressBar from '$lib/components/ui/ProgressBar.svelte';
	import Tooltip from '$lib/components/ui/Tooltip.svelte';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import {
		fetchRaidPool,
		type RaidType,
		type RaidAspect,
		type PlayerAspect
	} from '$lib/api/wynnExtrasApi';
	import { calculatePoolScore, calculateAspectScore, getTierInfo } from '$lib/calc/aspectScoring';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { sanitizeAspectHtml } from '$lib/utils/sanitize';
	import type { ClassType } from '$lib/data/items';

	let { playerAspects }: { playerAspects: PlayerAspect[] | null } = $props();

	const RARITY_TOOLTIP_COLORS: Record<string, string> = {
		mythic: '#AA00AA',
		fabled: '#FF5555',
		legendary: '#55FFFF'
	};

	const RAIDS: { id: RaidType; label: string; short: string }[] = [
		{ id: 'NOTG', label: 'Nest of the Grootslangs', short: 'NOTG' },
		{ id: 'NOL', label: "Orphion's Nexus of Light", short: 'NOL' },
		{ id: 'TCC', label: 'The Canyon Colossus', short: 'TCC' },
		{ id: 'TNA', label: 'The Nameless Anomaly', short: 'TNA' }
	];

	const RARITY_ORDER = ['Mythic', 'Fabled', 'Legendary'];
	const RARITY_COLORS: Record<string, string> = {
		Mythic: '#AA00AA',
		Fabled: '#FF5555',
		Legendary: '#55FFFF'
	};

	type AspectFilter = 'all' | 'nonMaxed' | 'maxed';
	const CLASS_TYPES: ClassType[] = ['warrior', 'archer', 'mage', 'assassin', 'shaman'];

	let activeRaid = $state<RaidType>('NOTG');
	let aspects = $state<RaidAspect[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let filter = $state<AspectFilter>('all');
	let classFilter = $state('');

	const storeAspects = $derived.by(() => {
		const map = new Map<
			string,
			{ className: string; rarity: string; tiers: { threshold: number; description: string }[] }
		>();
		for (const a of dataStore.aspects) {
			const entry = { className: a.class, rarity: a.rarity, tiers: a.tiers };
			map.set(a.name, entry);
			map.set(a.name.toLowerCase(), entry);
		}
		return map;
	});

	function handleRaidSelect(raid: RaidType) {
		if (raid === activeRaid) return;
		loading = true;
		error = null;
		activeRaid = raid;
	}

	$effect(() => {
		const raid = activeRaid;
		let cancelled = false;
		fetchRaidPool(raid)
			.then((data) => {
				if (!cancelled) aspects = data.aspects ?? [];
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

	const playerMap = $derived(new Map(playerAspects?.map((a) => [a.name, a.amount]) ?? []));
	const sorted = $derived(
		[...aspects].sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity))
	);
	const filtered = $derived(
		sorted.filter((aspect) => {
			if (classFilter) {
				const cls = storeAspects.get(aspect.name) ?? storeAspects.get(aspect.name.toLowerCase());
				if (!cls || cls.className.toLowerCase() !== classFilter) return false;
			}
			if (filter === 'all' || !playerAspects) return true;
			const amount = playerMap.get(aspect.name) ?? 0;
			const tierInfo = getTierInfo(aspect.rarity, amount);
			return filter === 'maxed' ? tierInfo.maxed : !tierInfo.maxed;
		})
	);

	const poolScore = $derived(playerAspects ? calculatePoolScore(aspects, playerAspects) : null);
	const activeRaidMeta = $derived(RAIDS.find((r) => r.id === activeRaid));
</script>

{#snippet aspectTooltipContent(name: string)}
	{@const info = storeAspects.get(name) ?? storeAspects.get(name.toLowerCase())}
	{#if info && info.tiers.length > 0}
		{@const classType = info.className?.toLowerCase() as ClassType | undefined}
		{@const color = RARITY_TOOLTIP_COLORS[info.rarity] ?? '#AAAAAA'}
		{@const rarityLabel = info.rarity.charAt(0).toUpperCase() + info.rarity.slice(1)}
		<div class="max-w-xs space-y-2">
			<div class="flex items-center gap-2 border-b border-white/10 pb-1.5">
				{#if classType}
					<ClassIcon {classType} size={40} />
				{/if}
				<span class="text-sm font-bold text-white">{name}</span>
				<span class="text-xs font-bold" style="color: {color};">{rarityLabel}</span>
			</div>
			{#each info.tiers as tier, i (i)}
				<div>
					<div class="mb-0.5 text-[10px] font-bold" style="color: #AAAAAA;">Tier {i + 1}</div>
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					<div class="text-xs leading-snug text-white">
						{@html sanitizeAspectHtml(tier.description)}
					</div>
				</div>
			{/each}
		</div>
	{/if}
{/snippet}

<div>
	<!-- Raid selector tabs + class filter -->
	<div class="mb-5 flex flex-wrap items-center justify-between gap-3">
		<div class="flex flex-wrap gap-1.5">
			{#each RAIDS as r (r.id)}
				<button
					onclick={() => handleRaidSelect(r.id)}
					class="cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-200 {activeRaid ===
					r.id
						? 'text-white'
						: 'text-text-muted hover:text-text-secondary'}"
					style={activeRaid === r.id
						? 'background: rgba(52, 211, 153,0.2); border: 1px solid rgba(52, 211, 153,0.5); box-shadow: 0 0 16px rgba(52, 211, 153,0.15);'
						: 'background: var(--color-surface); border: 1px solid var(--color-surface-light);'}
				>
					{r.short}
				</button>
			{/each}
		</div>
		<div class="flex items-center gap-1">
			{#each CLASS_TYPES as cls (cls)}
				<button
					type="button"
					onclick={() => (classFilter = classFilter === cls ? '' : cls)}
					class="flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-lg border transition-colors {classFilter ===
					cls
						? 'border-accent/50 bg-accent/20'
						: 'border-white/[0.08] bg-white/[0.04] opacity-60 hover:bg-white/[0.08] hover:opacity-100'}"
					title={cls.charAt(0).toUpperCase() + cls.slice(1)}
				>
					<ClassIcon classType={cls} size={28} />
				</button>
			{/each}
		</div>
	</div>

	<!-- Active raid label + pool score row -->
	<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
		<div>
			<p class="text-sm font-semibold text-text-primary">{activeRaidMeta?.label}</p>
		</div>

		{#if poolScore !== null}
			<div
				class="flex items-center gap-2 rounded-lg px-3 py-1.5"
				style="background: rgba(52, 211, 153,0.1); border: 1px solid rgba(52, 211, 153,0.25);"
			>
				<span class="text-xs text-text-muted">Pool score</span>
				<span class="font-bold text-white">{poolScore}</span>
			</div>
		{:else}
			<span class="text-xs text-text-dim italic">Link a player to see score</span>
		{/if}
	</div>

	<!-- Filter chips — only when player linked -->
	{#if playerAspects}
		<div class="mb-4 flex gap-1.5">
			{#each ['all', 'nonMaxed', 'maxed'] as f (f)}
				<button
					onclick={() => (filter = f as AspectFilter)}
					class="cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors {filter ===
					f
						? 'border border-white/20 bg-white/15 text-white'
						: 'border border-white/8 text-text-muted hover:border-white/15 hover:text-text-secondary'}"
				>
					{f === 'all' ? 'All' : f === 'nonMaxed' ? 'Not Maxed' : 'Maxed'}
				</button>
			{/each}
		</div>
	{/if}

	<!-- Skeleton only on first load (no cached data yet) -->
	{#if loading && aspects.length === 0}
		<div class="space-y-2">
			{#each Array(5) as _, i (i)}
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

	{#if aspects.length > 0 && !error}
		<div class="space-y-2" style="opacity: {loading ? 0.5 : 1}; transition: opacity 150ms;">
			{#if filtered.length === 0}
				<p class="py-6 text-center text-sm text-text-muted">No aspects match this filter.</p>
			{/if}
			{#each filtered as aspect (activeRaid + '-' + aspect.name)}
				{@const amount = playerMap.get(aspect.name) ?? 0}
				{@const info = playerAspects ? getTierInfo(aspect.rarity, amount) : null}
				{@const score = playerAspects ? calculateAspectScore(aspect.rarity, amount) : null}
				{@const color = RARITY_COLORS[aspect.rarity] ?? '#AAAAAA'}
				{@const rarityKey = aspect.rarity.toLowerCase() as 'mythic' | 'fabled' | 'legendary'}
				{@const storeInfo =
					storeAspects.get(aspect.name) ?? storeAspects.get(aspect.name.toLowerCase())}
				{@const classType = storeInfo?.className?.toLowerCase() as ClassType | undefined}
				<div
					class="panel rounded-lg px-2 py-0.5"
					style="border: 1px solid {color}40; background: {color}0D;"
				>
					<div class="flex items-center gap-3">
						<!-- Name + badge -->
						<Tooltip position="top">
							{#snippet content()}
								{@render aspectTooltipContent(aspect.name)}
							{/snippet}
							<div class="flex min-w-0 flex-1 cursor-default items-center gap-2">
								{#if classType}
									<ClassIcon {classType} size={40} />
								{/if}
								<span class="min-w-0 truncate text-sm font-medium text-text-primary">
									{aspect.name}
								</span>
							</div>
						</Tooltip>
						<Badge variant={rarityKey} size="sm">{aspect.rarity}</Badge>

						<!-- Tier progress -->
						{#if info}
							{#if info.maxed}
								<span
									class="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-green-400"
								>
									<svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
										<path
											d="M1.5 5.5L4 8L8.5 2.5"
											stroke="currentColor"
											stroke-width="1.5"
											stroke-linecap="round"
											stroke-linejoin="round"
										/>
									</svg>
									Max
								</span>
							{:else}
								<span class="shrink-0 text-xs text-text-muted tabular-nums">
									{amount}{#if info.tierEnd != null}/{info.tierEnd}{/if}
								</span>
							{/if}
						{/if}

						<!-- Score contribution -->
						{#if score !== null && score > 0}
							<span class="shrink-0 text-xs font-bold" style="color: #34D399;">+{score}</span>
						{/if}
					</div>

					<!-- Progress bar for non-maxed with player data -->
					{#if info && !info.maxed && info.tierEnd != null}
						<div class="mt-2">
							<ProgressBar
								value={amount - info.tierStart}
								max={info.tierEnd - info.tierStart}
								{color}
								size="sm"
							/>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
