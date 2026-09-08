// Shared "import current builder state into the solver" logic — used by
// SolverConfig.svelte's button, SolverEquipment.svelte's slot search close
// handler, and SolverAbilityTree.svelte's node-change re-import effect.

import { buildStore } from '$lib/stores/buildStore.svelte';
import { dataStore } from '$lib/stores/dataStore.svelte';
import { solverStore } from '$lib/stores/solverStore.svelte';
import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '$lib/calc/atreeEffects';
import { getTomeIdentifications, getTomeSkillBonuses } from '$lib/calc/stats';
import { buildBoostRegistryFromAtree, abilityNodesToMap } from '$lib/calc/boostRegistry';
import { extractHealthConfig } from '$lib/calc/manaSimulation';
import type { AbilityNode } from '$lib/data/atree';
import type { GuildTomeMode } from '$lib/calc/solverEngine';

export function handleImportFromBuilder(): boolean {
	const bs = buildStore;
	const atreeData = dataStore.atreeData;
	const tomes = dataStore.tomes;

	if (!bs.equipment.weapon) return false;

	// Resolve active nodes
	const classKey = bs.classType.charAt(0).toUpperCase() + bs.classType.slice(1);
	const allNodes: AbilityNode[] = (atreeData as Record<string, AbilityNode[]>)[classKey] ?? [];
	const nodeById = new Map(allNodes.map((n) => [n.id, n]));
	const activeNodes = bs.activeAbilityNodes.flatMap((id) => {
		const n = nodeById.get(id);
		return n ? [n] : [];
	});

	// Compute atree raw stat bonuses
	const atreeRawStatIds = computeNonToggleRawStatIdBonuses(activeNodes);

	// Compute pre-scale stats for stat_scaling
	const preScaleStats: Record<string, number> = {};
	const tomeIds = getTomeIdentifications(bs.tomes, tomes);
	const tomeSP = getTomeSkillBonuses(bs.tomes, tomes);
	for (const [k, v] of Object.entries(atreeRawStatIds)) preScaleStats[k] = (preScaleStats[k] || 0) + v;
	for (const [k, v] of Object.entries(tomeIds)) preScaleStats[k] = (preScaleStats[k] || 0) + v;

	// Apply atree effects
	const atreeResult = applyAtreeEffects(bs.classType, activeNodes, preScaleStats, bs.atreeToggles, bs.atreeSliders);

	// Detect guild tome mode
	const gtTotal = Object.values(bs.guildTomeSkillPoints).reduce((a, b) => a + b, 0);
	let guildTomeMode: GuildTomeMode = 'off';
	if (gtTotal >= 25) guildTomeMode = 'rainbow';
	else if (gtTotal >= 20) guildTomeMode = 'standard';

	const buildName = bs.customBuildName || bs.buildName || '';

	// Build boost registry from atree
	const boostRegistry = buildBoostRegistryFromAtree(activeNodes);

	// Build health config for Blood Pact / buff states
	const atreeMap = abilityNodesToMap(activeNodes);
	const healthConfig = extractHealthConfig(atreeMap);

	// Collect active major IDs from equipped items
	const activeMajorIDs = new Set<string>();
	for (const item of Object.values(bs.equipment)) {
		if (item?.majorIds) {
			for (const mid of item.majorIds) activeMajorIDs.add(mid);
		}
	}

	solverStore.importFromBuilder({
		classType: bs.classType,
		level: bs.level,
		weapon: bs.equipment.weapon,
		weaponPowders: bs.powders.weapon || [],
		buildName,
		radianceEnabled: bs.radianceEnabled,
		divineHonorEnabled: bs.divineHonorEnabled,
		warScreamEnabled: bs.warScreamEnabled,
		emboldCryEnabled: bs.emboldCryEnabled,
		vengefulSpiritEnabled: bs.vengefulSpiritEnabled,
		fortitudeEnabled: bs.fortitudeEnabled,
		eldritchCallEnabled: bs.eldritchCallEnabled,
		spells: atreeResult.spells,
		meleeSpell: atreeResult.meleeSpell,
		extraIdentifications: atreeResult.extraIdentifications,
		damMult: atreeResult.damMult,
		defMult: atreeResult.defMult,
		healMult: atreeResult.healMult,
		atreeRawStatIds,
		tomeIdentifications: tomeIds,
		tomeSkillBonuses: tomeSP,
		guildTomeMode,
		boostRegistry,
		healthConfig,
		atreeMerged: atreeMap,
		activeMajorIDs
	});

	return true;
}
