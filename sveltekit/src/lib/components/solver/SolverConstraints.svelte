<script lang="ts">
	import { solverStore, type OptimizationTarget } from '$lib/stores/solverStore.svelte';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import Panel from '$lib/components/ui/Panel.svelte';
	import DarkSelect from '$lib/components/ui/DarkSelect.svelte';
	import Input from '$lib/components/ui/Input.svelte';
	import { CONSTRAINABLE_STATS, ROLL_GROUP_DEFAULTS, type RollGroup, type BuildDirections } from '$lib/calc/solverEngine';
	import { getDataSource } from '$lib/stores/dataSourceContext.svelte';
	import { getGameConstants } from '$lib/data/powders';

	const SP_DIRS: { key: keyof BuildDirections; label: string; color: string }[] = [
		{ key: 'strength', label: 'STR', color: '#00AA00' },
		{ key: 'dexterity', label: 'DEX', color: '#FFFF55' },
		{ key: 'intelligence', label: 'INT', color: '#55FFFF' },
		{ key: 'defense', label: 'DEF', color: '#FF5555' },
		{ key: 'agility', label: 'AGI', color: '#FFFFFF' }
	];

	/** Parse a numeric string that may end with 'k' (x1000) or 'm' (x1000000). */
	function parseSuffixedNumber(raw: string): number {
		const s = raw.trim().toLowerCase();
		if (!s) return NaN;
		if (s.endsWith('m')) return parseFloat(s.slice(0, -1)) * 1_000_000;
		if (s.endsWith('k')) return parseFloat(s.slice(0, -1)) * 1_000;
		return parseFloat(s);
	}

	const TARGET_OPTIONS = [
		{ value: 'combo_damage', label: 'Combo Damage' },
		{ value: 'ehp', label: 'EHP' },
		{ value: 'ehp_no_agi', label: 'EHP (No Agility)' },
		{ value: 'total_hp', label: 'Total HP' },
		{ value: 'hpr', label: 'Health Regen' },
		{ value: 'ehpr', label: 'Effective HPR' },
		{ value: 'spd', label: 'Walk Speed' },
		{ value: 'poison', label: 'Poison' },
		{ value: 'lb', label: 'Loot Bonus' },
		{ value: 'xpb', label: 'XP Bonus' },
		{ value: 'total_healing', label: 'Total Healing' }
	];

	const STAT_OPTIONS = CONSTRAINABLE_STATS.map((s) => ({ value: s.value, label: s.label }));
	const OP_OPTIONS = [
		{ value: 'ge', label: '>=' },
		{ value: 'le', label: '<=' }
	];

	const ROLL_GROUPS: RollGroup[] = ['damage', 'mana', 'healing', 'misc'];

	const source = getDataSource();
	const maxLevel = $derived(getGameConstants(source).maxLevel);

	let blacklistQuery = $state('');

	const blacklistResults = $derived.by(() => {
		if (!blacklistQuery.trim()) return [];
		const q = blacklistQuery.toLowerCase();
		return dataStore.items.filter((i) => i.name.toLowerCase().includes(q) && !solverStore.blacklist.includes(i.name)).slice(0, 10);
	});

	const rollGroupsChanged = $derived(
		solverStore.rollGroups.damage !== ROLL_GROUP_DEFAULTS.damage ||
			solverStore.rollGroups.mana !== ROLL_GROUP_DEFAULTS.mana ||
			solverStore.rollGroups.healing !== ROLL_GROUP_DEFAULTS.healing ||
			solverStore.rollGroups.misc !== ROLL_GROUP_DEFAULTS.misc
	);
</script>

<Panel padding="sm">
	<h3 class="text-xs text-text-muted uppercase tracking-wider mb-3">Constraints</h3>

	<!-- Optimization target -->
	<div class="mb-3">
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1">Optimize For</div>
		<DarkSelect value={solverStore.target} onChange={(v) => solverStore.setTarget(v as OptimizationTarget)} options={TARGET_OPTIONS} />
	</div>

	<!-- Roll Modes -->
	<div class="mb-3">
		<div
			class="text-[10px] uppercase tracking-wider text-text-dim mb-1"
			title="How good item ID rolls are assumed to be. 100% = perfect max rolls, 85% = typical good rolls. Same as WynnBuilder's Roll Mode setting."
		>
			Roll Modes (%) <span class="text-text-dim/50 normal-case">- assumed ID roll quality</span>
		</div>
		<div class="grid grid-cols-2 gap-1">
			{#each ROLL_GROUPS as group (group)}
				<div class="flex items-center gap-1">
					<span class="text-[10px] text-text-muted w-12 capitalize">{group}</span>
					<input
						type="number"
						value={solverStore.rollGroups[group]}
						oninput={(e) => solverStore.setRollGroup(group, Number(e.currentTarget.value) || 0)}
						min="0"
						max="100"
						class="w-14 bg-surface border border-border rounded-lg px-1.5 py-0.5 text-[10px] text-text-primary outline-none focus:border-accent/60 text-center"
					/>
				</div>
			{/each}
		</div>
		{#if rollGroupsChanged}
			<button
				type="button"
				onclick={() => {
					solverStore.setRollGroup('damage', ROLL_GROUP_DEFAULTS.damage);
					solverStore.setRollGroup('mana', ROLL_GROUP_DEFAULTS.mana);
					solverStore.setRollGroup('healing', ROLL_GROUP_DEFAULTS.healing);
					solverStore.setRollGroup('misc', ROLL_GROUP_DEFAULTS.misc);
				}}
				class="text-[10px] text-accent/70 hover:text-accent cursor-pointer mt-1"
			>
				Reset to defaults
			</button>
		{/if}
	</div>

	<!-- Build Directions -->
	<div class="mb-3">
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1" title="Which skill point types to include. Disabled types exclude items requiring those skill points.">
			Build Directions
		</div>
		<div class="flex gap-1">
			{#each SP_DIRS as d (d.key)}
				<button
					type="button"
					onclick={() => solverStore.toggleBuildDirection(d.key)}
					class="flex-1 rounded-lg py-1 text-[10px] font-bold border transition-all cursor-pointer"
					style="background: {solverStore.buildDirections[d.key] ? `${d.color}20` : 'transparent'}; border-color: {solverStore.buildDirections[
						d.key
					]
						? `${d.color}60`
						: 'var(--border)'}; color: {solverStore.buildDirections[d.key] ? d.color : 'var(--text-dim)'}; opacity: {solverStore
						.buildDirections[d.key]
						? 1
						: 0.5};"
				>
					{d.label}
				</button>
			{/each}
		</div>
	</div>

	<!-- Level Range -->
	<div class="mb-3">
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1">Item Level Range</div>
		<div class="flex gap-2 items-center">
			<input
				type="number"
				value={solverStore.levelMin}
				oninput={(e) => solverStore.setLevelMin(Number(e.currentTarget.value) || 1)}
				min="1"
				max={maxLevel}
				class="w-16 bg-surface border border-border rounded-lg px-1.5 py-1 text-[10px] text-text-primary outline-none focus:border-accent/60 text-center"
			/>
			<span class="text-[10px] text-text-dim">to</span>
			<input
				type="number"
				value={solverStore.levelMax}
				oninput={(e) => solverStore.setLevelMax(Number(e.currentTarget.value) || maxLevel)}
				min="1"
				max={maxLevel}
				class="w-16 bg-surface border border-border rounded-lg px-1.5 py-1 text-[10px] text-text-primary outline-none focus:border-accent/60 text-center"
			/>
		</div>
	</div>

	<!-- Toggles: No Major IDs, Mana Constraint, Allow Downtime -->
	<div class="mb-3 space-y-1.5">
		<label class="flex items-center gap-2 cursor-pointer">
			<input type="checkbox" checked={solverStore.noMajorIds} onchange={(e) => solverStore.setNoMajorIds(e.currentTarget.checked)} class="accent-accent" />
			<span class="text-[10px] text-text-muted">No Major IDs</span>
		</label>
		<label class="flex items-center gap-2 cursor-pointer">
			<input type="checkbox" checked={solverStore.manaEnabled} onchange={(e) => solverStore.setManaEnabled(e.currentTarget.checked)} class="accent-accent" />
			<span class="text-[10px] text-text-muted">Mana Constraint</span>
		</label>
		{#if solverStore.manaEnabled}
			<label class="flex items-center gap-2 cursor-pointer ml-4">
				<input
					type="checkbox"
					checked={solverStore.allowDowntime}
					onchange={(e) => solverStore.setAllowDowntime(e.currentTarget.checked)}
					class="accent-accent"
				/>
				<span class="text-[10px] text-text-muted">Allow Downtime</span>
			</label>
		{/if}
	</div>

	<!-- Min EHP -->
	<div class="mb-3">
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1">Min EHP</div>
		<input
			type="text"
			value={solverStore.minEHP || ''}
			oninput={(e) => {
				const v = parseSuffixedNumber(e.currentTarget.value);
				if (!isNaN(v)) solverStore.setMinEHP(v);
				else if (e.currentTarget.value === '') solverStore.setMinEHP(0);
			}}
			onblur={(e) => {
				const v = parseSuffixedNumber(e.currentTarget.value);
				if (!isNaN(v)) {
					solverStore.setMinEHP(v);
					e.currentTarget.value = String(v);
				}
			}}
			placeholder="No minimum (supports k/m)"
			class="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary outline-none focus:border-accent/60 transition-colors placeholder:text-text-dim"
		/>
	</div>

	<!-- Min Walk Speed -->
	<div class="mb-3">
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1">Min Walk Speed %</div>
		<input
			type="text"
			value={solverStore.minWalkSpeed || ''}
			oninput={(e) => {
				const v = parseSuffixedNumber(e.currentTarget.value);
				if (!isNaN(v)) solverStore.setMinWalkSpeed(v);
				else if (e.currentTarget.value === '') solverStore.setMinWalkSpeed(0);
			}}
			onblur={(e) => {
				const v = parseSuffixedNumber(e.currentTarget.value);
				if (!isNaN(v)) {
					solverStore.setMinWalkSpeed(v);
					e.currentTarget.value = String(v);
				}
			}}
			placeholder="No minimum"
			class="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary outline-none focus:border-accent/60 transition-colors placeholder:text-text-dim"
		/>
	</div>

	<!-- Stat Thresholds -->
	<div class="mb-3">
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1">Stat Thresholds</div>
		{#each solverStore.thresholds as t, i (i)}
			<div class="flex gap-1 mb-1 items-center">
				<DarkSelect value={t.stat} onChange={(v) => solverStore.updateThreshold(i, { ...t, stat: v })} options={STAT_OPTIONS} class="flex-1 min-w-0" />
				<DarkSelect value={t.op} onChange={(v) => solverStore.updateThreshold(i, { ...t, op: v as 'ge' | 'le' })} options={OP_OPTIONS} class="w-16 shrink-0" />
				<input
					type="text"
					value={t.value || ''}
					oninput={(e) => {
						const v = parseSuffixedNumber(e.currentTarget.value);
						if (!isNaN(v)) solverStore.updateThreshold(i, { ...t, value: v });
						else if (e.currentTarget.value === '') solverStore.updateThreshold(i, { ...t, value: 0 });
					}}
					onblur={(e) => {
						const v = parseSuffixedNumber(e.currentTarget.value);
						if (!isNaN(v)) {
							solverStore.updateThreshold(i, { ...t, value: v });
							e.currentTarget.value = String(v);
						}
					}}
					class="w-20 bg-surface border border-border rounded-lg px-1.5 py-1 text-[10px] text-text-primary outline-none focus:border-accent/60"
				/>
				<button type="button" onclick={() => solverStore.removeThreshold(i)} class="text-red-400/60 hover:text-red-400 text-xs px-1 cursor-pointer">×</button>
			</div>
		{/each}
		{#if solverStore.thresholds.length < 15}
			<button
				type="button"
				onclick={() => solverStore.addThreshold({ stat: 'ehp', op: 'ge', value: 0 })}
				class="text-[10px] text-accent/70 hover:text-accent cursor-pointer"
			>
				+ Add threshold
			</button>
		{/if}
	</div>

	<!-- Blacklist -->
	<div>
		<div class="text-[10px] uppercase tracking-wider text-text-dim mb-1">Blacklisted Items</div>
		<div class="relative mb-2">
			<Input bind:value={blacklistQuery} placeholder="Search items to exclude..." onClear={() => (blacklistQuery = '')} />
			{#if blacklistResults.length > 0}
				<div class="absolute z-50 left-0 right-0 top-full mt-1 rounded-lg border border-border overflow-hidden max-h-36 overflow-y-auto" style="background: var(--dropdown-bg);">
					{#each blacklistResults as item (item.name)}
						<button
							type="button"
							onclick={() => {
								solverStore.addBlacklistItem(item.name);
								blacklistQuery = '';
							}}
							class="w-full text-left px-3 py-1.5 text-xs hover:bg-white/5 cursor-pointer text-text-secondary"
						>
							{item.name}
						</button>
					{/each}
				</div>
			{/if}
		</div>

		{#if solverStore.blacklist.length > 0}
			<div class="flex flex-wrap gap-1">
				{#each solverStore.blacklist as name (name)}
					<span class="inline-flex items-center gap-1 bg-surface border border-border rounded-full px-2 py-0.5 text-[10px] text-text-muted">
						{name}
						<button type="button" onclick={() => solverStore.removeBlacklistItem(name)} class="text-red-400/60 hover:text-red-400 cursor-pointer">×</button>
					</span>
				{/each}
			</div>
		{/if}
	</div>
</Panel>
