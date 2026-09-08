<script lang="ts">
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import {
		mergeEquipmentStats,
		getStatDisplayName,
		applyRadianceBoost,
		getTomeSkillBonuses,
		getTomeIdentifications,
		STAT_ORDER_MAP,
		STAT_UNIT
	} from '$lib/calc/stats';
	import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '$lib/calc/atreeEffects';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import { ELEMENT_COLORS } from '$lib/theme/elements';
	import type { Element } from '$lib/data/items';
	import type { AbilityNode, AbilityNodeEffect } from '$lib/data/atree';
	import { getAdjustedAttackSpeedMultiplier } from '$lib/calc/damage';

	interface DefenseStat {
		element: Element;
		label: string;
		color: string;
		key: 'earthDefense' | 'thunderDefense' | 'waterDefense' | 'fireDefense' | 'airDefense';
	}

	const DEFENSE_STATS: DefenseStat[] = [
		{ element: 'earth', label: 'Earth', color: ELEMENT_COLORS.earth, key: 'earthDefense' },
		{ element: 'thunder', label: 'Thunder', color: ELEMENT_COLORS.thunder, key: 'thunderDefense' },
		{ element: 'water', label: 'Water', color: ELEMENT_COLORS.water, key: 'waterDefense' },
		{ element: 'fire', label: 'Fire', color: ELEMENT_COLORS.fire, key: 'fireDefense' },
		{ element: 'air', label: 'Air', color: ELEMENT_COLORS.air, key: 'airDefense' }
	];

	// Stats where negative values are beneficial (e.g. spell cost reduction)
	const NEGATIVE_IS_GOOD_STATS = new Set([
		'spellCostPct1',
		'spellCostPct2',
		'spellCostPct3',
		'spellCostPct4',
		'spellCostRaw1',
		'spellCostRaw2',
		'spellCostRaw3',
		'spellCostRaw4'
	]);

	const source = getDataSource();

	const weapon = $derived(buildStore.equipment.weapon);
	const weaponType = $derived(weapon?.type);

	// First pass: get item-based stats including skillBonuses (no skillPoints needed for this)
	const baseStats = $derived(
		mergeEquipmentStats(
			buildStore.equipment,
			buildStore.powders,
			buildStore.level,
			undefined,
			weaponType,
			undefined,
			dataStore.sets,
			undefined,
			undefined,
			undefined,
			source
		)
	);

	const tomeBonusSP = $derived(getTomeSkillBonuses(buildStore.tomes, dataStore.tomes));
	const totalTomeSP = $derived({
		strength: buildStore.guildTomeSkillPoints.strength + tomeBonusSP.strength,
		dexterity: buildStore.guildTomeSkillPoints.dexterity + tomeBonusSP.dexterity,
		intelligence: buildStore.guildTomeSkillPoints.intelligence + tomeBonusSP.intelligence,
		defense: buildStore.guildTomeSkillPoints.defense + tomeBonusSP.defense,
		agility: buildStore.guildTomeSkillPoints.agility + tomeBonusSP.agility
	});
	const effectiveSP = $derived({
		strength:
			buildStore.skillPoints.strength + baseStats.skillBonuses.strength + totalTomeSP.strength,
		dexterity:
			buildStore.skillPoints.dexterity + baseStats.skillBonuses.dexterity + totalTomeSP.dexterity,
		intelligence:
			buildStore.skillPoints.intelligence +
			baseStats.skillBonuses.intelligence +
			totalTomeSP.intelligence,
		defense: buildStore.skillPoints.defense + baseStats.skillBonuses.defense + totalTomeSP.defense,
		agility: buildStore.skillPoints.agility + baseStats.skillBonuses.agility + totalTomeSP.agility
	});

	// Tome identification stats for EHP/health (earthDefence, healthBonus, etc.)
	const tomeIds = $derived(getTomeIdentifications(buildStore.tomes, dataStore.tomes));

	// Defense multiplier from party buffs (reduces ehpDivisor = higher EHP)
	const buffDefMult = $derived.by(() => {
		const m: Record<string, number> = {};
		// WB keys: Potion (MAX for WarScream), Strength (additive for EmboldCry)
		if (buildStore.warScreamEnabled) m['Potion'] = 20;
		if (buildStore.emboldCryEnabled) m['Strength'] = 5;
		return m;
	});

	// Resolve active ability nodes
	const activeNodes = $derived.by(() => {
		const classKey = buildStore.classType.charAt(0).toUpperCase() + buildStore.classType.slice(1);
		const nodes = dataStore.atreeData[classKey] || [];
		const nodeById = new Map(nodes.map((n: AbilityNode) => [n.id, n]));
		return buildStore.activeAbilityNodes
			.map((id) => nodeById.get(id))
			.filter(Boolean) as AbilityNode[];
	});

	// Build aspect ability nodes (same pattern as SpellDisplay)
	const aspectNodes = $derived.by(() => {
		const classAspects = dataStore.aspectsByClass.get(buildStore.classType.toLowerCase()) || [];
		const aspectByName = new Map(classAspects.map((a) => [a.name, a]));
		const nodes: AbilityNode[] = [];
		buildStore.aspects.forEach((name, slotIdx) => {
			if (!name) return;
			const aspect = aspectByName.get(name);
			if (!aspect) return;
			const tierIdx =
				buildStore.aspectTiers[slotIdx] > 0
					? Math.min(aspect.tiers.length - 1, buildStore.aspectTiers[slotIdx] - 1)
					: 0;
			const tier = aspect.tiers[tierIdx];
			if (!tier) return;
			tier.abilities.forEach((ab, abilIdx) => {
				nodes.push({
					id: -(1000 + slotIdx * 100 + abilIdx),
					display_name: aspect.name,
					desc: tier.description,
					parents: [],
					dependencies: [],
					blockers: [],
					cost: 0,
					display: { row: 0, col: 0, icon: '' },
					properties: ab.properties as Record<string, unknown>,
					effects: ab.effects as AbilityNodeEffect[],
					base_abil: ab.base_abil
				});
			});
		});
		return nodes;
	});

	const allNodes = $derived([...activeNodes, ...aspectNodes]);

	// Non-toggle raw_stat id bonuses go BEFORE Radiance
	const rawStatIdBonuses = $derived(computeNonToggleRawStatIdBonuses(allNodes));

	// Resolve preScaleStats: item IDs + tome IDs + atree/aspect raw bonuses, then Radiance
	const preScaleStats = $derived.by(() => {
		const stats: Record<string, number> = { ...baseStats.identifications };
		for (const [k, v] of Object.entries(tomeIds)) {
			stats[k] = (stats[k] ?? 0) + v;
		}
		for (const [k, v] of Object.entries(rawStatIdBonuses)) {
			stats[k] = (stats[k] ?? 0) + v;
		}
		applyRadianceBoost(stats, buildStore.radianceEnabled, buildStore.divineHonorEnabled);
		return stats;
	});

	// Apply atree effects (now includes aspects via allNodes)
	const atreeResults = $derived(
		applyAtreeEffects(
			buildStore.classType,
			allNodes,
			preScaleStats,
			buildStore.atreeToggles,
			buildStore.atreeSliders
		)
	);

	// Combined defMult from atree + party buffs
	const combinedDefMult = $derived({ ...atreeResults.defMult, ...buffDefMult });

	// Merge tomeIds with toggle-based atree/aspect extraIdentifications
	const combinedExtraIds = $derived.by(() => {
		const combined = { ...tomeIds };
		for (const [k, v] of Object.entries(atreeResults.extraIdentifications ?? {})) {
			combined[k] = (combined[k] || 0) + v;
		}
		return combined;
	});

	// Full stats with EHP computed using effective skill points and combined defMult
	const stats = $derived(
		mergeEquipmentStats(
			buildStore.equipment,
			buildStore.powders,
			buildStore.level,
			effectiveSP,
			weaponType,
			combinedDefMult,
			dataStore.sets,
			buildStore.radianceEnabled,
			buildStore.divineHonorEnabled,
			combinedExtraIds,
			source
		)
	);

	// Build sorted identification list with min/max from equipped items.
	// Also tracks `raw` flag directly from item data (not from isPercentageStat).
	const identifications = $derived.by(() => {
		const idMins: Record<string, number> = {};
		const idMaxes: Record<string, number> = {};
		const idRaw: Record<string, boolean> = {};

		for (const item of Object.values(buildStore.equipment)) {
			if (!item) continue;
			for (const id of item.identifications) {
				idMins[id.name] = (idMins[id.name] || 0) + id.min;
				idMaxes[id.name] = (idMaxes[id.name] || 0) + id.max;
				idRaw[id.name] = id.raw === true; // consistent across items for the same stat
			}
		}

		return Object.keys(idMaxes)
			.filter((name) => idMaxes[name] !== 0 || idMins[name] !== 0)
			.map((name) => ({
				name,
				min: idMins[name] || 0,
				max: idMaxes[name] || 0,
				isRaw: idRaw[name] ?? false
			}))
			.sort((a, b) => {
				const ai = STAT_ORDER_MAP.get(a.name) ?? 9999;
				const bi = STAT_ORDER_MAP.get(b.name) ?? 9999;
				if (ai !== bi) return ai - bi;
				// Unknown stats: sort by abs value descending
				return Math.abs(b.max) - Math.abs(a.max);
			});
	});

	function derivedLinesFor(name: string, max: number): { label: string; value: string }[] {
		const derivedLines: { label: string; value: string }[] = [];
		if (name === 'lifeSteal' && max !== 0 && weapon) {
			const atkTier = stats.identifications?.rawAttackSpeed ?? 0;
			const speedMult = getAdjustedAttackSpeedMultiplier(weapon.attackSpeed || 'normal', atkTier);
			// Effective LS = EHP/HP * ls (WynnBuilder: defenseStats[1][0]/defenseStats[0] * ls)
			const effectiveLS = stats.health > 0 ? Math.round((stats.ehp / stats.health) * max) : 0;
			derivedLines.push({ label: 'Effective LS', value: `${effectiveLS}/3s` });
			// Life per hit = ls / 3 / baseDamageMultiplier[adjAtkSpd]
			const lifePerHit = Math.round(max / 3.0 / speedMult);
			derivedLines.push({ label: 'Life per hit', value: `${lifePerHit}` });
		}
		if (name === 'manaSteal' && max !== 0 && weapon) {
			const atkTier = stats.identifications?.rawAttackSpeed ?? 0;
			const speedMult = getAdjustedAttackSpeedMultiplier(weapon.attackSpeed || 'normal', atkTier);
			// Mana per hit = ms / 3 / baseDamageMultiplier[adjAtkSpd]
			const manaPerHit = Math.round((max / 3.0 / speedMult) * 10) / 10;
			derivedLines.push({ label: 'Mana per hit', value: `${manaPerHit}` });
		}
		return derivedLines;
	}
</script>

<div class="flex flex-col gap-3">
	<!-- Health + EHP -->
	<Panel padding="sm">
		<div class="flex items-center justify-between">
			<div class="flex items-center gap-2">
				<svg width="16" height="16" viewBox="0 0 16 16" fill="#FF5555">
					<path
						d="M8 14s-5.5-3.5-5.5-7.5C2.5 4 4.5 2.5 6 2.5c1 0 1.7.5 2 1 .3-.5 1-1 2-1 1.5 0 3.5 1.5 3.5 4C13.5 10.5 8 14 8 14z"
					/>
				</svg>
				<span class="font-mono text-2xl font-bold text-text-primary tabular-nums"
					>{stats.health.toLocaleString()}</span
				>
				<span class="text-sm text-text-muted">HP</span>
			</div>
			<div class="flex items-center gap-2">
				<span class="font-mono text-2xl font-bold text-accent tabular-nums"
					>{stats.ehp.toLocaleString()}</span
				>
				<span class="text-sm text-text-muted">EHP</span>
			</div>
		</div>
		{#if stats.hpr !== 0}
			<div class="mt-1 flex items-center justify-between border-t border-white/[0.08] pt-1">
				<div class="flex items-center gap-2">
					<span class="text-xs text-text-muted">HPR</span>
					<span class="font-mono text-xs" style="color: {stats.hpr > 0 ? '#55FF55' : '#FF5555'};">
						{stats.hpr > 0 ? '+' : ''}{stats.hpr}/s
					</span>
				</div>
				<div class="flex items-center gap-2">
					<span class="text-xs text-text-muted">EHPR</span>
					<span class="font-mono text-xs" style="color: {stats.ehpr > 0 ? '#55FF55' : '#FF5555'};">
						{stats.ehpr > 0 ? '+' : ''}{stats.ehpr}/s
					</span>
				</div>
			</div>
		{/if}
	</Panel>

	<!-- Defense -->
	<Panel padding="sm">
		<div class="mb-2 text-xs tracking-wider text-text-muted uppercase">Defense</div>
		<div class="rounded-lg bg-white/[0.02] p-2">
			<div class="grid grid-cols-1 gap-1.5">
				{#each DEFENSE_STATS as def (def.element)}
					{@const value = stats[def.key]}
					<div class="flex items-center justify-between">
						<div class="flex items-center gap-2">
							<span class="h-2 w-2 shrink-0 rounded-full" style="background-color: {def.color};"
							></span>
							<span class="text-xs text-text-secondary">{def.label}</span>
						</div>
						<span
							class="font-mono text-xs"
							style="color: {value > 0
								? '#55FF55'
								: value < 0
									? '#FF5555'
									: 'var(--color-text-muted)'};"
						>
							{value > 0 ? '+' : ''}{value}
						</span>
					</div>
				{/each}
			</div>
		</div>
	</Panel>

	<!-- Identifications -->
	<Panel padding="sm">
		<div class="mb-2 text-xs tracking-wider text-text-muted uppercase">Identifications</div>
		{#if identifications.length === 0}
			<div class="py-6 text-center text-sm text-text-muted">Equip items to see identifications</div>
		{:else}
			<div class="max-h-[480px] overflow-y-auto pr-1">
				{#each identifications as { name, min, max, isRaw }, index (name)}
					{@const displayName = getStatDisplayName(name)}
					{@const invertColor = NEGATIVE_IS_GOOD_STATS.has(name)}
					{@const isGood = invertColor ? max < 0 : max > 0}
					{@const suffix = STAT_UNIT[name] ?? (isRaw ? '' : '%')}
					{@const hasRange = min !== max}
					{@const derivedLines = derivedLinesFor(name, max)}
					<div class={index % 2 === 0 ? 'rounded-sm bg-white/[0.02]' : ''}>
						<div class="flex items-center justify-between px-1.5 py-1">
							<span class="mr-2 truncate text-xs text-text-secondary">{displayName}</span>
							<div class="flex shrink-0 items-center gap-1">
								{#if hasRange}
									<span class="font-mono text-[10px]" style="color: var(--color-text-dim);"
										>{min > 0 ? '+' : ''}{min}{suffix}</span
									>
									<span class="text-[10px] text-text-dim">~</span>
								{/if}
								<span
									class="font-mono text-xs font-semibold"
									style="color: {isGood ? '#55FF55' : '#FF5555'};"
								>
									{max > 0 ? '+' : ''}{max}{suffix}
								</span>
							</div>
						</div>
						{#each derivedLines as d (d.label)}
							<div class="flex items-center justify-between px-1.5 py-1 pl-3">
								<span class="mr-2 truncate text-[10px] text-text-dim">{d.label}</span>
								<span
									class="font-mono text-[10px] font-semibold"
									style="color: {isGood ? '#55FF55' : '#FF5555'};">{d.value}</span
								>
							</div>
						{/each}
					</div>
				{/each}
			</div>
		{/if}
	</Panel>
</div>
