<script lang="ts">
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { solverStore } from '$lib/stores/solverStore.svelte';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import { loadGameData } from '$lib/data/useLoadData.svelte';
	import SolverConfig from './SolverConfig.svelte';
	import ComboEditor from './ComboEditor.svelte';
	import SolverBoosts from './SolverBoosts.svelte';
	import SolverConstraints from './SolverConstraints.svelte';
	import SolverEquipment from './SolverEquipment.svelte';
	import SolverAbilityTree from './SolverAbilityTree.svelte';
	import SolverResults from './SolverResults.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import { encodeSolverParams, getRestrictionStatIndex, SOLVER_HASH_SEP } from '$lib/calc/encoding';

	const source = getDataSource();

	$effect(() => {
		loadGameData(source);
	});

	const dataLoaded = $derived(dataStore.items.length > 0);
	const isRunning = $derived(solverStore.status === 'running' || solverStore.status === 'preparing');
	const canStart = $derived(dataLoaded && solverStore.imported && solverStore.weapon !== null && (solverStore.target === 'ehp' || solverStore.combo.length > 0) && !isRunning);

	function handleStart() {
		if (!canStart) return;
		solverStore.startSolver(dataStore.items, dataStore.sets, source);
	}

	// Cleanup workers on unmount
	$effect(() => {
		return () => solverStore.cancelSolver();
	});

	// ── Solver URL hash sync ──────────────────────────────────────────────
	// Encode solver state into URL hash for shareability (debounced)
	let hashTimer: ReturnType<typeof setTimeout> | null = null;

	function syncHash() {
		if (!solverStore.imported) return;

		const dirs = solverStore.buildDirections;
		let dirEnabled = 0;
		if (dirs.strength) dirEnabled |= 1;
		if (dirs.dexterity) dirEnabled |= 2;
		if (dirs.intelligence) dirEnabled |= 4;
		if (dirs.defense) dirEnabled |= 8;
		if (dirs.agility) dirEnabled |= 16;

		const gtome = solverStore.guildTomeMode === 'rainbow' ? 2 : solverStore.guildTomeMode === 'standard' ? 1 : 0;

		const restrictions = solverStore.thresholds
			.map((t) => ({
				statIndex: getRestrictionStatIndex(t.stat),
				op: t.op === 'le' ? 1 : 0,
				value: t.value
			}))
			.filter((r) => r.statIndex >= 0);

		const comboRows = solverStore.combo.map((row) => ({
			spellNodeId: row.spellIndex,
			qty: row.qty ?? 1,
			manaExcl: row.manaExcl,
			dmgExcl: row.dmgExcl,
			hasHits: row.dpsHitsOverride !== undefined,
			hits: row.dpsHitsOverride,
			boosts: [] as { nodeId: number; effectPos: number; hasValue: boolean; value: number }[],
			castTime: row.castTime,
			delay: row.delay
		}));

		const solverB64 = encodeSolverParams({
			rollGroups: solverStore.rollGroups,
			dirEnabled,
			lvlMin: solverStore.levelMin,
			lvlMax: solverStore.levelMax,
			nomaj: solverStore.noMajorIds,
			gtome,
			dtime: solverStore.allowDowntime,
			manaDisabled: !solverStore.manaEnabled,
			restrictions,
			comboRows,
			blacklistIds: [] // We use names not IDs for blacklist — skip for URL
		});

		const currentHash = window.location.hash.replace(/^#/, '');
		const sepIdx = currentHash.indexOf(SOLVER_HASH_SEP);
		const buildHash = sepIdx >= 0 ? currentHash.substring(0, sepIdx) : currentHash;

		if (buildHash) {
			const newHash = `#${buildHash}${SOLVER_HASH_SEP}${solverB64}`;
			if (window.location.hash !== newHash) {
				window.history.replaceState(null, '', newHash);
			}
		}
	}

	$effect(() => {
		// Track every solver field syncHash reads, by calling it inside the effect body indirectly via a dependency read.
		void solverStore.imported;
		void solverStore.buildDirections;
		void solverStore.guildTomeMode;
		void solverStore.thresholds;
		void solverStore.combo;
		void solverStore.rollGroups;
		void solverStore.levelMin;
		void solverStore.levelMax;
		void solverStore.noMajorIds;
		void solverStore.allowDowntime;
		void solverStore.manaEnabled;

		if (hashTimer) clearTimeout(hashTimer);
		hashTimer = setTimeout(syncHash, 500);
		return () => {
			if (hashTimer) clearTimeout(hashTimer);
		};
	});
</script>

<div class="max-w-6xl mx-auto px-4 pt-6 pb-[60vh]">
	<div class="mb-6">
		<h1 class="text-2xl font-bold text-text-primary">Solver</h1>
		<p class="text-xs text-text-dim mt-1">Finds the best armor &amp; accessories for your weapon and ability tree</p>
	</div>

	{#if !solverStore.imported}
		<!-- Empty state — just the import CTA -->
		<SolverConfig />
	{:else}
		<!-- Full layout after import -->
		<div class="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4">
			<!-- Left column — config -->
			<div class="flex flex-col gap-3">
				<SolverConfig />
				<SolverEquipment />
				<SolverAbilityTree />
				<ComboEditor />
				<SolverBoosts />
				<SolverConstraints />

				<!-- Start / Cancel -->
				<div class="flex gap-2">
					{#if isRunning}
						<Button variant="secondary" class="flex-1 !border-red-500/40 !text-red-400 hover:!bg-red-500/10" onclick={() => solverStore.cancelSolver()}>
							Stop Solver
						</Button>
					{:else}
						<Button variant="primary" class="flex-1" onclick={handleStart} disabled={!canStart}>
							{!dataLoaded ? 'Loading data...' : 'Start Solver'}
						</Button>
					{/if}
				</div>
			</div>

			<!-- Right column — results -->
			<div>
				<SolverResults />
			</div>
		</div>
	{/if}
</div>
