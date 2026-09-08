<script lang="ts">
	import type { Item, Element, SkillPoints } from '$lib/data/items';
	import { RARITY_COLORS } from '$lib/theme/colors';
	import { ELEMENT_COLORS } from '$lib/theme/elements';
	import { getAttackSpeedDisplay } from '$lib/data/items';
	import { isPercentageStat, getStatDisplayName, STAT_ORDER_MAP, STAT_UNIT } from '$lib/calc/stats';
	import { dataStore } from '$lib/stores/dataStore.svelte';

	export interface ItemCompareData {
		ehpDelta: number;
		manaRegenDelta: number;
		manaStealDelta: number;
		spells: {
			name: string;
			costCand: number;
			costDelta: number;
			avgDmgDelta: number;
			isHeal: boolean;
		}[];
	}

	const ELEMENT_COLORS_EXT: Record<Element | 'neutral', string> = {
		neutral: '#DDDDDD',
		...ELEMENT_COLORS
	};

	const ELEMENT_SYMBOLS: Record<Element, string> = {
		earth: '✤',
		thunder: '✦',
		water: '❉',
		fire: '✹',
		air: '❋'
	};

	const SKILL_LABELS: Record<string, { label: string; color: string }> = {
		strength: { label: 'Str', color: ELEMENT_COLORS.earth },
		dexterity: { label: 'Dex', color: ELEMENT_COLORS.thunder },
		intelligence: { label: 'Int', color: ELEMENT_COLORS.water },
		defense: { label: 'Def', color: ELEMENT_COLORS.fire },
		agility: { label: 'Agi', color: ELEMENT_COLORS.air }
	};

	const ELEMENTS_ORDER: Element[] = ['earth', 'thunder', 'water', 'fire', 'air'];

	let {
		item,
		effectiveSP,
		compareWith,
		buildCompare
	}: {
		item: Item;
		effectiveSP?: SkillPoints;
		compareWith?: Item;
		buildCompare?: ItemCompareData;
	} = $props();

	const rarityColor = $derived(RARITY_COLORS[item.rarity]);
	const rarityLabel = $derived(item.rarity.charAt(0).toUpperCase() + item.rarity.slice(1));

	const hasSkillReqs = $derived(Object.values(item.skillReqs).some((v) => v && v > 0));
	const hasSkillBonuses = $derived(Object.entries(item.skillBonuses).some(([, v]) => v && v !== 0));

	const setDef = $derived(item.set ? dataStore.setsByName.get(item.set) : undefined);

	const diff = $derived.by(() => {
		if (!compareWith && !buildCompare) return null;
		const candidateMap = new Map(item.identifications.map((id) => [id.name, id.max]));
		const equippedMap = compareWith
			? new Map(compareWith.identifications.map((id) => [id.name, id.max]))
			: new Map<string, number>();
		const allIdNames = new Set([...candidateMap.keys(), ...equippedMap.keys()]);
		const idsToSkip = buildCompare
			? new Set(['healthBonus', 'manaRegen', 'manaSteal'])
			: new Set<string>();

		const rawDiffs: { label: string; delta: number; isPercent: boolean }[] = [];
		if (compareWith) {
			const healthDelta = (item.health ?? 0) - (compareWith.health ?? 0);
			if (healthDelta !== 0)
				rawDiffs.push({ label: 'Health', delta: healthDelta, isPercent: false });
		}
		for (const name of allIdNames) {
			if (idsToSkip.has(name)) continue;
			const delta = (candidateMap.get(name) ?? 0) - (equippedMap.get(name) ?? 0);
			if (delta !== 0)
				rawDiffs.push({
					label: getStatDisplayName(name),
					delta,
					isPercent: isPercentageStat(name)
				});
		}

		const bc = buildCompare;
		const hasBuild = !!(
			bc &&
			(bc.ehpDelta !== 0 ||
				bc.spells.some((s) => s.avgDmgDelta !== 0 || s.costDelta !== 0) ||
				bc.manaRegenDelta !== 0 ||
				bc.manaStealDelta !== 0)
		);

		if (!hasBuild && rawDiffs.length === 0) return null;

		return { rawDiffs, shown: rawDiffs.slice(0, 8), hasBuild, bc };
	});
</script>

<div
	class="max-h-[80vh] w-64 overflow-y-auto rounded-lg p-3 font-mono text-xs leading-relaxed"
	style="background: var(--tooltip-bg); border: 1px solid {rarityColor}44; box-shadow: 0 0 20px {rarityColor}22;"
>
	<!-- Name -->
	<div class="mb-1 text-sm font-bold" style="color: {rarityColor};">
		{item.displayName || item.name}
	</div>

	<!-- Level & Requirements -->
	<div class="mb-2 space-y-0.5">
		<div class="text-text-muted">Level: <span class="text-text-primary">{item.level}</span></div>
		{#if hasSkillReqs}
			{#each Object.entries(item.skillReqs) as [skill, val] (skill)}
				{#if val}
					{@const info = SKILL_LABELS[skill]}
					{#if info}
						{@const isMet = !effectiveSP || effectiveSP[skill as keyof SkillPoints] >= val}
						{@const current = effectiveSP?.[skill as keyof SkillPoints]}
						<div class="flex justify-between">
							<span class="text-text-muted">{info.label} Min</span>
							<span style="color: {isMet ? info.color : 'var(--color-error)'};"
								>{val}{#if !isMet && current !== undefined}<span class="ml-1 text-text-dim"
										>({current})</span
									>{/if}</span
							>
						</div>
					{/if}
				{/if}
			{/each}
		{/if}
		{#if item.quest}
			<div class="text-text-muted">Quest: <span class="text-yellow-400">{item.quest}</span></div>
		{/if}
		{#if item.classReq}
			<div class="text-text-muted">
				Class: <span class="text-text-primary capitalize">{item.classReq}</span>
			</div>
		{/if}
	</div>

	<div class="my-2 border-t border-border"></div>

	<!-- Attack Speed (weapons) -->
	{#if item.attackSpeed}
		<div class="mb-1 text-text-muted">{getAttackSpeedDisplay(item.attackSpeed)} Attack Speed</div>
	{/if}

	<!-- Damage ranges (weapons) -->
	{#if item.damage}
		<div class="mb-2 space-y-0.5">
			{#if item.damage.neutral}
				<div class="flex justify-between">
					<span style="color: {ELEMENT_COLORS_EXT.neutral};">Neutral</span>
					<span style="color: {ELEMENT_COLORS_EXT.neutral};"
						>{item.damage.neutral.min}-{item.damage.neutral.max}</span
					>
				</div>
			{/if}
			{#each ELEMENTS_ORDER as elem (elem)}
				{@const dmg = item.damage?.[elem]}
				{#if dmg}
					<div class="flex justify-between">
						<span style="color: {ELEMENT_COLORS_EXT[elem]};"
							>{ELEMENT_SYMBOLS[elem]} {elem.charAt(0).toUpperCase() + elem.slice(1)}</span
						>
						<span style="color: {ELEMENT_COLORS_EXT[elem]};">{dmg.min}-{dmg.max}</span>
					</div>
				{/if}
			{/each}
		</div>
	{/if}

	<!-- Health (armor) -->
	{#if item.health}
		<div class="mb-2">
			<span class="mr-1 inline-flex items-center text-red-400" aria-hidden="true">
				<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
					<path
						d="M12 21s-6.7-4.35-9.33-8.2C.87 10.1 1.4 6.6 4.1 4.9 6.2 3.6 8.9 4 12 6.9 15.1 4 17.8 3.6 19.9 4.9c2.7 1.7 3.23 5.2 1.43 7.9C18.7 16.65 12 21 12 21Z"
					/>
				</svg>
			</span>
			<span style="color: {item.health > 0 ? 'var(--color-success)' : 'var(--color-error)'};"
				>{item.health > 0 ? '+' : ''}{item.health}</span
			>
			<span class="text-text-muted"> Health</span>
		</div>
	{/if}

	<!-- Defense values -->
	{#if item.earthDefense || item.thunderDefense || item.waterDefense || item.fireDefense || item.airDefense}
		<div class="mb-2 space-y-0.5">
			{#each ELEMENTS_ORDER as elem (elem)}
				{@const val = item[`${elem}Defense` as keyof Item] as number | undefined}
				{#if val}
					<div class="flex justify-between">
						<span style="color: {ELEMENT_COLORS_EXT[elem]};"
							>{ELEMENT_SYMBOLS[elem]} {elem.charAt(0).toUpperCase() + elem.slice(1)} Def</span
						>
						<span style="color: {val > 0 ? 'var(--color-success)' : 'var(--color-error)'};"
							>{val > 0 ? '+' : ''}{val}</span
						>
					</div>
				{/if}
			{/each}
		</div>
	{/if}

	<!-- Skill bonuses -->
	{#if hasSkillBonuses}
		<div class="my-2 border-t border-border"></div>
		<div class="space-y-0.5">
			{#each Object.entries(item.skillBonuses).filter(([, v]) => v && v !== 0) as [skill, val] (skill)}
				{@const info = SKILL_LABELS[skill]}
				{#if info}
					<div class="flex justify-between">
						<span style="color: {info.color};">{info.label} Bonus</span>
						<span
							style="color: {(val as number) > 0 ? 'var(--color-success)' : 'var(--color-error)'};"
							>{(val as number) > 0 ? '+' : ''}{val}</span
						>
					</div>
				{/if}
			{/each}
		</div>
	{/if}

	<!-- Identifications -->
	{#if item.identifications.length > 0}
		<div class="my-2 border-t border-border"></div>
		<div class="space-y-0.5">
			{#each [...item.identifications].sort((a, b) => (STAT_ORDER_MAP.get(a.name) ?? 9999) - (STAT_ORDER_MAP.get(b.name) ?? 9999)) as id (id.name)}
				{@const isPercent = isPercentageStat(id.name)}
				{@const displayName = getStatDisplayName(id.name)}
				{@const isPositive = id.max > 0}
				{@const suffix = STAT_UNIT[id.name] ?? (isPercent ? '%' : '')}
				{@const hasRange = id.min !== id.max}
				<div class="flex justify-between gap-2">
					<span class="truncate text-text-secondary">{displayName}</span>
					<span
						class="flex shrink-0 items-center gap-0.5"
						style="color: {isPositive ? 'var(--color-success)' : 'var(--color-error)'};"
					>
						{#if hasRange}
							<span class="text-text-dim">{id.min > 0 ? '+' : ''}{id.min}{suffix} ~ </span>
						{/if}
						{id.max > 0 ? '+' : ''}{id.max}{suffix}
					</span>
				</div>
			{/each}
		</div>
	{/if}

	<!-- Major IDs -->
	{#if item.majorIds && item.majorIds.length > 0}
		<div class="my-2 border-t border-border"></div>
		{#each item.majorIds as mid (mid)}
			{@const info = dataStore.majIds[mid]}
			<div class="mb-1">
				<div style="color: var(--color-error);" class="font-semibold">
					{info?.displayName ?? mid}
				</div>
				{#if info?.description}
					<div class="mt-0.5 text-[10px] leading-snug text-text-dim italic">{info.description}</div>
				{/if}
			</div>
		{/each}
	{/if}

	<!-- Powder slots -->
	{#if item.powderSlots > 0}
		<div class="mt-2 text-text-muted">
			[{item.powderSlots}] Powder Slot{item.powderSlots !== 1 ? 's' : ''}
		</div>
	{/if}

	<!-- Set — with tier details -->
	{#if item.set}
		<div class="mt-1">
			<div style="color: var(--color-success);" class="font-semibold">Part of {item.set} set</div>
			{#if setDef}
				{#each setDef.bonuses as bonus (bonus.requiredItems)}
					<div class="ml-1 text-[10px] text-text-dim">
						{bonus.requiredItems}pc:
						{Object.entries(bonus.bonuses)
							.filter(([, v]) => v !== 0)
							.map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${getStatDisplayName(k)}`)
							.join(', ')}
					</div>
				{/each}
			{/if}
		</div>
	{/if}

	<!-- Lore -->
	{#if item.lore}
		<div class="mt-2 text-text-dim italic">{item.lore}</div>
	{/if}

	<!-- Footer: rarity + type + restriction -->
	<div class="mt-2 flex justify-between border-t border-border pt-2">
		<span style="color: {rarityColor};">{rarityLabel} {item.type}</span>
		{#if item.restriction === 'untradable'}
			<span class="text-red-400">Untradable</span>
		{/if}
		{#if item.restriction === 'quest'}
			<span class="text-red-400">Quest Item</span>
		{/if}
	</div>

	<!-- vs equipped diff -->
	{#if diff}
		<div class="mt-2 border-t border-border pt-2">
			<div class="mb-1 text-[10px] tracking-wider text-text-muted uppercase">vs equipped</div>

			{#if diff.hasBuild && diff.bc}
				<div class="mb-1 space-y-0.5">
					{#if diff.bc.ehpDelta !== 0}
						<div class="flex justify-between gap-2">
							<span class="text-text-dim">EHP</span>
							<span
								class="shrink-0 font-medium"
								style="color: {diff.bc.ehpDelta > 0
									? 'var(--color-success)'
									: 'var(--color-error)'};"
								>{diff.bc.ehpDelta > 0 ? '+' : ''}{diff.bc.ehpDelta.toLocaleString()}</span
							>
						</div>
					{/if}
					{#each diff.bc.spells.filter((s) => s.avgDmgDelta !== 0 || s.costDelta !== 0) as sp (sp.name)}
						<div class="flex justify-between gap-2">
							<span class="truncate text-text-dim">{sp.name}</span>
							<div class="flex shrink-0 items-center gap-1.5 font-medium">
								{#if sp.costCand > 0}
									<span
										style="color: {sp.costDelta < 0
											? 'var(--color-success)'
											: sp.costDelta > 0
												? 'var(--color-error)'
												: 'var(--color-text-muted)'};"
									>
										{sp.costCand.toFixed(1)}{sp.costDelta !== 0
											? `(${sp.costDelta > 0 ? '+' : ''}${sp.costDelta.toFixed(1)})`
											: ''}✦
									</span>
								{/if}
								{#if sp.avgDmgDelta !== 0}
									<span
										style="color: {sp.avgDmgDelta > 0
											? 'var(--color-success)'
											: 'var(--color-error)'};"
										>{sp.avgDmgDelta > 0 ? '+' : ''}{sp.avgDmgDelta.toLocaleString()}{sp.isHeal
											? 'hp'
											: ''}</span
									>
								{/if}
							</div>
						</div>
					{/each}
					{#if diff.bc.manaRegenDelta !== 0}
						<div class="flex justify-between gap-2">
							<span class="text-text-dim">Mana Regen</span>
							<span
								class="shrink-0 font-medium"
								style="color: {diff.bc.manaRegenDelta > 0
									? 'var(--color-success)'
									: 'var(--color-error)'};"
								>{diff.bc.manaRegenDelta > 0 ? '+' : ''}{diff.bc.manaRegenDelta}</span
							>
						</div>
					{/if}
					{#if diff.bc.manaStealDelta !== 0}
						<div class="flex justify-between gap-2">
							<span class="text-text-dim">Mana Steal</span>
							<span
								class="shrink-0 font-medium"
								style="color: {diff.bc.manaStealDelta > 0
									? 'var(--color-success)'
									: 'var(--color-error)'};"
								>{diff.bc.manaStealDelta > 0 ? '+' : ''}{diff.bc.manaStealDelta}</span
							>
						</div>
					{/if}
				</div>
			{/if}

			{#if diff.shown.length > 0}
				{#if diff.hasBuild}
					<div class="my-1 border-t border-border/30"></div>
				{/if}
				<div class="space-y-0.5">
					{#each diff.shown as { label, delta, isPercent } (label)}
						<div class="flex justify-between gap-2">
							<span class="truncate text-text-dim">{label}</span>
							<span
								class="shrink-0 font-medium"
								style="color: {delta > 0 ? 'var(--color-success)' : 'var(--color-error)'};"
								>{delta > 0 ? '+' : ''}{delta}{isPercent ? '%' : ''}</span
							>
						</div>
					{/each}
					{#if diff.rawDiffs.length > 8}
						<div class="text-[10px] text-text-dim">+{diff.rawDiffs.length - 8} more…</div>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>
