<script lang="ts">
	import { page } from '$app/stores';
	import { replaceState, goto } from '$app/navigation';
	import Panel from '$lib/components/ui/Panel.svelte';
	import BuildColumn from '$lib/components/compare/BuildColumn.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { getStatDisplayName, isPercentageStat } from '$lib/calc/stats';
	import { optimizeSkillPoints } from '$lib/calc/skillpoints';
	import { getMaxSkillPoints } from '$lib/calc/stats';
	import { encodeWPBHash } from '$lib/calc/encoding';
	import {
		decodeBuild,
		computeDamages,
		OUR_SLOTS,
		BUFF_LABELS,
		type DecodedBuild,
		type Buffs
	} from '$lib/compare/compareLogic';
	import type { EquipmentSlot } from '$lib/stores/buildStore.svelte';
	import type { Item } from '$lib/data/items';

	const COMPARE_STAT_ORDER = [
		'healthBonus',
		'spellDamage',
		'rawSpellDamage',
		'mainAttackDamage',
		'rawMainAttackDamage',
		'earthDamage',
		'thunderDamage',
		'waterDamage',
		'fireDamage',
		'airDamage',
		'manaRegen',
		'manaSteal',
		'lifeSteal',
		'healthRegen',
		'rawHealthRegen',
		'healingBonus',
		'spellCostPct1',
		'spellCostRaw1',
		'spellCostPct2',
		'spellCostRaw2',
		'spellCostPct3',
		'spellCostRaw3',
		'spellCostPct4',
		'spellCostRaw4',
		'walkSpeed',
		'sprint',
		'exploding',
		'poison',
		'thorns',
		'reflection',
		'criticalDamageBonus',
		'xpBonus',
		'lootBonus',
		'lootQuality'
	];

	const hashA = $derived($page.url.searchParams.get('a') ?? '');
	const hashB = $derived($page.url.searchParams.get('b') ?? '');

	let inputA = $state(hashA);
	let inputB = $state(hashB);

	// Sync inputs with URL when user navigates back/forward
	$effect(() => {
		inputA = hashA;
	});
	$effect(() => {
		inputB = hashB;
	});

	let buffs = $state<Buffs>({
		radiance: false,
		divineHonor: false,
		warScream: false,
		emboldCry: false,
		vengefulSpirit: false,
		fortitude: false,
		eldritchCall: false
	});

	function updateSearchParam(key: 'a' | 'b', value: string) {
		const url = new URL($page.url);
		if (value) url.searchParams.set(key, value);
		else url.searchParams.delete(key);
		replaceState(url, {});
	}
	function handleInputA(v: string) {
		inputA = v;
		updateSearchParam('a', v.trim());
	}
	function handleInputB(v: string) {
		inputB = v;
		updateSearchParam('b', v.trim());
	}
	function toggleBuff(key: keyof Buffs) {
		buffs = { ...buffs, [key]: !buffs[key] };
	}

	// Decoded from hash — source of truth when no manual edits
	const decodedA = $derived.by(() => {
		if (!hashA || !dataStore.items.length) return null;
		return decodeBuild(
			hashA,
			(id) => dataStore.getItemById(id),
			dataStore.recipes,
			dataStore.ingredients,
			dataStore.atreeData
		);
	});
	const decodedB = $derived.by(() => {
		if (!hashB || !dataStore.items.length) return null;
		return decodeBuild(
			hashB,
			(id) => dataStore.getItemById(id),
			dataStore.recipes,
			dataStore.ingredients,
			dataStore.atreeData
		);
	});

	// Mutable build state — initialized from decode, updated on slot click
	let buildA = $state<DecodedBuild | null>(null);
	let buildB = $state<DecodedBuild | null>(null);

	$effect(() => {
		buildA = decodedA;
	});
	$effect(() => {
		buildB = decodedB;
	});

	function changeSlotA(slot: EquipmentSlot, item: Item | null) {
		if (!buildA) return;
		const newEq = { ...buildA.equipment, [slot]: item };
		buildA = {
			...buildA,
			equipment: newEq,
			skillPoints: optimizeSkillPoints(newEq, getMaxSkillPoints(buildA.level))
		};
	}
	function changeSlotB(slot: EquipmentSlot, item: Item | null) {
		if (!buildB) return;
		const newEq = { ...buildB.equipment, [slot]: item };
		buildB = {
			...buildB,
			equipment: newEq,
			skillPoints: optimizeSkillPoints(newEq, getMaxSkillPoints(buildB.level))
		};
	}

	const damagesA = $derived(buildA ? computeDamages(buildA, buffs, dataStore.sets, dataStore.atreeData) : null);
	const damagesB = $derived(buildB ? computeDamages(buildB, buffs, dataStore.sets, dataStore.atreeData) : null);

	const showBoth = $derived(!!(buildA && buildB));
	const spellCount = $derived(Math.max(damagesA?.spells.length ?? 0, damagesB?.spells.length ?? 0));
	const nameA = $derived(buildA?.buildName || 'Build A');
	const nameB = $derived(buildB?.buildName || 'Build B');
	const hasSomeBuild = $derived(!!(buildA || buildB));

	const orderedIdKeys = $derived.by(() => {
		const idsA = damagesA?.stats?.identifications ?? {};
		const idsB = damagesB?.stats?.identifications ?? {};
		const allKeys = new Set([...Object.keys(idsA), ...Object.keys(idsB)]);
		return [
			...COMPARE_STAT_ORDER.filter((k) => allKeys.has(k)),
			...Array.from(allKeys)
				.filter((k) => !COMPARE_STAT_ORDER.includes(k))
				.sort()
		]
			.filter((k) => (idsA[k] ?? 0) !== 0 || (idsB[k] ?? 0) !== 0)
			.filter((k) => k !== 'healthBonus' && k !== 'manaRegen' && k !== 'manaSteal');
	});

	function fmt(v: number, suffix: string) {
		const abs = Math.abs(v);
		const sign = v > 0 ? '+' : '';
		if (abs >= 10000) return sign + Math.round(v).toLocaleString() + suffix;
		return sign + Math.round(v) + suffix;
	}
	function fmtDiff(d: number, suffix: string) {
		const sign = d > 0 ? '+' : '';
		return sign + Math.round(d) + suffix;
	}

	function loadInBuilder(build: DecodedBuild) {
		const h = encodeWPBHash({
			buildName: build.buildName,
			classType: build.classType,
			level: build.level,
			items: OUR_SLOTS.map((s) => build.equipment[s]),
			powders: OUR_SLOTS.map((s) => build.powders[s] ?? []),
			skillPoints: build.skillPoints,
			aspects: build.aspects,
			dataSource: build.dataSource
		});
		goto(`/${build.dataSource === 'legacy' ? 'legacy' : 'builder'}/#${h}`);
	}
</script>

{#snippet sectionHeader(label: string)}
	<tr>
		<td
			colspan={showBoth ? 4 : 2}
			class="pt-3 pb-1 text-[10px] text-text-muted uppercase tracking-wider border-b border-border/50"
		>
			{label}
		</td>
	</tr>
{/snippet}

{#snippet statRow(label: string, aVal: number, bVal: number | null, isPercent: boolean)}
	{@const suffix = isPercent ? '%' : ''}
	{@const diff = bVal !== null ? aVal - bVal : null}
	{@const diffColor =
		diff === null || diff === 0 ? 'var(--color-text-muted)' : diff > 0 ? '#55FF55' : '#FF5555'}
	<tr class="border-b border-border/30 hover:bg-surface/30 transition-colors">
		<td class="py-1 pr-3">
			<span class="text-text-secondary">{label}</span>
		</td>
		<td class="py-1 px-2 text-right text-text-primary tabular-nums">{fmt(aVal, suffix)}</td>
		{#if showBoth}
			<td class="py-1 px-2 text-center tabular-nums font-medium" style="color: {diffColor};">
				{diff === null ? '—' : diff === 0 ? '—' : fmtDiff(diff, suffix)}
			</td>
			<td class="py-1 pl-2 text-right text-text-primary tabular-nums">
				{bVal !== null ? fmt(bVal, suffix) : '—'}
			</td>
		{/if}
	</tr>
{/snippet}

<div class="max-w-[1200px] mx-auto px-4 py-6">
	<h1 class="text-xl font-bold text-text-primary mb-6">Build Comparison</h1>

	<!-- Build inputs -->
	<div class="grid grid-cols-1 md:grid-cols-2 gap-5 mb-4">
		<BuildColumn label="Build A" hash={inputA} onHashChange={handleInputA} build={buildA} onSlotChange={changeSlotA} />
		<BuildColumn label="Build B" hash={inputB} onHashChange={handleInputB} build={buildB} onSlotChange={changeSlotB} />
	</div>

	<!-- Buff toggles + actions -->
	<Panel padding="sm" class="mb-5">
		<div class="flex flex-wrap items-center gap-3">
			<div class="text-[10px] text-text-muted uppercase tracking-wider shrink-0">Buffs</div>
			<div class="flex flex-wrap gap-1.5 flex-1">
				{#each BUFF_LABELS as { key, label } (key)}
					<button
						type="button"
						onclick={() => toggleBuff(key)}
						class="px-2.5 py-1 rounded-full text-xs transition-all cursor-pointer border {buffs[key]
							? 'bg-accent/20 text-accent border-accent/40'
							: 'bg-surface text-text-muted border-border hover:text-text-secondary'}"
					>
						{label}
					</button>
				{/each}
			</div>
			<!-- Copy A → B -->
			{#if buildA}
				<button
					type="button"
					onclick={() => handleInputB(inputA)}
					class="px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-all cursor-pointer shrink-0"
					title="Copy Build A hash into Build B"
				>
					Copy A → B
				</button>
			{/if}
		</div>
	</Panel>

	<!-- Load buttons -->
	{#if hasSomeBuild}
		<div class="flex gap-3 mb-5">
			{#if buildA}
				<button
					onclick={() => buildA && loadInBuilder(buildA)}
					class="px-4 py-1.5 rounded-full text-xs font-medium bg-accent/15 text-accent border border-accent/25 hover:bg-accent/25 transition-all cursor-pointer"
				>
					Load Build A in Builder
				</button>
			{/if}
			{#if buildB}
				<button
					onclick={() => buildB && loadInBuilder(buildB)}
					class="px-4 py-1.5 rounded-full text-xs font-medium bg-accent/15 text-accent border border-accent/25 hover:bg-accent/25 transition-all cursor-pointer"
				>
					Load Build B in Builder
				</button>
			{/if}
		</div>
	{/if}

	<!-- Comparison table — shows even with just one build -->
	{#if hasSomeBuild && (damagesA?.stats || damagesB?.stats)}
		<Panel padding="sm">
			<div class="overflow-x-auto">
				<table class="w-full text-xs font-mono">
					<thead>
						<tr class="border-b border-border">
							<th class="text-left py-1.5 pr-3 text-text-muted font-normal w-1/3">Stat</th>
							<th class="text-right py-1.5 px-2 text-text-secondary font-medium">{nameA}</th>
							{#if showBoth}
								<th class="text-center py-1.5 px-2 text-text-muted font-normal w-24">Diff</th>
								<th class="text-right py-1.5 pl-2 text-text-secondary font-medium">{nameB}</th>
							{/if}
						</tr>
					</thead>
					<tbody>
						<!-- Damage section -->
						{#if damagesA || damagesB}
							{@render sectionHeader('Damage')}
							{#if damagesA?.melee || damagesB?.melee}
								{@render statRow(
									'Melee DPS',
									damagesA?.melee?.averageDps ?? 0,
									showBoth ? (damagesB?.melee?.averageDps ?? 0) : null,
									false
								)}
							{/if}
							{#each Array(spellCount) as _, i (i)}
								{@const sa = damagesA?.spells[i]}
								{@const sb = damagesB?.spells[i]}
								{@const name = damagesA?.spellNames[i] ?? damagesB?.spellNames[i] ?? `Spell ${i + 1}`}
								{@const costA = damagesA?.spellCosts[i]}
								{@const costB = showBoth ? damagesB?.spellCosts[i] : undefined}
								{@const isHeal = sa?.type === 'heal' || sb?.type === 'heal'}
								{@const aVal = isHeal ? (sa?.healAmount ?? 0) : (sa?.averageDamage ?? 0)}
								{@const bVal = isHeal ? (sb?.healAmount ?? 0) : (sb?.averageDamage ?? 0)}
								{@const costLabel = showBoth
									? ` (${costA?.toFixed(1) ?? '—'}/${costB?.toFixed(1) ?? '—'} ✦)`
									: costA !== undefined
										? ` (${costA.toFixed(1)} ✦)`
										: ''}
								{@render statRow(`${name}${costLabel}`, aVal, showBoth ? bVal : null, false)}
							{/each}
						{/if}

						<!-- Health & Sustain -->
						{#if damagesA?.stats || damagesB?.stats}
							{@render sectionHeader('Health & Sustain')}
							{@render statRow('HP', damagesA?.stats?.health ?? 0, showBoth ? (damagesB?.stats?.health ?? 0) : null, false)}
							{@render statRow('EHP', damagesA?.stats?.ehp ?? 0, showBoth ? (damagesB?.stats?.ehp ?? 0) : null, false)}
							{@render statRow(
								'Mana Regen',
								damagesA?.stats?.identifications['manaRegen'] ?? 0,
								showBoth ? (damagesB?.stats?.identifications['manaRegen'] ?? 0) : null,
								false
							)}
							{@render statRow(
								'Mana Steal',
								damagesA?.stats?.identifications['manaSteal'] ?? 0,
								showBoth ? (damagesB?.stats?.identifications['manaSteal'] ?? 0) : null,
								false
							)}
						{/if}

						<!-- Identifications -->
						{#if orderedIdKeys.length > 0}
							{@render sectionHeader('Identifications')}
							{#each orderedIdKeys as key (key)}
								{@render statRow(
									getStatDisplayName(key),
									damagesA?.stats?.identifications[key] ?? 0,
									showBoth ? (damagesB?.stats?.identifications[key] ?? 0) : null,
									isPercentageStat(key)
								)}
							{/each}
						{/if}
					</tbody>
				</table>
			</div>
		</Panel>
	{/if}

	{#if !hasSomeBuild}
		<Panel padding="lg">
			<p class="text-center text-text-muted text-sm">
				Paste a build hash above to view stats — add a second to compare side by side.
				<br />
				<span class="text-text-dim text-xs mt-1 block"
					>Accepts WynnExtras Builder (WPB1:) and WynnBuilder URL/hash formats.</span
				>
			</p>
		</Panel>
	{/if}
</div>
