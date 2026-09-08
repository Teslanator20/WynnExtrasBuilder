<script lang="ts">
	import { fly } from 'svelte/transition';
	import { onDestroy } from 'svelte';
	import { portal } from '$lib/actions/portal';
	import Panel from '$lib/components/ui/Panel.svelte';
	import DarkSelect from '$lib/components/ui/DarkSelect.svelte';
	import type { AttackSpeedCraft } from '$lib/calc/crafting';
	import type { CraftingIngredient, CraftingRecipe, CraftingType } from '$lib/data/crafting';
	import { INGRED_STAT_LABELS, TYPE_LABELS } from '$lib/data/crafting';
	import {
		startReverseSearch,
		buildCandidatePool,
		type ReverseSearchResult
	} from '$lib/calc/craftReverse';
	import { isWynntilsEncoded, decodeWynntilsForReverseSearch } from '$lib/calc/wynntilsEncoding';
	import { TIER_COLORS, TIER_LABELS, MAT_TIER_COLORS } from './craftShared';

	const ATK_SPD_OPTIONS: AttackSpeedCraft[] = ['SLOW', 'NORMAL', 'FAST'];
	const WEAPON_TYPES = new Set(['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK']);

	const REVERSE_STAT_OPTIONS = Object.entries(INGRED_STAT_LABELS)
		.map(([value, label]) => ({ value, label }))
		.sort((a, b) => a.label.localeCompare(b.label));

	const DISPLAY_NAME_TO_STAT_KEY: Record<string, string> = (() => {
		const map: Record<string, string> = {};
		for (const [key, label] of Object.entries(INGRED_STAT_LABELS)) {
			map[label.toLowerCase()] = key;
			if (label.endsWith(' %')) map[label.slice(0, -2).toLowerCase()] = key;
		}
		const aliases: Record<string, string> = {
			'health bonus': 'hpBonus',
			health: 'hpBonus',
			'health regen': 'hprPct',
			'raw health regen': 'hprRaw',
			'raw spell damage': 'sdRaw',
			'raw main attack damage': 'mdRaw',
			'critical damage bonus': 'critDamPct',
			'crit damage': 'critDamPct',
			'earth defense': 'eDefPct',
			'earth defense %': 'eDefPct',
			'thunder defense': 'tDefPct',
			'thunder defense %': 'tDefPct',
			'water defense': 'wDefPct',
			'water defense %': 'wDefPct',
			'fire defense': 'fDefPct',
			'fire defense %': 'fDefPct',
			'air defense': 'aDefPct',
			'air defense %': 'aDefPct',
			'walk speed': 'spd',
			'xp bonus': 'xpb',
			'loot bonus': 'lb',
			'loot quality': 'lq',
			'emerald stealing': 'eSteal',
			'soul point regen': 'spRegen',
			'healing bonus': 'healPct',
			'weaken enemy': 'weakenEnemy',
			'slow enemy': 'slowEnemy',
			'spell 1 cost': 'spRaw1',
			'1st spell cost': 'spRaw1',
			'spell 2 cost': 'spRaw2',
			'2nd spell cost': 'spRaw2',
			'spell 3 cost': 'spRaw3',
			'3rd spell cost': 'spRaw3',
			'spell 4 cost': 'spRaw4',
			'4th spell cost': 'spRaw4',
			'spell 1 cost %': 'spPct1',
			'1st spell cost %': 'spPct1',
			'spell 2 cost %': 'spPct2',
			'2nd spell cost %': 'spPct2',
			'spell 3 cost %': 'spPct3',
			'3rd spell cost %': 'spPct3',
			'spell 4 cost %': 'spPct4',
			'4th spell cost %': 'spPct4',
			'neutral damage raw': 'nDamRaw',
			damage: 'damPct',
			knockback: 'kb',
			thorns: 'thorns',
			reflection: 'ref',
			exploding: 'expd',
			poison: 'poison',
			'jump height': 'jh',
			sprint: 'sprint',
			'sprint regen': 'sprintReg',
			'attack speed': 'atkTier',
			'raw attack speed': 'atkTier',
			'max mana': 'maxMana',
			'raw max mana': 'maxMana',
			'gather speed': 'gSpd',
			'gather xp': 'gXp',
			'gather xp bonus': 'gXp',
			'rainbow damage': 'rDamPct',
			'rainbow damage %': 'rDamPct',
			'rainbow defence': 'rDefPct',
			'rainbow defense': 'rDefPct',
			'air damage raw': 'aDamRaw',
			'raw air damage': 'aDamRaw',
			'thunder damage raw': 'tDamRaw',
			'raw thunder damage': 'tDamRaw',
			'water damage raw': 'wDamRaw',
			'raw water damage': 'wDamRaw',
			'fire damage raw': 'fDamRaw',
			'raw fire damage': 'fDamRaw',
			'earth spell damage': 'eSdPct',
			'earth spell damage %': 'eSdPct',
			'air spell damage': 'aSdPct',
			'air spell damage %': 'aSdPct',
			'fire spell damage': 'fSdPct',
			'fire spell damage %': 'fSdPct',
			'water spell damage': 'wSdPct',
			'water spell damage %': 'wSdPct'
		};
		for (const [name, key] of Object.entries(aliases)) map[name] = key;
		return map;
	})();

	function parseStatBlock(text: string): { key: string; value: string }[] {
		const lines = text
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean);
		const results: { key: string; value: string }[] = [];
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			if (!line.endsWith(':')) continue;
			const statName = line.slice(0, -1).trim().toLowerCase();
			const statKey = DISPLAY_NAME_TO_STAT_KEY[statName];
			if (!statKey) continue;
			const highLine = lines[i + 1];
			if (!highLine) continue;
			const val = parseStatValue(highLine);
			if (val === null) continue;
			results.push({ key: statKey, value: String(val) });
		}
		return results;
	}

	function parseStatValue(raw: string): number | null {
		const s = raw.trim();
		if (s.includes('/')) {
			const num = parseInt(s.split('/')[0]);
			return isNaN(num) ? null : num;
		}
		const num = parseInt(s.replace('%', ''));
		return isNaN(num) ? null : num;
	}

	const PRIORITY_INGREDIENT_NAMES = new Set([
		'decaying heart',
		'elephelk trunk',
		'negative rafflesia',
		'cursed wings',
		'enhanced behaviour microchip',
		'lunar charm',
		'mixed jewel deposit',
		'enhanced pathfinding microchip',
		'black hole',
		'mahogany heartwood',
		'zealous illuminator',
		'deep ice core',
		'defective circuits',
		"haros' broken badge",
		'remnant of the ruined',
		'doom stone',
		'naval stone',
		'glowing tree sap',
		'enhanced potential microchip',
		'blueshift beacon',
		'photophobic kelp',
		"bob's tear",
		'calcified ligament',
		'borange fluff',
		'lost heirloom',
		'ironwood chips',
		'obelisk core'
	]);

	const ALL_TYPE_OPTIONS: { value: CraftingType; label: string }[] = (
		[
			'HELMET',
			'CHESTPLATE',
			'LEGGINGS',
			'BOOTS',
			'RING',
			'BRACELET',
			'NECKLACE',
			'SPEAR',
			'BOW',
			'WAND',
			'DAGGER',
			'RELIK',
			'FOOD',
			'POTION',
			'SCROLL'
		] as CraftingType[]
	).map((t) => ({ value: t, label: TYPE_LABELS[t] }));

	let {
		recipes,
		ingredients,
		onLoadResult
	}: {
		recipes: CraftingRecipe[];
		ingredients: CraftingIngredient[];
		onLoadResult: (result: ReverseSearchResult, recipe: CraftingRecipe) => void;
	} = $props();

	let open = $state(false);

	let revType = $state<CraftingType>('BOOTS');
	let revLevelMin = $state(103);
	let revLevelMax = $state(105);
	let revAtkSpd = $state<AttackSpeedCraft>('NORMAL');
	let revStats = $state<{ key: string; value: string }[]>([]);
	let revReqs = $state({ str: '', dex: '', int: '', def: '', agi: '' });
	let revMatTiers = $state<[boolean, boolean, boolean]>([true, true, true]);
	let revMinDura = $state('');
	let revMinDuration = $state('');
	let revExpanded = $state(false);
	let revIngMinLevel = $state('');
	let revIngTiers = $state<[boolean, boolean, boolean, boolean]>([true, true, true, true]);
	let statQuery = $state('');
	let statDropdownOpen = $state(false);
	let statInputEl: HTMLInputElement | undefined;

	let searching = $state(false);
	let progress = $state({ checked: 0, total: 0 });
	let results = $state<(ReverseSearchResult & { recipe: CraftingRecipe })[]>([]);
	let poolSize = $state<number | null>(null);
	let searchDone = $state(false);
	let searchPhase = $state<'priority' | 'full'>('full');
	let cancelFn: (() => void) | null = null;

	const matchedRecipe = $derived(
		recipes.find(
			(r) => r.type === revType && r.level.minimum >= revLevelMin && r.level.maximum <= revLevelMax
		) ?? null
	);

	const levelRangeOptions = $derived.by(() => {
		const pairs = new Set<string>();
		recipes.forEach((r) => pairs.add(`${r.level.minimum}-${r.level.maximum}`));
		return Array.from(pairs).sort((a, b) => parseInt(b) - parseInt(a));
	});

	const isWeaponType = $derived(WEAPON_TYPES.has(revType));
	const isConsumableType = $derived(new Set(['FOOD', 'POTION', 'SCROLL']).has(revType));

	$effect(() => {
		if (!matchedRecipe || revStats.length === 0) {
			poolSize = null;
			return;
		}
		const targetKeys = new Set(revStats.map((s) => s.key).filter(Boolean));
		if (targetKeys.size === 0) {
			poolSize = null;
			return;
		}
		const pool = buildCandidatePool(
			ingredients,
			matchedRecipe.skill,
			targetKeys,
			revExpanded,
			parseInt(revIngMinLevel) || 0,
			revIngTiers,
			99
		);
		poolSize = pool.length;
	});

	const statSuggestions = $derived.by(() => {
		const q = statQuery.toLowerCase().trim();
		return REVERSE_STAT_OPTIONS.filter((o) => !revStats.some((s) => s.key === o.value)).filter(
			(o) => !q || o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)
		);
	});

	function addStatByKey(key: string) {
		if (revStats.some((s) => s.key === key)) return;
		revStats = [...revStats, { key, value: '' }];
		statQuery = '';
		statDropdownOpen = false;
	}

	function removeStat(idx: number) {
		revStats = revStats.filter((_, i) => i !== idx);
	}

	function updateStatValue(idx: number, value: string) {
		revStats = revStats.map((s, i) => (i === idx ? { ...s, value } : s));
	}

	function handleSearch() {
		if (!matchedRecipe) return;
		if (!revMatTiers.some(Boolean)) return;
		const targetStats: Record<string, number> = {};
		for (const s of revStats) {
			if (!s.key || s.value === '') continue;
			targetStats[s.key] = parseInt(s.value);
			if (isNaN(targetStats[s.key])) return;
		}
		if (Object.keys(targetStats).length === 0) return;

		const hasAnyReq = Object.values(revReqs).some((v) => v !== '' && v !== '0');
		const targetSkillReqs = hasAnyReq
			? {
					str: parseInt(revReqs.str) || 0,
					dex: parseInt(revReqs.dex) || 0,
					int: parseInt(revReqs.int) || 0,
					def: parseInt(revReqs.def) || 0,
					agi: parseInt(revReqs.agi) || 0
				}
			: undefined;

		const minDuraNum = revMinDura ? parseInt(revMinDura) : undefined;
		const minDurNum = revMinDuration ? parseInt(revMinDuration) : undefined;

		const priorityIngredients = ingredients.filter(
			(ing) =>
				PRIORITY_INGREDIENT_NAMES.has(ing.name.toLowerCase()) ||
				PRIORITY_INGREDIENT_NAMES.has(ing.displayName.toLowerCase())
		);

		searching = true;
		searchDone = false;
		results = [];
		progress = { checked: 0, total: 0 };
		searchPhase = priorityIngredients.length > 0 ? 'priority' : 'full';

		const collected: (ReverseSearchResult & { recipe: CraftingRecipe })[] = [];
		const recipeForResults = matchedRecipe;

		const baseInput = {
			recipe: matchedRecipe,
			attackSpeed: revAtkSpd,
			targetStats,
			targetSkillReqs,
			enabledMatTiers: revMatTiers,
			minDurability: minDuraNum != null && isNaN(minDuraNum) ? undefined : minDuraNum,
			minDuration: minDurNum != null && isNaN(minDurNum) ? undefined : minDurNum,
			expanded: revExpanded,
			ingMinLevel: parseInt(revIngMinLevel) || 0,
			ingTiers: revIngTiers,
			maxExtraStats: 99,
			priorityIngredients
		};

		const onProgress = (checked: number, total: number, resultCount: number) => {
			progress = { checked, total };
			if (collected.length !== resultCount) results = [...collected];
		};
		const onResult = (result: ReverseSearchResult) => {
			collected.push({ ...result, recipe: recipeForResults });
			if (collected.length <= 10 || collected.length % 5 === 0) results = [...collected];
		};

		const hasPriority = priorityIngredients.length > 0;

		function startFullSearch() {
			searchPhase = 'full';
			const handle2 = startReverseSearch(
				{ ...baseInput, priorityOnly: false },
				ingredients,
				onProgress,
				onResult,
				() => {
					searching = false;
					searchDone = true;
					results = [...collected];
				}
			);
			cancelFn = handle2.cancel;
		}

		if (hasPriority) {
			const handle1 = startReverseSearch(
				{ ...baseInput, priorityOnly: true },
				ingredients,
				onProgress,
				onResult,
				() => {
					if (collected.length < 200) {
						startFullSearch();
					} else {
						searching = false;
						searchDone = true;
						results = [...collected];
					}
				}
			);
			cancelFn = handle1.cancel;
		} else {
			const handle = startReverseSearch(
				{ ...baseInput, priorityOnly: false },
				ingredients,
				onProgress,
				onResult,
				() => {
					searching = false;
					searchDone = true;
					results = [...collected];
				}
			);
			cancelFn = handle.cancel;
		}
	}

	function handleCancel() {
		cancelFn?.();
		searching = false;
	}

	onDestroy(() => cancelFn?.());

	const progressPct = $derived(progress.total > 0 ? (progress.checked / progress.total) * 100 : 0);
</script>

<div in:fly={{ y: 16, duration: 400, delay: 200 }} class="mt-6">
	<Panel padding="sm">
		<button
			type="button"
			onclick={() => (open = !open)}
			class="flex w-full cursor-pointer items-center justify-between"
		>
			<h3 class="text-sm font-medium text-text-secondary">Reverse Search</h3>
			<svg
				width="14"
				height="14"
				viewBox="0 0 14 14"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
				class="text-text-muted transition-transform {open ? 'rotate-180' : ''}"
			>
				<path d="M3 5l4 4 4-4" />
			</svg>
		</button>

		{#if open}
			<div class="mt-4 space-y-4">
				<p class="text-[10px] text-text-dim">
					Input the stats you see on a crafted item to find which ingredients could produce it.
				</p>

				<div class="grid grid-cols-2 gap-3">
					<div>
						<label class="mb-1 block text-[10px] text-text-muted" for="rev-type">Item Type</label>
						<DarkSelect
							value={revType}
							onChange={(v) => (revType = v as CraftingType)}
							options={ALL_TYPE_OPTIONS}
							class="w-full"
						/>
					</div>
					<div>
						<label class="mb-1 block text-[10px] text-text-muted" for="rev-level">Level Range</label
						>
						<DarkSelect
							value={`${revLevelMin}-${revLevelMax}`}
							onChange={(v) => {
								const [min, max] = v.split('-').map(Number);
								revLevelMin = min;
								revLevelMax = max;
							}}
							options={levelRangeOptions.map((r) => ({ value: r, label: r }))}
							class="w-full"
						/>
					</div>
				</div>

				{#if isWeaponType}
					<div>
						<span class="mb-1 block text-[10px] text-text-muted">Attack Speed</span>
						<div class="flex gap-1.5">
							{#each ATK_SPD_OPTIONS as spd (spd)}
								<button
									type="button"
									onclick={() => (revAtkSpd = spd)}
									class="flex-1 cursor-pointer rounded-md border py-1 text-[10px] font-medium transition-colors {revAtkSpd ===
									spd
										? 'border-accent/40 bg-accent/20 text-accent'
										: 'border-white/10 text-text-muted hover:bg-white/5'}"
								>
									{spd}
								</button>
							{/each}
						</div>
					</div>
				{/if}

				<div>
					<span class="mb-1 block text-[10px] text-text-muted">Skill Requirements (optional)</span>
					<div class="flex gap-1.5">
						{#each ['str', 'dex', 'int', 'def', 'agi'] as const as key (key)}
							<div class="flex w-10 flex-col items-center">
								<span class="mb-0.5 text-[9px] text-text-dim uppercase">{key}</span>
								<input
									type="number"
									bind:value={revReqs[key]}
									placeholder="0"
									class="w-full [appearance:textfield] rounded border border-border bg-surface px-1 py-0.5 text-center text-[10px] text-text-primary placeholder-text-dim outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
								/>
							</div>
						{/each}
					</div>
				</div>

				<div>
					<span class="mb-1 block text-[10px] text-text-muted">Material Tiers to try</span>
					<div class="flex gap-1.5">
						{#each [1, 2, 3] as const as tier, i (tier)}
							<button
								type="button"
								onclick={() => {
									const next: [boolean, boolean, boolean] = [...revMatTiers];
									next[i] = !next[i];
									revMatTiers = next;
								}}
								class="h-7 w-9 cursor-pointer rounded border text-[10px] font-bold transition-colors {revMatTiers[
									i
								]
									? 'border-current opacity-100'
									: 'border-white/10 text-text-muted opacity-40 hover:opacity-60'}"
								style={revMatTiers[i]
									? `color: ${MAT_TIER_COLORS[i]}; border-color: ${MAT_TIER_COLORS[i]};`
									: ''}
							>
								T{tier}
							</button>
						{/each}
					</div>
				</div>

				<div class="w-40">
					<label class="mb-1 block text-[10px] text-text-muted" for="rev-durability">
						Min {isConsumableType ? 'Duration' : 'Durability'}
					</label>
					<input
						id="rev-durability"
						type="number"
						value={isConsumableType ? revMinDuration : revMinDura}
						oninput={(e) => {
							const v = (e.target as HTMLInputElement).value;
							if (isConsumableType) revMinDuration = v;
							else revMinDura = v;
						}}
						placeholder="any"
						class="w-full [appearance:textfield] rounded border border-border bg-surface px-2 py-0.5 text-xs text-text-primary placeholder-text-dim outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
					/>
				</div>

				<label class="flex cursor-pointer items-center gap-1.5 select-none">
					<input
						type="checkbox"
						bind:checked={revExpanded}
						class="h-3 w-3 cursor-pointer accent-teal-400"
					/>
					<span class="text-[10px] text-text-muted">Expanded search</span>
					<span class="text-[9px] text-text-dim">
						Includes ingredients with extra stats. Slower, needed for effectiveness-based crafts.
					</span>
				</label>

				<div class="grid grid-cols-2 gap-3">
					<div>
						<label class="mb-1 block text-[10px] text-text-muted" for="rev-ing-min-level"
							>Min Ing. Level</label
						>
						<input
							id="rev-ing-min-level"
							type="number"
							bind:value={revIngMinLevel}
							placeholder="0"
							class="w-full [appearance:textfield] rounded border border-border bg-surface px-2 py-0.5 text-xs text-text-primary placeholder-text-dim outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
						/>
					</div>
					<div>
						<span class="mb-1 block text-[10px] text-text-muted">Ing. Tiers</span>
						<div class="flex gap-1">
							{#each [0, 1, 2, 3] as const as tier (tier)}
								<button
									type="button"
									onclick={() => {
										const next: [boolean, boolean, boolean, boolean] = [...revIngTiers];
										next[tier] = !next[tier];
										revIngTiers = next;
									}}
									class="h-6 w-7 cursor-pointer rounded border text-[10px] font-bold transition-colors {revIngTiers[
										tier
									]
										? 'border-current opacity-100'
										: 'border-white/10 text-text-muted opacity-40 hover:opacity-60'}"
									style={revIngTiers[tier]
										? `color: ${TIER_COLORS[tier]}; border-color: ${TIER_COLORS[tier]};`
										: ''}
								>
									{TIER_LABELS[tier]}
								</button>
							{/each}
						</div>
					</div>
				</div>

				{#if poolSize !== null}
					<div class="text-[10px] {poolSize > 25 ? 'text-amber-400' : 'text-text-dim'}">
						Pool: {poolSize} ingredients
						{#if poolSize > 25}
							Increase min level, reduce max extra stats, or disable tiers to speed up.
						{/if}
					</div>
				{/if}

				{#if !matchedRecipe && revStats.length > 0}
					<div class="text-[10px] text-amber-400">
						No recipe found for {TYPE_LABELS[revType]} at level {revLevelMin}-{revLevelMax}
					</div>
				{/if}

				<div>
					<span class="mb-1 block text-[10px] text-text-muted">Target Stats</span>
					<div class="space-y-1.5">
						{#each revStats as stat, i (stat.key)}
							<div class="flex items-center gap-1.5">
								<span class="flex-1 truncate text-[10px] text-text-secondary">
									{INGRED_STAT_LABELS[stat.key] || stat.key}
								</span>
								<input
									type="number"
									value={stat.value}
									oninput={(e) => updateStatValue(i, (e.target as HTMLInputElement).value)}
									placeholder="value"
									class="w-20 [appearance:textfield] rounded border border-border bg-surface px-2 py-0.5 text-right text-xs text-text-primary placeholder-text-dim outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
								/>
								<button
									type="button"
									onclick={() => removeStat(i)}
									class="cursor-pointer px-0.5 text-text-dim transition-colors hover:text-red-400"
								>
									<svg
										width="10"
										height="10"
										viewBox="0 0 10 10"
										fill="none"
										stroke="currentColor"
										stroke-width="1.5"
										stroke-linecap="round"
									>
										<line x1="2" y1="2" x2="8" y2="8" /><line x1="8" y1="2" x2="2" y2="8" />
									</svg>
								</button>
							</div>
						{/each}
					</div>
					<div class="relative mt-1.5">
						<input
							bind:this={statInputEl}
							type="text"
							bind:value={statQuery}
							oninput={() => (statDropdownOpen = true)}
							onfocus={() => (statDropdownOpen = true)}
							onblur={() => setTimeout(() => (statDropdownOpen = false), 150)}
							onkeydown={(e) => {
								if (e.key === 'Enter' && statSuggestions.length > 0)
									addStatByKey(statSuggestions[0].value);
								if (e.key === 'Escape') statDropdownOpen = false;
							}}
							onpaste={(e) => {
								const text = e.clipboardData?.getData('text') ?? '';
								if (isWynntilsEncoded(text)) {
									e.preventDefault();
									const decoded = decodeWynntilsForReverseSearch(text);
									if (decoded && decoded.stats.length > 0) {
										revStats = decoded.stats.map((s) => ({ key: s.key, value: String(s.value) }));
										if (decoded.craftType) revType = decoded.craftType as CraftingType;
										const r = decoded.skillReqs;
										revReqs = {
											str: r.str ? String(r.str) : '',
											dex: r.dex ? String(r.dex) : '',
											int: r.int ? String(r.int) : '',
											def: r.def ? String(r.def) : '',
											agi: r.agi ? String(r.agi) : ''
										};
										statQuery = '';
									}
									return;
								}
								if (text.includes('\n')) {
									e.preventDefault();
									const parsed = parseStatBlock(text);
									if (parsed.length > 0) {
										const existing = new Set(revStats.map((s) => s.key));
										const merged = [...revStats];
										for (const s of parsed) {
											if (!existing.has(s.key)) {
												merged.push(s);
												existing.add(s.key);
											}
										}
										revStats = merged;
										statQuery = '';
									}
								}
							}}
							placeholder="Type to add stat, or paste Wynntils stats..."
							class="w-full rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-text-primary placeholder-text-dim outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
						/>
						{#if statDropdownOpen && statSuggestions.length > 0 && statInputEl}
							{@const rect = statInputEl.getBoundingClientRect()}
							<div
								use:portal
								class="fixed max-h-40 overflow-y-auto rounded-lg border border-border bg-bg-deep/80 shadow-lg backdrop-blur-xl"
								style="pointer-events: auto; left: {rect.left}px; top: {rect.bottom +
									4}px; width: {rect.width}px; z-index: var(--z-dropdown);"
							>
								{#each statSuggestions as opt (opt.value)}
									<button
										type="button"
										onmousedown={(e) => {
											e.preventDefault();
											addStatByKey(opt.value);
										}}
										class="w-full cursor-pointer px-2.5 py-1 text-left text-xs text-text-secondary transition-colors hover:bg-white/[0.06] hover:text-text-primary"
									>
										{opt.label}
									</button>
								{/each}
							</div>
						{/if}
					</div>
				</div>

				<div class="flex items-center gap-2">
					{#if !searching}
						<button
							type="button"
							onclick={handleSearch}
							disabled={!matchedRecipe ||
								revStats.length === 0 ||
								revStats.some((s) => s.value === '') ||
								!revMatTiers.some(Boolean)}
							class="cursor-pointer rounded-lg border border-accent/30 bg-accent/20 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/30 disabled:cursor-not-allowed disabled:opacity-30"
						>
							Search
						</button>
					{:else}
						<button
							type="button"
							onclick={handleCancel}
							class="cursor-pointer rounded-lg border border-red-500/30 bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/30"
						>
							Cancel
						</button>
					{/if}
					{#if searching}
						<span class="text-[10px] text-text-muted">
							{#if searchPhase === 'priority'}<span class="mr-1 font-medium text-accent"
									>Priority</span
								>{/if}
							{#if searchPhase === 'full'}<span class="mr-1 font-medium text-text-dim"
									>Full pool</span
								>{/if}
							{progress.checked.toLocaleString()} / {progress.total.toLocaleString()} ({progressPct.toFixed(
								1
							)}%)
						</span>
					{/if}
				</div>

				{#if searching}
					<div class="h-1.5 w-full overflow-hidden rounded-full bg-surface">
						<div
							class="h-full rounded-full bg-accent/60 transition-colors duration-300"
							style="width: {progressPct}%;"
						></div>
					</div>
				{/if}

				{#if results.length > 0 || searchDone}
					<div>
						<div class="mb-2 text-[10px] text-text-muted">
							{results.length} match{results.length !== 1 ? 'es' : ''} found
							{#if searchDone && results.length >= 200}(limit reached){/if}
						</div>
						<div class="max-h-[400px] space-y-2 overflow-y-auto pr-1">
							{#each results as result, i (i)}
								<div
									class="rounded-lg border border-white/[0.06] bg-surface/50 p-2 transition-colors hover:border-accent/20"
								>
									<div class="mb-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5">
										{#each result.ingredients as ing, s (s)}
											<div class="flex items-center justify-between text-[10px]">
												<span style="color: {ing ? TIER_COLORS[ing.tier] : '#555'};">
													{ing ? ing.displayName : 'Empty'}
												</span>
												<span class="ml-1 text-text-dim">{result.effectiveness[s]}%</span>
											</div>
										{/each}
									</div>
									<div
										class="flex flex-wrap gap-x-3 gap-y-0.5 border-t border-white/[0.04] pt-1 text-[9px] text-text-muted"
									>
										{#each Object.entries(result.stats) as [key, range] (key)}
											<span>
												{INGRED_STAT_LABELS[key] || key}: {range.min === range.max
													? range.max > 0
														? `+${range.max}`
														: `${range.max}`
													: `${range.min > 0 ? '+' : ''}${range.min} to ${range.max > 0 ? '+' : ''}${range.max}`}
											</span>
										{/each}
									</div>
									<div class="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[9px] text-text-dim">
										<span>Mat: T{result.materialTiers[0]}/T{result.materialTiers[1]}</span>
										{#if result.duration.max > 0}
											<span>
												Duration: {result.duration.min === result.duration.max
													? result.duration.max
													: `${result.duration.min}-${result.duration.max}`}s
											</span>
										{:else}
											<span>
												Dura: {result.durability.min === result.durability.max
													? result.durability.max
													: `${result.durability.min}-${result.durability.max}`}
											</span>
										{/if}
									</div>
									{#if Object.values(result.skillReqs).some((v) => v !== 0)}
										<div class="mt-0.5 text-[9px] text-text-dim">
											Reqs: {(['str', 'dex', 'int', 'def', 'agi'] as const)
												.filter((k) => result.skillReqs[k] !== 0)
												.map((k) => `${k} ${result.skillReqs[k]}`)
												.join(', ')}
										</div>
									{/if}
									<button
										type="button"
										onclick={() => onLoadResult(result, result.recipe)}
										class="mt-1.5 cursor-pointer rounded border border-accent/25 bg-accent/15 px-2 py-0.5 text-[10px] font-medium text-accent transition-colors hover:bg-accent/25"
									>
										Load in Crafter
									</button>
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		{/if}
	</Panel>
</div>
