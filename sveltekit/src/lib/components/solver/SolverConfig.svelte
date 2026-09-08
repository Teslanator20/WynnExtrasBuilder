<script lang="ts">
	import { buildStore } from '$lib/stores/buildStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { solverStore } from '$lib/stores/solverStore.svelte';
	import { page } from '$app/stores';
	import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '$lib/calc/atreeEffects';
	import { getTomeIdentifications, getTomeSkillBonuses, getMaxSkillPoints } from '$lib/calc/stats';
	import type { AbilityNode } from '$lib/data/atree';
	import type { BuildDirections, StatThreshold, RollGroups } from '$lib/calc/solverEngine';
	import {
		extractWynnBuilderHash,
		decodeWynnBuilderHash,
		decodeWBAtreeBits,
		decodeWPBHash,
		decodeSolverParams,
		getRestrictionStatKey
	} from '$lib/calc/encoding';
	import { reconstructCraftedItem } from '$lib/calc/crafting';
	import { optimizeSkillPoints } from '$lib/calc/skillpoints';
	import { getGameConstants } from '$lib/data/powders';
	import type { TomeSlot } from '$lib/data/tomes';
	import type { Element } from '$lib/data/items';
	import Panel from '$lib/components/ui/Panel.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import { RARITY_COLORS } from '$lib/theme/colors';
	import { handleImportFromBuilder } from './solverImport';

	const CLASS_LABELS: Record<string, string> = {
		warrior: 'Warrior',
		archer: 'Archer',
		mage: 'Mage',
		assassin: 'Assassin',
		shaman: 'Shaman'
	};

	const OUR_SLOTS = [
		'helmet',
		'chestplate',
		'leggings',
		'boots',
		'weapon',
		'ring1',
		'ring2',
		'bracelet',
		'necklace'
	] as const;

	/**
	 * Import a WynnBuilder URL/hash directly into the builder store,
	 * then pull into the solver. Returns true on success.
	 */
	function handleImportFromURL(input: string): string | true {
		const bs = buildStore;
		const ds = dataStore;

		if (input.trim().startsWith('WPB1:')) {
			const r = decodeWPBHash(input.trim());
			if (!r) return 'Could not decode WPB hash';
		}

		const extracted = extractWynnBuilderHash(input.trim());
		if (!extracted) return 'Could not parse URL';

		// Auto-redirect if data source doesn't match current page
		const isLegacyPage = window.location.pathname.includes('/legacy');
		if (!extracted.isBeta && isLegacyPage) {
			sessionStorage.setItem('solver_pending_import', input.trim());
			window.location.href = '/solver';
			return true;
		}

		const result = decodeWynnBuilderHash(extracted.hash, extracted.isBeta);
		if (!result) return 'Could not decode build hash';

		let detectedClass = bs.classType;
		const weaponId = result.itemIds[4];
		if (weaponId !== null) {
			const weaponItem = ds.getItemById(weaponId);
			if (weaponItem?.classReq) detectedClass = weaponItem.classReq;
		}
		if (result.detectedClassType) detectedClass = result.detectedClassType;

		bs.setClass(detectedClass);
		bs.setLevel(result.level, getGameConstants(result.dataSource).maxLevel);

		for (const slot of OUR_SLOTS) bs.setEquipment(slot, null);

		let weaponName: string | undefined;
		const weaponCraftedSrc = result.craftedSourceData?.[4];
		if (weaponCraftedSrc) {
			try {
				const item = reconstructCraftedItem(weaponCraftedSrc, ds.recipes, ds.ingredients);
				weaponName = item?.displayName ?? item?.name;
			} catch {
				/* ignore */
			}
		} else if (weaponId !== null) {
			const item = ds.getItemById(weaponId);
			weaponName = item?.displayName ?? item?.name;
		}

		for (let i = 0; i < 9; i++) {
			const slot = OUR_SLOTS[i];
			const craftedSrc = result.craftedSourceData?.[i];
			const itemId = result.itemIds[i];
			if (craftedSrc) {
				try {
					const prefix = i !== 4 ? weaponName : undefined;
					const item = reconstructCraftedItem(craftedSrc, ds.recipes, ds.ingredients, prefix);
					if (item) {
						bs.saveCraftedItem(item);
						bs.setEquipment(slot, item);
						bs.setCraftedSource(slot, craftedSrc);
						if (result.powders[i]?.length > 0)
							bs.setPowders(slot, result.powders[i] as { element: Element; tier: number }[]);
					}
				} catch {
					/* ignore */
				}
			} else if (itemId !== null) {
				const item = ds.getItemById(itemId);
				if (item) {
					bs.setEquipment(slot, item);
					if (result.powders[i]?.length > 0)
						bs.setPowders(slot, result.powders[i] as { element: Element; tier: number }[]);
				}
			}
		}

		// Aspects
		if (result.aspectIds?.some((a) => a !== null)) {
			const classAspectsData = ds.aspects.filter((a) => a.class === detectedClass);
			const idToName = new Map(classAspectsData.map((a) => [a.id, a.name]));
			const aspectNames = result.aspectIds.map((entry) =>
				entry ? (idToName.get(entry.id) ?? null) : null
			);
			const tiers = result.aspectIds.map((entry) => (entry ? entry.tier : 0));
			bs.setAspects(aspectNames);
			bs.setAspectTiers(tiers);
		}

		// Tomes
		const TOME_SLOT_KEYS: TomeSlot[] = [
			'weapon_tome_1',
			'armor_tome_1',
			'guild_tome_1',
			'guild_tome_2',
			'guild_tome_3',
			'guild_tome_4',
			'guild_tome_5',
			'guild_tome_6',
			'guild_tome_7'
		];
		if (result.tomeIds?.some((t) => t !== null)) {
			const idToTome = new Map(ds.tomes.map((t) => [t.id, t.name]));
			for (let i = 0; i < TOME_SLOT_KEYS.length; i++) {
				const tomeId = result.tomeIds[i];
				const tomeName = tomeId !== null ? (idToTome.get(tomeId) ?? null) : null;
				bs.setTome(TOME_SLOT_KEYS[i], tomeName);
			}
		}

		// Ability tree
		if (result.atreeBits && result.atreeBits.length > 0) {
			const activeIds = decodeWBAtreeBits(result.atreeBits, detectedClass, ds.atreeData);
			if (activeIds.length > 0) bs.setActiveAbilityNodes(activeIds);
		}

		// Optimize skill points
		{
			const tomeSP = getTomeSkillBonuses(bs.tomes, ds.tomes);
			const guildSP = bs.guildTomeSkillPoints;
			bs.setSkillPoints(
				optimizeSkillPoints(bs.equipment, getMaxSkillPoints(result.level), {
					strength: guildSP.strength + tomeSP.strength,
					dexterity: guildSP.dexterity + tomeSP.dexterity,
					intelligence: guildSP.intelligence + tomeSP.intelligence,
					defense: guildSP.defense + tomeSP.defense,
					agility: guildSP.agility + tomeSP.agility
				})
			);
		}

		// Now import from builder into solver
		const ok = handleImportFromBuilder();
		if (!ok) return 'Build imported but weapon missing';

		// Apply solver params from URL if present
		if (extracted.solverParams) {
			const sp = decodeSolverParams(extracted.solverParams);
			if (sp) {
				const dirs: BuildDirections = {
					strength: !!(sp.dirEnabled & 1),
					dexterity: !!(sp.dirEnabled & 2),
					intelligence: !!(sp.dirEnabled & 4),
					defense: !!(sp.dirEnabled & 8),
					agility: !!(sp.dirEnabled & 16)
				};
				solverStore.setRollGroups(sp.rollGroups as RollGroups);
				solverStore.setBuildDirections(dirs);
				solverStore.setLevelMin(sp.lvlMin);
				solverStore.setLevelMax(sp.lvlMax);
				solverStore.setNoMajorIds(sp.nomaj);
				solverStore.setManaEnabled(!sp.manaDisabled);
				solverStore.setAllowDowntime(sp.dtime);

				if (sp.gtome === 1) solverStore.setGuildTomeMode('standard');
				else if (sp.gtome === 2) solverStore.setGuildTomeMode('rainbow');
				else solverStore.setGuildTomeMode('off');

				const thresholds: StatThreshold[] = [];
				for (const r of sp.restrictions) {
					const statKey = getRestrictionStatKey(r.statIndex);
					if (statKey) {
						thresholds.push({ stat: statKey, op: r.op === 0 ? 'ge' : 'le', value: r.value });
					}
				}
				solverStore.setThresholds(thresholds);

				if (sp.comboRows.length > 0) {
					const spells = solverStore.spells;
					const comboRows = sp.comboRows.map((row, i) => {
						const spellIndex = row.spellNodeId <= 4 ? row.spellNodeId : 0;
						const spell = spells.find((s) => s.base_spell === spellIndex);
						return {
							id: `decoded_${Date.now()}_${i}`,
							spellIndex,
							spellName: spellIndex === 0 ? 'Melee' : (spell?.name ?? `Spell ${spellIndex}`),
							qty: row.qty || 1,
							manaExcl: row.manaExcl,
							dmgExcl: row.dmgExcl,
							dpsHitsOverride: row.hasHits ? row.hits : undefined,
							castTime: row.castTime,
							delay: row.delay
						};
					});
					solverStore.setCombo(comboRows);
				}
			}
		}

		return true;
	}

	const POWDER_COLORS: Record<string, string> = {
		earth: '#00AA00',
		thunder: '#FFAA00',
		water: '#55AAFF',
		fire: '#FF5555',
		air: '#EEEEEE'
	};

	let pasteValue = $state('');
	let pasteError = $state('');
	const dataLoaded = $derived(dataStore.items.length > 0);

	// Auto-import pending URL after redirect (beta ↔ production)
	$effect(() => {
		if (!dataLoaded) return;
		const pending = sessionStorage.getItem('solver_pending_import');
		if (pending) {
			sessionStorage.removeItem('solver_pending_import');
			const result = handleImportFromURL(pending);
			if (result !== true) pasteError = typeof result === 'string' ? result : '';
		}
	});

	function handlePasteImport() {
		if (!pasteValue.trim()) return;
		pasteError = '';
		const result = handleImportFromURL(pasteValue.trim());
		if (result === true) {
			pasteValue = '';
		} else {
			pasteError = result;
		}
	}

	const activeNodes = $derived.by(() => {
		const classKey = buildStore.classType.charAt(0).toUpperCase() + buildStore.classType.slice(1);
		const allNodes: AbilityNode[] =
			(dataStore.atreeData as Record<string, AbilityNode[]>)[classKey] ?? [];
		const nodeById = new Map(allNodes.map((n) => [n.id, n]));
		return buildStore.activeAbilityNodes.flatMap((id) => {
			const n = nodeById.get(id);
			return n ? [n] : [];
		});
	});

	const archSummary = $derived.by(() => {
		if (activeNodes.length === 0) return null;
		const archetypes = new Map<string, number>();
		for (const node of activeNodes) {
			const arch = node.archetype || 'Base';
			archetypes.set(arch, (archetypes.get(arch) || 0) + 1);
		}
		return [...archetypes.entries()]
			.sort((a, b) => b[1] - a[1])
			.map(([name, count]) => `${name} ${count}`)
			.join(', ');
	});

	const isLegacyPath = $derived($page.url.pathname.includes('/legacy'));
</script>

{#if !solverStore.imported}
	<Panel padding="sm">
		<div class="py-6 text-center">
			<div class="mb-1 text-sm text-text-muted">Import your build to optimize it</div>
			<div class="mb-4 text-[11px] text-text-dim">
				The solver keeps your weapon &amp; ability tree fixed and finds the best armor + accessories
			</div>
			<Button
				variant="primary"
				onclick={() => handleImportFromBuilder()}
				disabled={!buildStore.equipment.weapon}
			>
				{buildStore.equipment.weapon ? 'Import from Builder' : 'No weapon in Builder'}
			</Button>

			<div class="mt-4 border-t border-border pt-3">
				<div class="mb-2 text-[10px] text-text-dim">Or paste a WynnBuilder URL</div>
				<div class="flex gap-1.5">
					<input
						type="text"
						bind:value={pasteValue}
						oninput={() => (pasteError = '')}
						onkeydown={(e) => e.key === 'Enter' && handlePasteImport()}
						placeholder="https://wynnbuilder.github.io/builder/#..."
						class="bg-bg-secondary flex-1 rounded border border-border px-2 py-1.5 text-[11px] text-text-primary placeholder-text-dim/50 focus:border-accent/40 focus:shadow-[var(--shadow-focus)] focus:outline-none"
					/>
					<Button
						variant="secondary"
						size="sm"
						onclick={handlePasteImport}
						disabled={!pasteValue.trim()}>Import</Button
					>
				</div>
				{#if pasteError}
					<div class="mt-1 text-[10px] text-red-400">{pasteError}</div>
				{/if}
			</div>

			{#if !buildStore.equipment.weapon}
				<div class="mt-2 text-[10px] text-text-dim">
					Go to /builder, equip a weapon and set up your ability tree first
				</div>
			{/if}
		</div>
	</Panel>
{:else}
	<Panel padding="sm">
		<div class="mb-2 flex items-center justify-between">
			<h3 class="text-xs tracking-wider text-text-muted uppercase">Imported Build</h3>
			<div class="flex gap-1">
				<Button variant="ghost" size="sm" onclick={() => handleImportFromBuilder()}
					>Re-import</Button
				>
			</div>
		</div>

		<!-- Build summary -->
		<div class="space-y-1.5">
			{#if solverStore.buildName}
				<div class="truncate text-sm font-medium text-text-primary">{solverStore.buildName}</div>
			{/if}
			<div class="flex items-center gap-3 text-xs">
				<span class="text-text-secondary"
					>{CLASS_LABELS[solverStore.classType] || solverStore.classType}</span
				>
				<span class="text-text-dim">Lv{solverStore.level}</span>
				{#if solverStore.guildTomeMode !== 'off'}
					<span class="text-text-dim">Guild: {solverStore.guildTomeMode}</span>
				{/if}
				<span
					class="rounded px-1.5 py-0.5 text-[10px] {isLegacyPath
						? 'bg-yellow-500/20 text-yellow-300'
						: 'bg-green-500/20 text-green-300'}"
				>
					{isLegacyPath ? 'LEGACY' : 'PROD'}
				</span>
			</div>
			{#if solverStore.weapon}
				<div class="flex items-center gap-1.5">
					<span class="text-[10px] text-text-dim">Weapon:</span>
					<span
						class="truncate text-xs font-medium"
						style="color: {RARITY_COLORS[solverStore.weapon.rarity] || '#fff'};"
					>
						{solverStore.weapon.name}
					</span>
					{#if solverStore.weaponPowders.length > 0}
						<span class="ml-1 flex gap-0.5">
							{#each solverStore.weaponPowders as p, i (i)}
								<span
									class="inline-block h-2 w-2 rounded-full"
									style="background-color: {POWDER_COLORS[p.element] || '#888'};"
									title={`${p.element} T${p.tier}`}
								></span>
							{/each}
						</span>
					{/if}
				</div>
			{/if}
			{#if solverStore.spells.length > 0}
				<div class="flex items-center gap-1.5">
					<span class="text-[10px] text-text-dim">Spells:</span>
					<span class="truncate text-[11px] text-text-muted"
						>{solverStore.spells.map((s) => s.name).join(', ')}</span
					>
				</div>
			{/if}
			{#if archSummary}
				<div class="flex items-center gap-1.5">
					<span class="text-[10px] text-text-dim">Atree:</span>
					<span class="truncate text-[11px] text-text-muted"
						>{activeNodes.length} nodes ({archSummary})</span
					>
				</div>
			{/if}
		</div>

		<!-- Paste URL to re-import a different build -->
		<div class="mt-2 border-t border-border/50 pt-2">
			<div class="flex gap-1.5">
				<input
					type="text"
					bind:value={pasteValue}
					oninput={() => (pasteError = '')}
					onkeydown={(e) => e.key === 'Enter' && handlePasteImport()}
					placeholder="Paste WynnBuilder URL to switch build..."
					class="bg-bg-secondary flex-1 rounded border border-border px-2 py-1 text-[10px] text-text-primary placeholder-text-dim/50 focus:border-accent/40 focus:shadow-[var(--shadow-focus)] focus:outline-none"
				/>
				<Button variant="ghost" size="sm" onclick={handlePasteImport} disabled={!pasteValue.trim()}
					>Load</Button
				>
			</div>
			{#if pasteError}
				<div class="mt-1 text-[10px] text-red-400">{pasteError}</div>
			{/if}
		</div>
	</Panel>
{/if}
