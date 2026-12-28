<script lang="ts">
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import {
		mergeEquipmentStats,
		applyRadianceBoost,
		getTomeSkillBonuses,
		getTomeIdentifications
	} from '$lib/calc/stats';
	import {
		calculateMeleeDamage,
		calculateSpellDamage,
		calculateSpellCost,
		CLASS_SPELLS,
		getCraftedIngredientPowderPids,
		type DamageResult,
		type SpellDamageResult
	} from '$lib/calc/damage';
	import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '$lib/calc/atreeEffects';
	import { toggleInSet } from '$lib/utils/set';
	import { getPowderSpecialDataForSource, getPowderSpecialPowerIndex } from '$lib/data/powders';
	import Panel from '$lib/components/ui/Panel.svelte';
	import { ELEMENT_COLORS } from '$lib/theme/elements';
	import { getAttackSpeedDisplay } from '$lib/data/items';
	import type { Element, SkillPoints } from '$lib/data/items';
	import type { AbilityNode, AbilityNodeEffect } from '$lib/data/atree';

	interface ElementConfig {
		key: Element | 'neutral';
		label: string;
		color: string;
	}

	const ELEMENTS: ElementConfig[] = [
		{ key: 'neutral', label: 'Neutral', color: '#DDDDDD' },
		{ key: 'earth', label: 'Earth', color: ELEMENT_COLORS.earth },
		{ key: 'thunder', label: 'Thunder', color: ELEMENT_COLORS.thunder },
		{ key: 'water', label: 'Water', color: ELEMENT_COLORS.water },
		{ key: 'fire', label: 'Fire', color: ELEMENT_COLORS.fire },
		{ key: 'air', label: 'Air', color: ELEMENT_COLORS.air }
	];

	function formatDamageRange(min: number, max: number): string {
		if (min === 0 && max === 0) return '0';
		const fmt = (v: number) =>
			Number.isInteger(v)
				? v.toLocaleString()
				: v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
		return `${fmt(min)} - ${fmt(max)}`;
	}

	interface ElementDamages {
		neutral: { min: number; max: number };
		earth: { min: number; max: number };
		thunder: { min: number; max: number };
		water: { min: number; max: number };
		fire: { min: number; max: number };
		air: { min: number; max: number };
	}

	function pickElementDamages(d: DamageResult | SpellDamageResult): ElementDamages {
		return {
			neutral: d.neutral,
			earth: d.earth,
			thunder: d.thunder,
			water: d.water,
			fire: d.fire,
			air: d.air
		};
	}

	const source = getDataSource();

	let expandedSpells = $state<Set<string>>(new Set());

	function toggleExpand(name: string) {
		expandedSpells = toggleInSet(expandedSpells, name);
	}

	const weapon = $derived(buildStore.equipment.weapon);
	const weaponType = $derived(weapon?.type);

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

	const effectiveSP = $derived<SkillPoints>({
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

	const activeNodes = $derived.by(() => {
		const classKey = buildStore.classType.charAt(0).toUpperCase() + buildStore.classType.slice(1);
		const nodes = dataStore.atreeData[classKey] || [];
		const nodeById = new Map(nodes.map((n) => [n.id, n]));
		return buildStore.activeAbilityNodes
			.map((id) => nodeById.get(id))
			.filter(Boolean) as AbilityNode[];
	});

	// Aspects: resolve selected aspects to their ability nodes (same merge pattern as WynnBuilder atree_merge)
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

	// allNodes = active atree nodes + aspect ability nodes (processed together like WynnBuilder)
	const allNodes = $derived([...activeNodes, ...aspectNodes]);

	// Tome identification stats: merged into pre_scale_agg BEFORE Radiance (same as WynnBuilder)
	const tomeIds = $derived(getTomeIdentifications(buildStore.tomes, dataStore.tomes));

	// Non-toggle raw_stat id bonuses go BEFORE Radiance (WynnBuilder: atree_raw_stats → pre_scale_agg → radiance_node)
	const rawStatIdBonuses = $derived(computeNonToggleRawStatIdBonuses(allNodes));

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

	const atreeApplied = $derived(
		applyAtreeEffects(
			buildStore.classType,
			allNodes,
			preScaleStats,
			buildStore.atreeToggles,
			buildStore.atreeSliders
		)
	);

	// Party buff + powder special damage multipliers added on top of atree damMult
	// WB key names: Potion (MAX for Fortitude/VengefulSpirit), Strength (additive for EmboldCry), Vulnerability (MAX for EldritchCall)
	const damMult = $derived.by(() => {
		const m: Record<string, number> = { ...(atreeApplied.damMult ?? {}) };
		if (buildStore.emboldCryEnabled) m['Strength'] = (m['Strength'] ?? 0) + 8;
		if (buildStore.vengefulSpiritEnabled || buildStore.fortitudeEnabled) {
			m['Potion'] = Math.max(
				m['Potion'] ?? 0,
				buildStore.vengefulSpiritEnabled ? 20 : 0,
				buildStore.fortitudeEnabled ? 40 : 0
			);
		}
		if (buildStore.eldritchCallEnabled) m['Vulnerability'] = Math.max(m['Vulnerability'] ?? 0, 15);
		// Weapon powder specials with "Damage Boost" (Courage, Curse, Wind Prison)
		const WEAPON_NAME_TO_ELEM_IDX: Record<string, number> = {
			Courage: 3,
			Curse: 2,
			'Wind Prison': 4
		};
		const ELEM_ORDER_PS: Element[] = ['earth', 'thunder', 'water', 'fire', 'air'];
		for (const [name, enabled] of Object.entries(buildStore.powderSpecialToggles)) {
			if (!enabled) continue;
			const elemIdx = WEAPON_NAME_TO_ELEM_IDX[name];
			if (elemIdx === undefined) continue;
			const special = getPowderSpecialDataForSource(source)[elemIdx];
			if (!special) continue;
			const boostEffect = special.weaponEffects.find((e) => e.label === 'Damage Boost');
			if (!boostEffect) continue;
			const weaponPowders = buildStore.powders.weapon || [];
			const elem = ELEM_ORDER_PS[elemIdx];
			const elemPowders = weaponPowders
				.filter((p) => p.element === elem)
				.map((p) => p.tier)
				.sort((a, b) => b - a);
			if (elemPowders.length < 2) continue;
			const powerIdx = getPowderSpecialPowerIndex(elemPowders[0], elemPowders[1], source);
			if (powerIdx < 0) continue;
			m[name] = (m[name] ?? 0) + boostEffect.values[powerIdx];
		}
		return m;
	});

	// Party defense buffs — WB keys: Potion (MAX for WarScream), Strength (additive for EmboldCry)
	const defMult = $derived.by(() => {
		const m: Record<string, number> = { ...(atreeApplied.defMult ?? {}) };
		if (buildStore.warScreamEnabled) m['Potion'] = Math.max(m['Potion'] ?? 0, 20);
		if (buildStore.emboldCryEnabled) m['Strength'] = (m['Strength'] ?? 0) + 5;
		return m;
	});

	const stats = $derived(
		mergeEquipmentStats(
			buildStore.equipment,
			buildStore.powders,
			buildStore.level,
			effectiveSP,
			weaponType,
			defMult,
			dataStore.sets,
			buildStore.radianceEnabled,
			buildStore.divineHonorEnabled,
			tomeIds,
			source
		)
	);

	const mergedIdentifications = $derived.by(() => {
		// Base: items + rawStatIdBonuses + Radiance (matches WynnBuilder's stat_agg pre-scaling input)
		const merged: Record<string, number> = { ...preScaleStats };
		for (const [key, val] of Object.entries(atreeApplied.extraIdentifications)) {
			merged[key] = (merged[key] || 0) + val;
		}
		// Armor powder special boosts: adds element-specific damage % (WB: {e}DamPct → our human-readable names)
		const ELEM_DAM_NAMES: Record<string, string> = {
			earth: 'earthDamage',
			thunder: 'thunderDamage',
			water: 'waterDamage',
			fire: 'fireDamage',
			air: 'airDamage'
		};
		for (const [elem, val] of Object.entries(buildStore.armorPowderBoosts)) {
			if (!val) continue;
			const idName = ELEM_DAM_NAMES[elem];
			if (idName) merged[idName] = (merged[idName] || 0) + val;
		}
		return merged;
	});

	const healMult = $derived.by(() => {
		const combined: Record<string, number> = { ...(atreeApplied.healMult ?? {}) };
		const healPct = mergedIdentifications['healingBonus'] || 0;
		if (healPct) combined['item'] = (combined['item'] ?? 0) + healPct;
		return combined;
	});

	const ingredientPowders = $derived(getCraftedIngredientPowderPids(weapon));

	const meleeDamage = $derived.by((): DamageResult | null => {
		if (!weapon) return null;
		return calculateMeleeDamage(
			weapon,
			effectiveSP,
			mergedIdentifications,
			buildStore.powders.weapon,
			damMult,
			ingredientPowders,
			atreeApplied.meleeSpell ?? undefined,
			source
		);
	});

	const spells = $derived(
		atreeApplied.spells.length > 0 ? atreeApplied.spells : CLASS_SPELLS[buildStore.classType] || []
	);

	const spellDamages = $derived.by((): (SpellDamageResult | null)[] => {
		if (!weapon) return spells.map(() => null);
		return spells.map((spell) =>
			calculateSpellDamage(
				spell,
				weapon,
				effectiveSP,
				mergedIdentifications,
				buildStore.powders.weapon,
				damMult,
				stats.health,
				healMult,
				ingredientPowders,
				source
			)
		);
	});

	const spellCosts = $derived(
		spells.map((spell) =>
			calculateSpellCost(
				spell.base_spell,
				buildStore.classType,
				effectiveSP,
				mergedIdentifications,
				spell.manaCost || undefined
			)
		)
	);

	const meleeExpanded = $derived(expandedSpells.has('__melee__'));
</script>

{#snippet chevron(expanded: boolean)}
	<svg
		width="12"
		height="12"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		class="transition-transform duration-200 {expanded ? 'rotate-180' : ''}"
	>
		<polyline points="6 9 12 15 18 9" />
	</svg>
{/snippet}

{#snippet conversionChips(conversions: [number, number, number, number, number, number])}
	{@const chips = ELEMENTS.map((elem, i) => ({ elem, pct: conversions[i] })).filter((c) => c.pct)}
	{#if chips.length > 0}
		<span class="flex items-center gap-1.5 text-[10px]">
			{#each chips as { elem, pct } (elem.key)}
				<span class="font-mono" style="color: {elem.color};">{pct}%</span>
			{/each}
		</span>
	{/if}
{/snippet}

{#snippet expandedDamageDetail(
	damages: ElementDamages,
	totalMin: number,
	totalMax: number,
	critTotalMin: number,
	critTotalMax: number,
	averageDamage: number,
	averageClass: string,
	subPartName: string | undefined,
	subPartAverage: number | undefined
)}
	<div class="mt-2 space-y-2 border-t border-white/[0.08] pt-2">
		<!-- Average -->
		<div class="flex items-center justify-between">
			<span class="text-xs text-text-muted">Average</span>
			<span class="font-mono text-xs {averageClass}">{averageDamage.toFixed(2)}</span>
		</div>

		<!-- Sub-part (e.g. per-tick or DPS for multi-tick spells like Blood Sorrow) -->
		{#if subPartName && subPartAverage !== undefined}
			<div class="flex items-center justify-between">
				<span class="text-xs text-text-muted">{subPartName}</span>
				<span class="font-mono text-xs text-text-primary">{subPartAverage.toFixed(2)}</span>
			</div>
		{/if}

		<!-- Non-Crit -->
		<div>
			<div class="flex items-center justify-between">
				<span class="text-xs text-text-muted">Non-Crit Average</span>
				<span class="font-mono text-xs text-text-primary"
					>{((totalMin + totalMax) / 2).toFixed(2)}</span
				>
			</div>
			<div class="mt-1 ml-2 space-y-0.5">
				{#each ELEMENTS as elem (elem.key)}
					{@const dmg = damages[elem.key as keyof ElementDamages]}
					{#if dmg && !(dmg.min === 0 && dmg.max === 0)}
						<div class="flex items-center gap-2">
							<span
								class="h-1.5 w-1.5 shrink-0 rounded-full"
								style="background-color: {elem.color};"
							></span>
							<span class="shrink-0 text-[11px]" style="color: {elem.color};">{elem.label}</span>
							<span class="ml-auto font-mono text-[11px] text-text-secondary"
								>{formatDamageRange(dmg.min, dmg.max)}</span
							>
						</div>
					{/if}
				{/each}
			</div>
		</div>

		<!-- Crit -->
		<div class="flex items-center justify-between">
			<span class="text-xs text-text-muted">Crit Average</span>
			<span class="font-mono text-xs text-yellow-400"
				>{((critTotalMin + critTotalMax) / 2).toFixed(2)}</span
			>
		</div>
		<div class="flex items-center justify-between">
			<span class="text-xs text-text-muted">Crit Range</span>
			<span class="font-mono text-xs text-yellow-400"
				>{formatDamageRange(critTotalMin, critTotalMax)}</span
			>
		</div>
	</div>
{/snippet}

<div class="flex flex-col gap-3">
	{#if !weapon}
		<Panel padding="sm">
			<div class="py-6 text-center text-sm text-text-muted">
				Equip a weapon to see damage calculations
			</div>
		</Panel>
	{:else}
		<!-- Melee — collapsed: Average DPS, Attack Speed, Per Hit -->
		<Panel padding="sm" hoverable>
			<div
				class="flex cursor-pointer items-center justify-between select-none"
				onclick={() => toggleExpand('__melee__')}
				role="button"
				tabindex="0"
				onkeydown={(e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						toggleExpand('__melee__');
					}
				}}
			>
				<div class="flex items-center gap-2">
					<span class="text-sm font-semibold text-text-primary">Melee</span>
					{#if meleeDamage}
						<span class="text-xs text-text-muted"
							>{getAttackSpeedDisplay(meleeDamage.attackSpeed)}</span
						>
					{/if}
				</div>
				<div class="flex items-center gap-3">
					{#if meleeDamage}
						<span class="font-mono text-sm text-accent"
							>{meleeDamage.averageDps.toFixed(2)} DPS</span
						>
					{/if}
					<span class="text-text-muted">{@render chevron(meleeExpanded)}</span>
				</div>
			</div>
			{#if meleeDamage && !meleeExpanded}
				<div class="mt-1 flex items-center justify-between">
					<span class="text-xs text-text-muted">Per Hit</span>
					<span class="font-mono text-xs text-text-secondary"
						>{meleeDamage.averageDamage.toFixed(2)}</span
					>
				</div>
			{/if}
			{#if meleeDamage && meleeExpanded}
				{@render expandedDamageDetail(
					pickElementDamages(meleeDamage),
					meleeDamage.totalMin,
					meleeDamage.totalMax,
					meleeDamage.critTotalMin,
					meleeDamage.critTotalMax,
					meleeDamage.averageDamage,
					'text-accent',
					undefined,
					undefined
				)}
			{/if}
			{#if !meleeDamage}
				<div class="py-4 text-center text-sm text-text-muted">No damage data available</div>
			{/if}
		</Panel>

		<!-- Spells — collapsed: single average number -->
		{#each spells as spell, i (spell.name)}
			{@const sd = spellDamages[i]}
			{@const cost = spellCosts[i]}
			{@const isExpanded = expandedSpells.has(spell.name)}
			{@const isHeal = !!(sd && sd.type === 'heal' && sd.healAmount > 0)}
			{@const sideHeal = sd && !isHeal && sd.healAmount > 0 ? sd.healAmount : 0}
			<Panel padding="sm" hoverable>
				<div
					class="flex cursor-pointer items-center justify-between select-none"
					onclick={() => toggleExpand(spell.name)}
					role="button"
					tabindex="0"
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							toggleExpand(spell.name);
						}
					}}
				>
					<div class="flex items-center gap-2">
						<span class="text-sm font-semibold text-text-primary">{spell.name}</span>
						{#if spell.base_spell > 0}
							<span
								title="Mana cost"
								class="rounded border border-water/25 bg-water/10 px-1.5 py-0.5 font-mono text-[10px] text-water"
							>
								✦ {cost.toFixed(2)}
							</span>
						{/if}
						{#if sd && !isHeal}
							{@render conversionChips(sd.conversions)}
						{/if}
					</div>
					<div class="flex items-center gap-3">
						{#if isHeal && sd}
							<span class="font-mono text-sm text-green-400"
								>{Math.round(sd.healAmount).toLocaleString()} HP</span
							>
						{:else if sd && sd.totalMax > 0}
							<span class="font-mono text-sm text-red-400">{sd.averageDamage.toFixed(2)}</span>
							{#if sideHeal > 0}
								<span class="font-mono text-sm text-green-400"
									>+{Math.round(sideHeal).toLocaleString()} HP</span
								>
							{/if}
						{:else}
							<span class="text-xs text-text-dim"
								>{sd && sd.spellMultiplier === 0 ? 'Utility' : 'No damage'}</span
							>
						{/if}
						<span class="text-text-muted">{@render chevron(isExpanded)}</span>
					</div>
				</div>

				{#if isExpanded && sd && sd.totalMax > 0 && !isHeal}
					{@render expandedDamageDetail(
						pickElementDamages(sd),
						sd.totalMin,
						sd.totalMax,
						sd.critTotalMin,
						sd.critTotalMax,
						sd.averageDamage,
						'text-red-400',
						sd.subPartName,
						sd.subPartAverage
					)}
					{#if sideHeal > 0}
						<div class="mt-2 flex items-center justify-between border-t border-white/[0.08] pt-2">
							<span class="text-xs text-text-muted">Heal Amount</span>
							<span class="font-mono text-xs text-green-400"
								>{Math.round(sideHeal).toLocaleString()} HP</span
							>
						</div>
					{/if}
				{/if}
				{#if isExpanded && isHeal && sd}
					<div class="mt-2 border-t border-white/[0.08] pt-2">
						<div class="flex items-center justify-between">
							<span class="text-xs text-text-muted">Heal Amount</span>
							<span class="font-mono text-xs text-green-400"
								>{Math.round(sd.healAmount).toLocaleString()} HP</span
							>
						</div>
					</div>
				{/if}
			</Panel>
		{/each}
	{/if}
</div>
