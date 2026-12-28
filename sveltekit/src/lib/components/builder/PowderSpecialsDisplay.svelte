<script lang="ts">
	import { buildStore, EQUIPMENT_SLOTS, type EquipmentSlot, type PowderAssignment } from '$lib/stores/buildStore.svelte';
	import { mergeEquipmentStats, getTomeSkillBonuses, getTomeIdentifications, applyRadianceBoost } from '$lib/calc/stats';
	import { applyAtreeEffects } from '$lib/calc/atreeEffects';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import type { DataSource } from '$lib/stores/dataStore.svelte';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import type { Element } from '$lib/data/items';
	import type { AbilityNode } from '$lib/data/atree';
	import { getPowderSpecialPowerIndex, getPowderSpecialForElement } from '$lib/data/powders';
	import { calculatePowderSpecialDamage, getCraftedIngredientPowderPids } from '$lib/calc/damage';
	import { ELEMENT_COLORS } from '$lib/theme/elements';

	interface ActiveSpecial {
		element: Element;
		slot: EquipmentSlot;
		powerIndex: number;
		isWeapon: boolean;
	}

	function getActiveSpecials(
		powders: Record<EquipmentSlot, PowderAssignment[]>,
		source?: DataSource
	): ActiveSpecial[] {
		const actives: ActiveSpecial[] = [];
		for (const slot of EQUIPMENT_SLOTS) {
			const slotPowders = powders[slot];
			if (!slotPowders || slotPowders.length < 2) continue;
			const byElement: Record<string, PowderAssignment[]> = {};
			for (const p of slotPowders) {
				(byElement[p.element] ??= []).push(p);
			}
			for (const [element, ps] of Object.entries(byElement) as [Element, PowderAssignment[]][]) {
				if (ps.length < 2) continue;
				const sorted = ps.map((p) => p.tier).sort((a, b) => b - a);
				const powerIdx = getPowderSpecialPowerIndex(sorted[0], sorted[1], source);
				if (powerIdx < 0) continue;
				actives.push({ element, slot, powerIndex: powerIdx, isWeapon: slot === 'weapon' });
			}
		}
		return actives;
	}

	const source = getDataSource();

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
	const tomeIds = $derived(getTomeIdentifications(buildStore.tomes, dataStore.tomes));
	const effectiveSP = $derived({
		strength: buildStore.skillPoints.strength + baseStats.skillBonuses.strength + buildStore.guildTomeSkillPoints.strength + tomeBonusSP.strength,
		dexterity:
			buildStore.skillPoints.dexterity + baseStats.skillBonuses.dexterity + buildStore.guildTomeSkillPoints.dexterity + tomeBonusSP.dexterity,
		intelligence:
			buildStore.skillPoints.intelligence +
			baseStats.skillBonuses.intelligence +
			buildStore.guildTomeSkillPoints.intelligence +
			tomeBonusSP.intelligence,
		defense: buildStore.skillPoints.defense + baseStats.skillBonuses.defense + buildStore.guildTomeSkillPoints.defense + tomeBonusSP.defense,
		agility: buildStore.skillPoints.agility + baseStats.skillBonuses.agility + buildStore.guildTomeSkillPoints.agility + tomeBonusSP.agility
	});

	const atreeResults = $derived.by(() => {
		const classKey = buildStore.classType.charAt(0).toUpperCase() + buildStore.classType.slice(1);
		const nodes = dataStore.atreeData[classKey] || [];
		const nodeById = new Map(nodes.map((n: AbilityNode) => [n.id, n]));
		const activeNodes = buildStore.activeAbilityNodes.map((id) => nodeById.get(id)).filter(Boolean) as AbilityNode[];
		const preScaleStats: Record<string, number> = { ...baseStats.identifications };
		// Tome IDs go before Radiance (matching SpellDisplay pipeline order)
		for (const [k, v] of Object.entries(tomeIds)) {
			preScaleStats[k] = (preScaleStats[k] ?? 0) + v;
		}
		applyRadianceBoost(preScaleStats, buildStore.radianceEnabled, buildStore.divineHonorEnabled);
		return applyAtreeEffects(buildStore.classType, activeNodes, preScaleStats, buildStore.atreeToggles, buildStore.atreeSliders);
	});

	const mergedIdentifications = $derived.by(() => {
		const stats = mergeEquipmentStats(
			buildStore.equipment,
			buildStore.powders,
			buildStore.level,
			effectiveSP,
			weaponType,
			atreeResults.defMult,
			dataStore.sets,
			buildStore.radianceEnabled,
			buildStore.divineHonorEnabled,
			tomeIds,
			source
		);
		const merged: Record<string, number> = { ...stats.identifications };
		for (const [key, val] of Object.entries(atreeResults.extraIdentifications || {})) {
			merged[key] = (merged[key] || 0) + val;
		}
		return merged;
	});

	const activeSpecials = $derived(getActiveSpecials(buildStore.powders, source));

	const weaponSpecialDamages = $derived.by(() => {
		const results = new Map<number, ReturnType<typeof calculatePowderSpecialDamage>>();
		if (!weapon) return results;
		const ingredPowders = getCraftedIngredientPowderPids(weapon);
		for (let i = 0; i < activeSpecials.length; i++) {
			const s = activeSpecials[i];
			if (!s.isWeapon) continue;
			const dmg = calculatePowderSpecialDamage(
				weapon,
				effectiveSP,
				mergedIdentifications,
				buildStore.powders.weapon,
				s.element,
				s.powerIndex,
				atreeResults.damMult,
				ingredPowders,
				source
			);
			if (dmg) results.set(i, dmg);
		}
		return results;
	});
</script>

{#if activeSpecials.length === 0}
	<p class="text-sm text-text-muted text-center py-4">
		No active powder specials (need 2+ same-element T4+ powders in a slot)
	</p>
{:else}
	<div class="flex flex-col gap-2 mt-3 pt-3 border-t border-white/[0.08]">
		<div class="text-xs text-text-muted uppercase tracking-wider">Powder Specials</div>
		{#each activeSpecials as s, i (i)}
			{@const specialData = getPowderSpecialForElement(s.element, source)}
			{#if specialData}
				{@const color = ELEMENT_COLORS[s.element]}
				{@const name = s.isWeapon ? specialData.weaponName : specialData.armorName}
				{@const effects = s.isWeapon ? specialData.weaponEffects : specialData.armorEffects}
				{@const pi = s.powerIndex}
				{@const dmg = weaponSpecialDamages.get(i)}
				<div class="flex items-start gap-2">
					<span class="w-[3px] self-stretch rounded-full shrink-0 mt-0.5" style="background-color: {color};"></span>
					<div class="min-w-0 flex-1">
						<span class="text-xs font-medium" style="color: {color};">{name}</span>
						{#each effects as eff (eff.label)}
							<div class="flex items-center justify-between">
								<span class="text-[10px] text-text-dim">{eff.label}</span>
								<span class="text-[10px] font-mono text-text-secondary">{eff.values[pi]}{eff.suffix || ''}</span>
							</div>
						{/each}
						{#if dmg}
							<div class="mt-1 pt-1 border-t border-white/[0.08]">
								<div class="flex items-center justify-between">
									<span class="text-[10px] text-text-dim">Average</span>
									<span class="text-[10px] font-mono text-yellow-300">{dmg.average.toFixed(0)}</span>
								</div>
								<div class="flex items-center justify-between">
									<span class="text-[10px] text-text-dim">Non-Crit Avg</span>
									<span class="text-[10px] font-mono text-text-secondary">{dmg.nonCritAverage.toFixed(0)}</span>
								</div>
								<div class="flex items-center justify-between">
									<span class="text-[10px] text-text-dim">Crit Average</span>
									<span class="text-[10px] font-mono text-yellow-400">{dmg.critAverage.toFixed(0)}</span>
								</div>
							</div>
						{/if}
						{#if !s.isWeapon && specialData.armorDescription}
							<span class="text-[10px] text-text-dim block">{specialData.armorDescription}</span>
						{/if}
					</div>
				</div>
			{/if}
		{/each}
	</div>
{/if}
