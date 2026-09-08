<script lang="ts">
	import { fly } from 'svelte/transition';
	import Panel from '$lib/components/ui/Panel.svelte';
	import Tooltip from '$lib/components/ui/Tooltip.svelte';
	import ClassIcon from '$lib/components/ui/ClassIcon.svelte';
	import { fetchPlayerAspects, type PlayerAspect } from '$lib/api/wynnExtrasApi';
	import { getTierInfo } from '$lib/calc/aspectScoring';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { sanitizeAspectHtml } from '$lib/utils/sanitize';
	import type { ClassType } from '$lib/data/items';
	import type { WynnPlayer } from '$lib/api/wynnApi';

	const RARITY_COLORS: Record<string, string> = {
		mythic: '#AA00AA',
		fabled: '#FF5555',
		legendary: '#55FFFF'
	};

	const RARITY_ORDER: Record<string, number> = { mythic: 0, fabled: 1, legendary: 2 };

	type StoreAspectsMap = Map<
		string,
		{ className: string; rarity: string; tiers: { threshold: number; description: string }[] }
	>;

	let { player }: { player: WynnPlayer } = $props();

	let aspects = $state<PlayerAspect[]>([]);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let loadedUuid = $state<string | null>(null);

	const storeAspects = $derived.by<StoreAspectsMap>(() => {
		const map: StoreAspectsMap = new Map();
		for (const a of dataStore.aspects) {
			const entry = { className: a.class, rarity: a.rarity, tiers: a.tiers };
			map.set(a.name, entry);
			map.set(a.name.toLowerCase(), entry);
		}
		return map;
	});

	function lookupAspect(name: string) {
		return storeAspects.get(name) ?? storeAspects.get(name.toLowerCase());
	}

	function loadAspectsForPlayer(uuid: string) {
		if (loadedUuid === uuid) return;
		loadedUuid = uuid;
		aspects = [];
		error = null;
		loading = true;
		fetchPlayerAspects(uuid)
			.then((data) => (aspects = data.aspects ?? []))
			.catch((e) => (error = e instanceof Error ? e.message : 'Unknown error'))
			.finally(() => (loading = false));
	}

	$effect(() => {
		const uuid = player.uuid;
		queueMicrotask(() => loadAspectsForPlayer(uuid));
	});

	function checkMaxed(a: PlayerAspect) {
		const info = lookupAspect(a.name);
		const rarityRaw = info?.rarity ?? a.rarity?.toLowerCase() ?? '';
		const rarity = rarityRaw ? rarityRaw.charAt(0).toUpperCase() + rarityRaw.slice(1) : '';
		return getTierInfo(rarity, a.amount).maxed;
	}

	function sortByRarity(a: PlayerAspect, b: PlayerAspect) {
		const ra = lookupAspect(a.name)?.rarity ?? a.rarity?.toLowerCase() ?? 'legendary';
		const rb = lookupAspect(b.name)?.rarity ?? b.rarity?.toLowerCase() ?? 'legendary';
		return (RARITY_ORDER[ra] ?? 99) - (RARITY_ORDER[rb] ?? 99);
	}

	const maxed = $derived(aspects.filter(checkMaxed).sort(sortByRarity));
	const inProgress = $derived(
		aspects
			.filter((a) => !checkMaxed(a))
			.sort((a, b) => {
				const rarityDiff = sortByRarity(a, b);
				return rarityDiff !== 0 ? rarityDiff : b.amount - a.amount;
			})
	);
</script>

{#snippet cardInner(aspect: PlayerAspect, index: number, isMaxed: boolean)}
	{@const info = lookupAspect(aspect.name)}
	{@const rarity = info?.rarity ?? aspect.rarity?.toLowerCase() ?? ''}
	{@const classKey = info?.className?.toLowerCase() as ClassType | undefined}
	{@const color = RARITY_COLORS[rarity] ?? '#AAAAAA'}
	{@const rarityLabel = rarity ? rarity.charAt(0).toUpperCase() + rarity.slice(1) : ''}
	{@const totalTiers = info?.tiers.length ?? 0}
	{@const tierData = rarityLabel && totalTiers > 0 ? getTierInfo(rarityLabel, aspect.amount) : null}
	<div
		in:fly={{ y: 6, duration: 200, delay: index * 22 }}
		class="relative flex h-full cursor-help flex-col gap-2 rounded-xl px-3.5 py-3"
		style="background: {isMaxed
			? 'rgba(74,222,128,0.06)'
			: 'var(--color-surface)'}; border: 1px solid {color}4D; box-shadow: {isMaxed
			? '0 0 18px rgba(74,222,128,0.05)'
			: '0 0 0px rgba(0,0,0,0)'};"
	>
		<div class="flex items-center justify-between gap-2">
			<div class="flex min-w-0 items-center gap-2">
				{#if classKey}
					<ClassIcon classType={classKey} size={20} />
				{/if}
				<span
					class="truncate text-sm leading-snug font-medium"
					style="color: var(--color-text-primary);"
				>
					{aspect.name}
				</span>
			</div>
			<div class="flex shrink-0 items-center gap-1.5">
				{#if rarityLabel}
					<span
						class="rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase"
						style="color: {color}; background: {color}18; border: 1px solid {color}30;"
					>
						{rarityLabel}
					</span>
				{/if}
				{#if isMaxed}
					<span
						class="rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase"
						style="color: #4ade80; background: rgba(74,222,128,0.15); border: 1px solid rgba(74,222,128,0.3);"
					>
						Maxed
					</span>
				{/if}
			</div>
		</div>

		{#if tierData && totalTiers > 0}
			<div class="flex items-center gap-2">
				<div class="flex shrink-0 items-center gap-1">
					{#each Array.from({ length: totalTiers }) as _, i (i)}
						{@const filled = i < tierData.tier - 1}
						{@const isCurrent = i === tierData.tier - 1 && !tierData.maxed}
						<div
							class="h-2 w-2 rounded-full"
							style="background: {filled
								? color
								: isCurrent
									? `${color}44`
									: 'var(--color-surface-hover)'}; box-shadow: {filled
								? `0 0 5px ${color}55`
								: 'none'};"
						></div>
					{/each}
				</div>

				{#if !tierData.maxed && tierData.tierEnd != null}
					<div
						class="h-1 flex-1 overflow-hidden rounded-full"
						style="background: var(--color-surface-light);"
					>
						<div
							class="h-full rounded-full"
							style="width: {Math.min(
								((aspect.amount - tierData.tierStart) / (tierData.tierEnd - tierData.tierStart)) *
									100,
								100
							)}%; background: linear-gradient(90deg, {color}88, {color});"
						></div>
					</div>
				{/if}

				<span
					class="shrink-0 text-[10px] tabular-nums {isMaxed ? '' : 'text-text-muted'}"
					style={isMaxed ? 'color: #4ade80;' : undefined}
				>
					{tierData.maxed ? aspect.amount : `${aspect.amount} / ${tierData.tierEnd}`}
				</span>
			</div>
		{/if}
	</div>
{/snippet}

{#snippet tooltipContent(aspect: PlayerAspect)}
	{@const info = lookupAspect(aspect.name)}
	{@const rarity = info?.rarity ?? aspect.rarity?.toLowerCase() ?? ''}
	{@const classKey = info?.className?.toLowerCase() as ClassType | undefined}
	{@const color = RARITY_COLORS[rarity] ?? '#AAAAAA'}
	{@const rarityLabel = rarity ? rarity.charAt(0).toUpperCase() + rarity.slice(1) : ''}
	{#if info && info.tiers.length > 0}
		<div class="max-w-xs space-y-2">
			<div class="flex items-center gap-2 border-b border-white/10 pb-1.5">
				{#if classKey}
					<ClassIcon classType={classKey} size={16} />
				{/if}
				<span class="text-sm font-bold text-white">{aspect.name}</span>
				<span class="text-xs font-bold" style="color: {color};">{rarityLabel}</span>
			</div>
			{#each info.tiers as tier, i (i)}
				<div>
					<div class="mb-0.5 text-[10px] font-bold text-text-secondary">Tier {i + 1}</div>
					<div class="text-xs leading-snug text-white">
						{@html sanitizeAspectHtml(tier.description)}
					</div>
				</div>
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet aspectCard(aspect: PlayerAspect, index: number, isMaxed: boolean)}
	{@const info = lookupAspect(aspect.name)}
	{@const hasTooltip = !!info && info.tiers.length > 0}
	{#if hasTooltip}
		<Tooltip position="top" wrapperClassName="block h-full">
			{#snippet content()}
				{@render tooltipContent(aspect)}
			{/snippet}
			{#snippet children()}
				{@render cardInner(aspect, index, isMaxed)}
			{/snippet}
		</Tooltip>
	{:else}
		{@render cardInner(aspect, index, isMaxed)}
	{/if}
{/snippet}

{#if loading}
	<div class="space-y-2">
		{#each Array.from({ length: 6 }) as _, i (i)}
			<div class="panel flex animate-pulse gap-3 rounded-lg p-3.5">
				<div class="h-3 flex-1 rounded bg-white/10"></div>
				<div class="h-3 w-10 rounded bg-white/6"></div>
			</div>
		{/each}
	</div>
{:else if error}
	<Panel class="border border-red-500/20">
		<div class="flex items-start gap-3">
			<svg
				width="16"
				height="16"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				class="shrink-0 text-red-400"
			>
				<path
					d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
				/>
				<line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
			</svg>
			<div>
				<p class="text-sm font-medium text-red-400">{error}</p>
				<p class="mt-1 text-xs text-text-muted">Failed to load aspect data. Try refreshing.</p>
			</div>
		</div>
	</Panel>
{:else if aspects.length === 0}
	<p class="py-6 text-center text-sm text-text-secondary">No aspect data for this player.</p>
{:else}
	<div class="space-y-5">
		{#if maxed.length > 0}
			<div>
				<p
					class="mb-2.5 flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase"
					style="color: #4ade80;"
				>
					<svg width="10" height="10" viewBox="0 0 10 10" fill="none">
						<path
							d="M1.5 5.5l2 2 5-5"
							stroke="#4ade80"
							stroke-width="1.5"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
					Maxed
				</p>
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
					{#each maxed as a, i (a.name)}
						{@render aspectCard(a, i, true)}
					{/each}
				</div>
			</div>
		{/if}

		{#if inProgress.length > 0}
			<div>
				<p class="mb-2.5 text-xs font-semibold tracking-wider text-text-secondary uppercase">
					In Progress
				</p>
				<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
					{#each inProgress as a, i (a.name)}
						{@render aspectCard(a, maxed.length + i, false)}
					{/each}
				</div>
			</div>
		{/if}
	</div>
{/if}
