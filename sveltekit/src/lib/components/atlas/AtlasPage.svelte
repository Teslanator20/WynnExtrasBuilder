<script lang="ts">
	import { fly } from 'svelte/transition';
	import { portal } from '$lib/actions/portal';
	import { clickOutside } from '$lib/actions/clickOutside';
	import { dataStore } from '$lib/stores/dataStore.svelte';
	import { RARITY_COLORS, RARITY_TEXT_COLORS } from '$lib/theme/colors';
	import ItemTooltip from '$lib/components/builder/ItemTooltip.svelte';
	import DarkSelect from '$lib/components/ui/DarkSelect.svelte';
	import ItemIcon from '$lib/components/ui/ItemIcon.svelte';
	import Skeleton from '$lib/components/ui/Skeleton.svelte';
	import LibIcon from '$lib/components/library/LibIcon.svelte';
	import type { Item, ItemType, Rarity, ClassType } from '$lib/data/items';
	import type { CraftingIngredient, CraftingSkill } from '$lib/data/crafting';
	import { INGRED_STAT_LABELS, SKILL_LABELS } from '$lib/data/crafting';

	type ViewMode = 'equipment' | 'ingredient';

	const TIER_COLORS = ['#AAAAAA', '#55FF55', '#FFAA00', '#FF55FF'];
	const TIER_LABELS = ['0', '1', '2', '3'];
	const TIER_NAMES = ['Common', 'Refined', 'Pristine', 'Flawless'];

	const ALL_TIERS: { value: string; label: string }[] = [
		{ value: '0', label: 'T0 · Common' },
		{ value: '1', label: 'T1 · Refined' },
		{ value: '2', label: 'T2 · Pristine' },
		{ value: '3', label: 'T3 · Flawless' }
	];

	const ALL_SKILLS = [
		{ value: 'WEAPONSMITHING', label: 'Weaponsmithing' },
		{ value: 'WOODWORKING', label: 'Woodworking' },
		{ value: 'ARMOURING', label: 'Armouring' },
		{ value: 'TAILORING', label: 'Tailoring' },
		{ value: 'JEWELING', label: 'Jeweling' },
		{ value: 'COOKING', label: 'Cooking' },
		{ value: 'ALCHEMISM', label: 'Alchemism' },
		{ value: 'SCRIBING', label: 'Scribing' }
	];

	const POS_MOD_LABELS: Record<string, string> = {
		left: 'Left Neighbor',
		right: 'Right Neighbor',
		above: 'Above',
		under: 'Below',
		touching: 'Adjacent',
		notTouching: 'Non-Adjacent'
	};

	function fmtVal(v: number) {
		return v > 0 ? `+${v}` : `${v}`;
	}

	const ALL_TYPES: { value: ItemType | ''; label: string }[] = [
		{ value: '', label: 'All Types' },
		{ value: 'helmet', label: 'Helmet' },
		{ value: 'chestplate', label: 'Chestplate' },
		{ value: 'leggings', label: 'Leggings' },
		{ value: 'boots', label: 'Boots' },
		{ value: 'spear', label: 'Spear' },
		{ value: 'bow', label: 'Bow' },
		{ value: 'wand', label: 'Wand' },
		{ value: 'dagger', label: 'Dagger' },
		{ value: 'relik', label: 'Relik' },
		{ value: 'ring', label: 'Ring' },
		{ value: 'bracelet', label: 'Bracelet' },
		{ value: 'necklace', label: 'Necklace' }
	];

	const ALL_RARITIES: { value: Rarity | ''; label: string }[] = [
		{ value: '', label: 'All Rarities' },
		{ value: 'mythic', label: 'Mythic' },
		{ value: 'fabled', label: 'Fabled' },
		{ value: 'legendary', label: 'Legendary' },
		{ value: 'rare', label: 'Rare' },
		{ value: 'unique', label: 'Unique' },
		{ value: 'set', label: 'Set' },
		{ value: 'normal', label: 'Normal' }
	];

	const RARITY_ORDER: Record<string, number> = {
		mythic: 0,
		fabled: 1,
		legendary: 2,
		rare: 3,
		unique: 4,
		set: 5,
		normal: 6,
		crafted: 7
	};

	const ALL_CLASSES: { value: ClassType | ''; label: string }[] = [
		{ value: '', label: 'All Classes' },
		{ value: 'warrior', label: 'Warrior' },
		{ value: 'archer', label: 'Archer' },
		{ value: 'mage', label: 'Mage' },
		{ value: 'assassin', label: 'Assassin' },
		{ value: 'shaman', label: 'Shaman' }
	];

	const POWDER_SLOT_OPTIONS = [
		{ value: '1', label: '1+' },
		{ value: '2', label: '2+' },
		{ value: '3', label: '3+' },
		{ value: '4', label: '4+' },
		{ value: '5', label: '5+' },
		{ value: '6', label: '6' }
	];

	type SortKey = 'level' | 'rarity' | 'name' | 'type' | 'health' | 'powderSlots' | 'stat';

	const PAGE_SIZE = 60;

	const STAT_FILTER_OPTIONS: { value: string; label: string }[] = [
		{ value: '', label: 'Any stat...' },
		{ value: 'spellDamage', label: 'Spell Damage %' },
		{ value: 'rawSpellDamage', label: 'Spell Damage Raw' },
		{ value: 'mainAttackDamage', label: 'Main Attack Dmg %' },
		{ value: 'rawMainAttackDamage', label: 'Main Attack Raw' },
		{ value: 'healthRegen', label: 'Health Regen %' },
		{ value: 'rawHealthRegen', label: 'Health Regen Raw' },
		{ value: 'manaRegen', label: 'Mana Regen' },
		{ value: 'manaSteal', label: 'Mana Steal' },
		{ value: 'lifeSteal', label: 'Life Steal' },
		{ value: 'rawLifeSteal', label: 'Life Steal Raw' },
		{ value: 'rawHealth', label: 'Bonus HP' },
		{ value: 'walkSpeed', label: 'Walk Speed' },
		{ value: 'rawStrength', label: 'Strength' },
		{ value: 'rawDexterity', label: 'Dexterity' },
		{ value: 'rawIntelligence', label: 'Intelligence' },
		{ value: 'rawDefence', label: 'Defense' },
		{ value: 'rawAgility', label: 'Agility' },
		{ value: 'earthDamage', label: 'Earth Damage %' },
		{ value: 'thunderDamage', label: 'Thunder Damage %' },
		{ value: 'waterDamage', label: 'Water Damage %' },
		{ value: 'fireDamage', label: 'Fire Damage %' },
		{ value: 'airDamage', label: 'Air Damage %' },
		{ value: 'earthDefence', label: 'Earth Defense' },
		{ value: 'thunderDefence', label: 'Thunder Defense' },
		{ value: 'waterDefence', label: 'Water Defense' },
		{ value: 'fireDefence', label: 'Fire Defense' },
		{ value: 'airDefence', label: 'Air Defense' },
		{ value: 'xpBonus', label: 'XP Bonus' },
		{ value: 'lootBonus', label: 'Loot Bonus' },
		{ value: 'thorns', label: 'Thorns' },
		{ value: 'reflection', label: 'Reflection' },
		{ value: 'poison', label: 'Poison' },
		{ value: 'exploding', label: 'Exploding' },
		{ value: 'stealing', label: 'Stealing' },
		{ value: 'sprint', label: 'Sprint' },
		{ value: 'knockback', label: 'Knockback' },
		{ value: 'jumpHeight', label: 'Jump Height' },
		{ value: 'healingBonus', label: 'Healing Efficiency' },
		{ value: 'criticalDamageBonus', label: 'Critical Damage' },
		{ value: 'weakenEnemy', label: 'Weaken Enemy' },
		{ value: 'slowEnemy', label: 'Slow Enemy' },
		{ value: 'lootQuality', label: 'Loot Quality' },
		{ value: 'sprintRegen', label: 'Sprint Regen' },
		{ value: 'spellCostPct1', label: '1st Spell Cost %' },
		{ value: 'spellCostRaw1', label: '1st Spell Cost Raw' },
		{ value: 'spellCostPct2', label: '2nd Spell Cost %' },
		{ value: 'spellCostRaw2', label: '2nd Spell Cost Raw' },
		{ value: 'spellCostPct3', label: '3rd Spell Cost %' },
		{ value: 'spellCostRaw3', label: '3rd Spell Cost Raw' },
		{ value: 'spellCostPct4', label: '4th Spell Cost %' },
		{ value: 'spellCostRaw4', label: '4th Spell Cost Raw' }
	];

	function getStatValue(item: Item, statName: string): number {
		if (!statName) return 0;
		const id = item.identifications.find((i) => i.name === statName);
		return id ? Math.max(id.min, id.max) : 0;
	}

	const isLoading = $derived(dataStore.isLoading && !dataStore.isLoaded);

	let viewMode = $state<ViewMode>('equipment');
	let query = $state('');
	let typeFilter = $state<ItemType | ''>('');
	let rarityFilter = $state<Rarity | ''>('');
	let classFilter = $state<ClassType | ''>('');
	let minLevel = $state('');
	let maxLevel = $state('');
	let equipStatFilters = $state<{ key: string; min: string }[]>([]);
	let powderSlotsMin = $state('');
	let tierFilter = $state('');
	let skillFilter = $state('');
	let sortKey = $state<SortKey>('level');
	let sortAsc = $state(false);
	let page = $state(0);
	let hoveredItem = $state<Item | null>(null);
	let hoveredIngredient = $state<CraftingIngredient | null>(null);
	let tooltipPos = $state({ x: 0, y: 0 });
	let statQuery = $state('');
	let statFocused = $state(false);
	let statInputEl: HTMLInputElement | undefined;
	let statDropdownEl: HTMLDivElement | undefined;

	let ingStatFilters = $state<{ key: string; min: string }[]>([]);
	let ingStatQuery = $state('');
	let ingStatFocused = $state(false);
	let ingStatInputEl: HTMLInputElement | undefined;
	let ingStatDropdownEl: HTMLDivElement | undefined;
	let ingStatDropdownPos = $state<{ top: number; left: number } | null>(null);
	let statDropdownPos = $state<{ top: number; left: number } | null>(null);

	const INGRED_STAT_OPTIONS = Object.entries(INGRED_STAT_LABELS).map(([value, label]) => ({
		value,
		label
	}));

	const equipStatKeys = $derived(new Set(equipStatFilters.map((f) => f.key)));

	const statSuggestions = $derived.by(() => {
		const available = STAT_FILTER_OPTIONS.filter(
			(s) => s.value !== '' && !equipStatKeys.has(s.value)
		);
		if (!statQuery) return available;
		const q = statQuery.toLowerCase();
		return available.filter((s) => s.label.toLowerCase().includes(q));
	});

	const ingStatKeySet = $derived(new Set(ingStatFilters.map((f) => f.key)));

	const ingStatSuggestions = $derived.by(() => {
		const available = INGRED_STAT_OPTIONS.filter((s) => !ingStatKeySet.has(s.value));
		if (!ingStatQuery) return available;
		const q = ingStatQuery.toLowerCase();
		return available.filter((s) => s.label.toLowerCase().includes(q));
	});

	function handleStatAdd(value: string) {
		if (!equipStatFilters.some((f) => f.key === value)) {
			equipStatFilters = [...equipStatFilters, { key: value, min: '' }];
		}
		statQuery = '';
		statFocused = false;
		page = 0;
	}

	function handleStatRemove(value: string) {
		equipStatFilters = equipStatFilters.filter((f) => f.key !== value);
		page = 0;
	}

	function handleStatMinChange(key: string, min: string) {
		equipStatFilters = equipStatFilters.map((f) => (f.key === key ? { ...f, min } : f));
		page = 0;
	}

	function handleIngStatAdd(value: string) {
		if (!ingStatFilters.some((f) => f.key === value)) {
			ingStatFilters = [...ingStatFilters, { key: value, min: '' }];
		}
		ingStatQuery = '';
		ingStatFocused = false;
		page = 0;
	}

	function handleIngStatRemove(value: string) {
		ingStatFilters = ingStatFilters.filter((f) => f.key !== value);
		page = 0;
	}

	function handleIngStatMinChange(key: string, min: string) {
		ingStatFilters = ingStatFilters.map((f) => (f.key === key ? { ...f, min } : f));
		page = 0;
	}

	function updateStatDropdownPos() {
		if (statInputEl) {
			const rect = statInputEl.getBoundingClientRect();
			statDropdownPos = { top: rect.bottom + 4, left: rect.left };
		}
	}

	function updateIngStatDropdownPos() {
		if (ingStatInputEl) {
			const rect = ingStatInputEl.getBoundingClientRect();
			ingStatDropdownPos = { top: rect.bottom + 4, left: rect.left };
		}
	}

	const filtered = $derived.by(() => {
		const q = query.toLowerCase().trim();
		const minLv = minLevel ? parseInt(minLevel) : 0;
		const maxLv = maxLevel ? parseInt(maxLevel) : 999;
		const minSlots = powderSlotsMin ? parseInt(powderSlotsMin) : 0;

		return dataStore.items
			.filter((item) => {
				if (item.rarity === 'crafted') return false;
				if (typeFilter && item.type !== typeFilter) return false;
				if (rarityFilter && item.rarity !== rarityFilter) return false;
				if (classFilter && item.classReq && item.classReq !== classFilter) return false;
				if (
					classFilter &&
					!item.classReq &&
					['spear', 'bow', 'wand', 'dagger', 'relik'].includes(item.type)
				)
					return false;
				if (item.level < minLv || item.level > maxLv) return false;
				if (q && !item.name.toLowerCase().includes(q)) return false;
				if (minSlots > 0 && item.powderSlots < minSlots) return false;
				for (const sf of equipStatFilters) {
					const val = getStatValue(item, sf.key);
					if (sf.min) {
						const threshold = parseInt(sf.min);
						if (!isNaN(threshold) && val <= threshold) return false;
					} else if (val === 0) return false;
				}
				return true;
			})
			.sort((a, b) => {
				let cmp = 0;
				switch (sortKey) {
					case 'level':
						cmp = a.level - b.level;
						break;
					case 'rarity':
						cmp = (RARITY_ORDER[a.rarity] ?? 9) - (RARITY_ORDER[b.rarity] ?? 9);
						break;
					case 'name':
						cmp = a.name.localeCompare(b.name);
						break;
					case 'type':
						cmp = a.type.localeCompare(b.type);
						break;
					case 'health':
						cmp = (a.health ?? 0) - (b.health ?? 0);
						break;
					case 'powderSlots':
						cmp = a.powderSlots - b.powderSlots;
						break;
					case 'stat':
						if (equipStatFilters.length > 0) {
							const lastKey = equipStatFilters[equipStatFilters.length - 1].key;
							cmp = getStatValue(a, lastKey) - getStatValue(b, lastKey);
						}
						break;
				}
				return sortAsc ? cmp : -cmp;
			});
	});

	const filteredIngredients = $derived.by(() => {
		const q = query.toLowerCase().trim();
		const minLv = minLevel ? parseInt(minLevel) : 0;
		const maxLv = maxLevel ? parseInt(maxLevel) : 999;
		const tierVal = tierFilter !== '' ? parseInt(tierFilter) : -1;

		return dataStore.ingredients
			.filter((ing) => {
				if (ing.level < minLv || ing.level > maxLv) return false;
				if (q && !ing.name.toLowerCase().includes(q) && !ing.displayName.toLowerCase().includes(q))
					return false;
				if (tierVal >= 0 && ing.tier !== tierVal) return false;
				if (skillFilter && !ing.skills.includes(skillFilter as CraftingSkill)) return false;
				if (
					ingStatFilters.length > 0 &&
					!ingStatFilters.every((sf) => {
						const stat = ing.ids[sf.key];
						if (!stat) return false;
						if (sf.min) {
							const threshold = parseInt(sf.min);
							if (!isNaN(threshold) && stat.maximum <= threshold) return false;
						}
						return true;
					})
				)
					return false;
				return true;
			})
			.sort((a, b) => {
				let cmp = 0;
				switch (sortKey) {
					case 'level':
						cmp = a.level - b.level;
						break;
					case 'name':
						cmp = a.name.localeCompare(b.name);
						break;
					case 'rarity':
						cmp = a.tier - b.tier;
						break;
					case 'stat':
						if (ingStatFilters.length > 0) {
							const lastKey = ingStatFilters[ingStatFilters.length - 1].key;
							const aVal = a.ids[lastKey]?.maximum ?? 0;
							const bVal = b.ids[lastKey]?.maximum ?? 0;
							cmp = aVal - bVal;
						}
						break;
					default:
						cmp = a.level - b.level;
						break;
				}
				return sortAsc ? cmp : -cmp;
			});
	});

	const activeList = $derived(viewMode === 'equipment' ? filtered : filteredIngredients);
	const totalPages = $derived(Math.ceil(activeList.length / PAGE_SIZE));
	const pagedItems = $derived(filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE));
	const pagedIngredients = $derived(
		filteredIngredients.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
	);

	function handleSort(key: SortKey) {
		if (sortKey === key) sortAsc = !sortAsc;
		else {
			sortKey = key;
			sortAsc = false;
		}
		page = 0;
	}

	function resetFilters() {
		query = '';
		typeFilter = '';
		rarityFilter = '';
		classFilter = '';
		minLevel = '';
		maxLevel = '';
		equipStatFilters = [];
		powderSlotsMin = '';
		tierFilter = '';
		skillFilter = '';
		ingStatFilters = [];
		ingStatQuery = '';
		statQuery = '';
		page = 0;
	}
</script>

{#snippet sortArrow(k: SortKey)}
	{#if sortKey !== k}
		<svg class="ml-1 inline-block opacity-30" width="8" height="12" viewBox="0 0 8 12" fill="none">
			<path d="M4 1L7 4.5H1L4 1Z" fill="currentColor" />
			<path d="M4 11L1 7.5H7L4 11Z" fill="currentColor" />
		</svg>
	{:else}
		<svg class="ml-1 inline-block text-accent" width="8" height="12" viewBox="0 0 8 12" fill="none">
			{#if sortAsc}
				<path d="M4 1L7 5H1L4 1Z" fill="currentColor" />
			{:else}
				<path d="M4 11L1 7H7L4 11Z" fill="currentColor" />
			{/if}
		</svg>
	{/if}
{/snippet}

{#if isLoading}
	<div class="mx-auto max-w-7xl px-4 py-8" aria-busy="true" aria-label="Loading item database">
		<div class="mb-6 flex items-end justify-between gap-4">
			<div>
				<Skeleton class="mb-2 h-7 w-40" />
				<Skeleton class="h-4 w-24" />
			</div>
			<Skeleton class="h-9 w-48 rounded-full" />
		</div>
		<Skeleton class="mb-6 h-24 w-full rounded-lg" />
		<div class="flex flex-col gap-2">
			{#each Array(8) as _, i (i)}
				<Skeleton class="h-10 w-full" />
			{/each}
		</div>
	</div>
{:else}
	<div class="mx-auto max-w-7xl px-4 py-8">
		<div in:fly={{ y: 20, duration: 450 }} class="mb-6 flex items-end justify-between gap-4">
			<div>
				<h1 class="mb-1 text-2xl font-bold text-text-primary">Item Database</h1>
				<p class="text-sm text-text-muted">
					{activeList.length.toLocaleString()}
					{viewMode === 'equipment' ? 'items' : 'ingredients'}
				</p>
			</div>
			<div class="flex gap-1 rounded-full border border-border bg-surface p-1">
				{#each [['equipment', 'Equipment'], ['ingredient', 'Ingredients']] as const as [key, label] (key)}
					<button
						onclick={() => {
							viewMode = key;
							page = 0;
						}}
						class="cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors {viewMode ===
						key
							? 'bg-accent/20 text-accent'
							: 'text-text-muted hover:text-text-primary'}"
					>
						{label}
					</button>
				{/each}
			</div>
		</div>

		<div
			in:fly={{ y: 16, duration: 400, delay: 100 }}
			class="panel-subtle mb-6 rounded-lg border border-white/[0.06] p-4"
		>
			<div class="flex flex-wrap items-end gap-3">
				<div class="min-w-[180px] flex-1">
					<label
						class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
						>Search</label
					>
					<input
						type="text"
						bind:value={query}
						oninput={() => (page = 0)}
						placeholder="Item name..."
						class="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
					/>
				</div>

				{#if viewMode === 'equipment'}
					<div>
						<label
							class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
							>Type</label
						>
						<DarkSelect
							value={typeFilter}
							onChange={(v) => {
								typeFilter = v as ItemType | '';
								page = 0;
							}}
							options={ALL_TYPES.filter((t) => t.value !== '')}
							placeholder="All Types"
						/>
					</div>

					<div>
						<label
							class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
							>Rarity</label
						>
						<DarkSelect
							value={rarityFilter}
							onChange={(v) => {
								rarityFilter = v as Rarity | '';
								page = 0;
							}}
							options={ALL_RARITIES.filter((r) => r.value !== '')}
							placeholder="All Rarities"
						/>
					</div>

					<div>
						<label
							class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
							>Class</label
						>
						<DarkSelect
							value={classFilter}
							onChange={(v) => {
								classFilter = v as ClassType | '';
								page = 0;
							}}
							options={ALL_CLASSES.filter((c) => c.value !== '')}
							placeholder="All Classes"
						/>
					</div>
				{/if}

				{#if viewMode === 'ingredient'}
					<div>
						<label
							class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
							>Tier</label
						>
						<DarkSelect
							value={tierFilter}
							onChange={(v) => {
								tierFilter = v;
								page = 0;
							}}
							options={ALL_TIERS}
							placeholder="All Tiers"
						/>
					</div>

					<div>
						<label
							class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
							>Skill</label
						>
						<DarkSelect
							value={skillFilter}
							onChange={(v) => {
								skillFilter = v;
								page = 0;
							}}
							options={ALL_SKILLS}
							placeholder="All Skills"
						/>
					</div>

					<div class="relative">
						<label
							class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
						>
							Identifications
						</label>
						<input
							bind:this={ingStatInputEl}
							type="text"
							bind:value={ingStatQuery}
							oninput={() => {
								ingStatFocused = true;
								updateIngStatDropdownPos();
							}}
							onfocus={() => {
								ingStatFocused = true;
								updateIngStatDropdownPos();
							}}
							placeholder={ingStatFilters.length ? 'Add more...' : 'Search stats...'}
							class="w-44 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
						/>
					</div>
				{/if}

				<div>
					<label
						class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
						>Level</label
					>
					<div class="flex items-center gap-1">
						<input
							type="number"
							bind:value={minLevel}
							oninput={() => (page = 0)}
							placeholder="0"
							min={0}
							max={106}
							class="w-14 rounded-lg border border-border bg-surface px-2 py-1.5 text-center text-sm text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
						/>
						<span class="text-xs text-text-muted">–</span>
						<input
							type="number"
							bind:value={maxLevel}
							oninput={() => (page = 0)}
							placeholder="106"
							min={0}
							max={106}
							class="w-14 rounded-lg border border-border bg-surface px-2 py-1.5 text-center text-sm text-text-primary outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
						/>
					</div>
				</div>

				<button
					onclick={resetFilters}
					class="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs text-text-muted transition-colors hover:border-white/25 hover:text-text-primary"
				>
					Reset
				</button>
			</div>

			{#if viewMode === 'ingredient' && ingStatFilters.length > 0}
				<div class="mt-3 flex flex-wrap gap-2 border-t border-white/[0.06] pt-3">
					<span class="mr-1 self-center text-[10px] tracking-wider text-text-dim uppercase"
						>Has:</span
					>
					{#each ingStatFilters as sf (sf.key)}
						<span
							class="inline-flex items-center gap-1.5 rounded-md border border-accent/20 bg-accent/15 py-0.5 pr-1 pl-2 text-[11px] text-accent"
						>
							{INGRED_STAT_LABELS[sf.key] || sf.key}
							<span class="text-text-muted">&gt;</span>
							<input
								type="number"
								value={sf.min}
								oninput={(e) =>
									handleIngStatMinChange(sf.key, (e.target as HTMLInputElement).value)}
								placeholder="any"
								class="w-12 border-b border-accent/30 bg-transparent text-center text-[11px] text-accent outline-none focus:border-accent focus:shadow-[var(--shadow-focus)]"
							/>
							<button
								type="button"
								onclick={() => handleIngStatRemove(sf.key)}
								class="ml-0.5 cursor-pointer hover:text-white"
							>
								<svg
									width="10"
									height="10"
									viewBox="0 0 18 18"
									fill="none"
									stroke="currentColor"
									stroke-width="2.5"
									stroke-linecap="round"
									><line x1="5" y1="5" x2="13" y2="13" /><line x1="13" y1="5" x2="5" y2="13" /></svg
								>
							</button>
						</span>
					{/each}
				</div>
			{/if}

			{#if viewMode === 'equipment'}
				<div class="mt-3 flex flex-wrap items-end gap-3 border-t border-white/[0.06] pt-3">
					<div class="relative">
						<label
							class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
						>
							Identifications
						</label>
						<input
							bind:this={statInputEl}
							type="text"
							bind:value={statQuery}
							oninput={() => {
								statFocused = true;
								updateStatDropdownPos();
							}}
							onfocus={() => {
								statFocused = true;
								updateStatDropdownPos();
							}}
							placeholder={equipStatFilters.length ? 'Add more...' : 'Search stats...'}
							class="w-44 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text-primary placeholder-text-muted transition-colors outline-none focus:border-accent/50 focus:shadow-[var(--shadow-focus)]"
						/>
					</div>

					<div>
						<label
							class="mb-1 block text-[11px] font-medium tracking-wider text-text-secondary uppercase"
						>
							Min Powder Slots
						</label>
						<DarkSelect
							value={powderSlotsMin}
							onChange={(v) => {
								powderSlotsMin = v;
								page = 0;
							}}
							options={POWDER_SLOT_OPTIONS}
							placeholder="Any"
						/>
					</div>

					<button
						onclick={() => handleSort('powderSlots')}
						class="cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors {sortKey ===
						'powderSlots'
							? 'border-accent/30 bg-accent/20 text-accent'
							: 'border-border text-text-muted hover:border-white/25 hover:text-text-primary'}"
					>
						<span class="inline-flex items-center gap-1">
							Sort by Slots{#if sortKey === 'powderSlots'}{@render sortArrow('powderSlots')}{/if}
						</span>
					</button>

					<button
						onclick={() => handleSort('health')}
						class="cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors {sortKey ===
						'health'
							? 'border-accent/30 bg-accent/20 text-accent'
							: 'border-border text-text-muted hover:border-white/25 hover:text-text-primary'}"
					>
						<span class="inline-flex items-center gap-1">
							Sort by HP{#if sortKey === 'health'}{@render sortArrow('health')}{/if}
						</span>
					</button>
				</div>
			{/if}

			{#if viewMode === 'equipment' && equipStatFilters.length > 0}
				<div class="mt-3 flex flex-wrap gap-2 border-t border-white/[0.06] pt-3">
					<span class="mr-1 self-center text-[10px] tracking-wider text-text-dim uppercase"
						>Has:</span
					>
					{#each equipStatFilters as sf (sf.key)}
						<span
							class="inline-flex items-center gap-1.5 rounded-md border border-accent/20 bg-accent/15 py-0.5 pr-1 pl-2 text-[11px] text-accent"
						>
							{STAT_FILTER_OPTIONS.find((s) => s.value === sf.key)?.label || sf.key}
							<span class="text-text-muted">&gt;</span>
							<input
								type="number"
								value={sf.min}
								oninput={(e) => handleStatMinChange(sf.key, (e.target as HTMLInputElement).value)}
								placeholder="any"
								class="w-12 border-b border-accent/30 bg-transparent text-center text-[11px] text-accent outline-none focus:border-accent focus:shadow-[var(--shadow-focus)]"
							/>
							<button
								type="button"
								onclick={() => handleStatRemove(sf.key)}
								class="ml-0.5 cursor-pointer hover:text-white"
							>
								<svg
									width="10"
									height="10"
									viewBox="0 0 18 18"
									fill="none"
									stroke="currentColor"
									stroke-width="2.5"
									stroke-linecap="round"
									><line x1="5" y1="5" x2="13" y2="13" /><line x1="13" y1="5" x2="5" y2="13" /></svg
								>
							</button>
						</span>
					{/each}
				</div>
			{/if}
		</div>

		<div
			in:fly={{ y: 0, duration: 400, delay: 200 }}
			class="panel-subtle relative overflow-hidden rounded-lg border border-white/[0.06]"
			style="z-index: 0;"
		>
			<div class="overflow-x-auto">
				{#if viewMode === 'equipment'}
					<table class="w-full table-fixed text-sm">
						<colgroup>
							<col style="width: 40%;" />
							<col style="width: 15%;" />
							<col style="width: 10%;" />
							<col style="width: 20%;" />
							<col class="hidden md:table-column" style="width: 15%;" />
						</colgroup>
						<thead>
							<tr class="border-b border-white/[0.06] bg-white/[0.02]">
								<th
									class="cursor-pointer px-4 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase select-none hover:text-text-primary"
									onclick={() => handleSort('name')}
								>
									<span class="inline-flex items-center gap-1"
										>Name {@render sortArrow('name')}</span
									>
								</th>
								<th
									class="cursor-pointer px-3 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase select-none hover:text-text-primary"
									onclick={() => handleSort('type')}
								>
									<span class="inline-flex items-center gap-1"
										>Type {@render sortArrow('type')}</span
									>
								</th>
								<th
									class="cursor-pointer px-3 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase select-none hover:text-text-primary"
									onclick={() => handleSort('level')}
								>
									<span class="inline-flex items-center gap-1"
										>Lv. {@render sortArrow('level')}</span
									>
								</th>
								<th
									class="cursor-pointer px-3 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase select-none hover:text-text-primary"
									onclick={() => handleSort('rarity')}
								>
									<span class="inline-flex items-center gap-1"
										>Rarity {@render sortArrow('rarity')}</span
									>
								</th>
								<th
									class="hidden cursor-pointer px-3 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase select-none hover:text-text-primary md:table-cell"
									onclick={() => handleSort('powderSlots')}
								>
									<span class="inline-flex items-center gap-1">
										Slots {@render sortArrow('powderSlots')}
									</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{#each pagedItems as item (`${item.id}-${item.name}`)}
								<tr
									class="relative cursor-default border-b border-white/[0.03] transition-colors hover:bg-white/[0.03]"
									onmouseenter={(e) => {
										hoveredItem = item;
										tooltipPos = { x: e.clientX + 16, y: e.clientY - 10 };
									}}
									onmousemove={(e) => (tooltipPos = { x: e.clientX + 16, y: e.clientY - 10 })}
									onmouseleave={() => (hoveredItem = null)}
								>
									<td class="px-4 py-2">
										<div class="flex min-w-0 items-center gap-2">
											<ItemIcon {item} class="h-4 w-4 shrink-0 rounded-sm" alt="" />
											<span
												class="truncate font-medium"
												style="color: {RARITY_TEXT_COLORS[item.rarity] ||
													'var(--color-text-primary)'};"
											>
												{item.name}
											</span>
											{#if item.classReq}
												<span class="shrink-0 text-[10px] text-text-muted capitalize"
													>{item.classReq}</span
												>
											{/if}
										</div>
									</td>
									<td class="px-3 py-2">
										<span class="text-xs text-text-secondary capitalize">{item.type}</span>
									</td>
									<td class="px-3 py-2">
										<span class="text-xs text-text-primary">{item.level}</span>
									</td>
									<td class="px-3 py-2">
										<span
											class="rounded px-1.5 py-0.5 text-[11px] capitalize"
											style="color: {RARITY_TEXT_COLORS[item.rarity] ||
												'var(--color-text-primary)'}; background: {RARITY_COLORS[item.rarity]
												? `${RARITY_COLORS[item.rarity]}18`
												: 'transparent'};"
										>
											{item.rarity}
										</span>
									</td>
									<td class="hidden px-3 py-2 md:table-cell">
										<span class="text-xs text-text-muted">
											{item.powderSlots > 0 ? `[${item.powderSlots}]` : '—'}
										</span>
									</td>
								</tr>
							{/each}
							{#if pagedItems.length === 0}
								<tr>
									<td colspan="5" class="px-4 py-12 text-center">
										<div class="mb-3 flex justify-center">
											<LibIcon name="emptyFolder" size={40} />
										</div>
										<p class="mb-4 text-sm text-text-muted">No items match your filters.</p>
										<button
											type="button"
											onclick={resetFilters}
											class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/15 px-3.5 py-2 text-xs font-medium text-accent transition-colors outline-none hover:bg-accent/25 focus-visible:ring-2 focus-visible:ring-accent/60"
										>
											Reset filters
										</button>
									</td>
								</tr>
							{/if}
						</tbody>
					</table>
				{:else}
					<table class="w-full table-fixed text-sm">
						<colgroup>
							<col style="width: 30%;" />
							<col style="width: 8%;" />
							<col style="width: 10%;" />
							<col style="width: 18%;" />
							<col class="hidden lg:table-column" style="width: 34%;" />
						</colgroup>
						<thead>
							<tr class="border-b border-white/[0.06] bg-white/[0.02]">
								<th
									class="cursor-pointer px-4 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase select-none hover:text-text-primary"
									onclick={() => handleSort('name')}
								>
									<span class="inline-flex items-center gap-1"
										>Name {@render sortArrow('name')}</span
									>
								</th>
								<th
									class="cursor-pointer px-3 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase select-none hover:text-text-primary"
									onclick={() => handleSort('level')}
								>
									<span class="inline-flex items-center gap-1"
										>Lv. {@render sortArrow('level')}</span
									>
								</th>
								<th
									class="cursor-pointer px-3 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase select-none hover:text-text-primary"
									onclick={() => handleSort('rarity')}
								>
									<span class="inline-flex items-center gap-1"
										>Tier {@render sortArrow('rarity')}</span
									>
								</th>
								<th
									class="px-3 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase"
								>
									Skills
								</th>
								<th
									class="hidden px-3 py-2.5 text-left text-[11px] tracking-wider text-text-muted uppercase lg:table-cell"
								>
									Identifications
								</th>
							</tr>
						</thead>
						<tbody>
							{#each pagedIngredients as ing (ing.id)}
								<tr
									class="cursor-default border-b border-white/[0.03] transition-colors hover:bg-white/[0.03]"
									onmouseenter={(e) => {
										hoveredIngredient = ing;
										tooltipPos = { x: e.clientX + 16, y: e.clientY - 10 };
									}}
									onmousemove={(e) => (tooltipPos = { x: e.clientX + 16, y: e.clientY - 10 })}
									onmouseleave={() => (hoveredIngredient = null)}
								>
									<td class="px-4 py-2">
										<span
											class="block truncate font-medium"
											style="color: {TIER_COLORS[ing.tier]};"
										>
											{ing.displayName || ing.name}
										</span>
									</td>
									<td class="px-3 py-2">
										<span class="text-xs text-text-primary">{ing.level}</span>
									</td>
									<td class="px-3 py-2">
										<span
											class="rounded px-1.5 py-0.5 text-[11px] font-medium"
											style="color: {TIER_COLORS[ing.tier]}; background: {TIER_COLORS[ing.tier]}18;"
										>
											T{TIER_LABELS[ing.tier]}
										</span>
									</td>
									<td class="px-3 py-2">
										<span class="text-xs text-text-muted">
											{ing.skills.map((s) => SKILL_LABELS[s] || s).join(', ')}
										</span>
									</td>
									<td class="hidden px-3 py-2 lg:table-cell">
										<div class="flex flex-wrap gap-1">
											{#each Object.entries(ing.ids)
												.filter(([, v]) => v.maximum !== 0)
												.slice(0, 3) as [k, v] (k)}
												{@const label =
													INGRED_STAT_LABELS[k] || k.replace(/([A-Z])/g, ' $1').trim()}
												{@const pos = v.maximum > 0}
												{@const val =
													v.minimum === v.maximum
														? fmtVal(v.maximum)
														: `${fmtVal(v.minimum)}/${fmtVal(v.maximum)}`}
												<span
													class="rounded-md px-1.5 py-0.5 text-[10px] whitespace-nowrap"
													style="color: {pos
														? 'var(--color-success)'
														: 'var(--color-error)'}; background: {pos
														? 'color-mix(in srgb, var(--color-success) 8%, transparent)'
														: 'color-mix(in srgb, var(--color-error) 8%, transparent)'};"
												>
													{val}
													{label}
												</span>
											{/each}
										</div>
									</td>
								</tr>
							{/each}
							{#if pagedIngredients.length === 0}
								<tr>
									<td colspan="5" class="px-4 py-12 text-center">
										<div class="mb-3 flex justify-center">
											<LibIcon name="emptyFolder" size={40} />
										</div>
										<p class="mb-4 text-sm text-text-muted">No ingredients match your filters.</p>
										<button
											type="button"
											onclick={resetFilters}
											class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/15 px-3.5 py-2 text-xs font-medium text-accent transition-colors outline-none hover:bg-accent/25 focus-visible:ring-2 focus-visible:ring-accent/60"
										>
											Reset filters
										</button>
									</td>
								</tr>
							{/if}
						</tbody>
					</table>
				{/if}
			</div>
		</div>

		{#if totalPages > 1}
			<div class="mt-4 flex items-center justify-between">
				<span class="text-xs text-text-dim tabular-nums">
					{page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, activeList.length)} of {activeList.length}
				</span>
				<div class="flex items-center gap-1.5">
					<button
						onclick={() => (page = 0)}
						disabled={page === 0}
						class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white/[0.04] text-text-muted transition-colors hover:bg-white/[0.08] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-25"
					>
						<svg width="12" height="12" viewBox="0 0 12 12" fill="none"
							><path
								d="M7 2L3 6l4 4"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								stroke-linejoin="round"
							/><path
								d="M11 2L7 6l4 4"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								stroke-linejoin="round"
							/></svg
						>
					</button>
					<button
						onclick={() => (page = page - 1)}
						disabled={page === 0}
						class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white/[0.04] text-text-muted transition-colors hover:bg-white/[0.08] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-25"
					>
						<svg width="12" height="12" viewBox="0 0 12 12" fill="none"
							><path
								d="M8 2L4 6l4 4"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								stroke-linejoin="round"
							/></svg
						>
					</button>
					{#each Array.from({ length: Math.min(7, totalPages) }, (_, i) => Math.max(0, Math.min(totalPages - 7, page - 3)) + i) as p (p)}
						<button
							onclick={() => (page = p)}
							class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-xs font-medium tabular-nums transition-colors {p ===
							page
								? 'bg-accent/20 text-accent'
								: 'bg-white/[0.04] text-text-muted hover:bg-white/[0.08] hover:text-text-primary'}"
						>
							{p + 1}
						</button>
					{/each}
					<button
						onclick={() => (page = page + 1)}
						disabled={page >= totalPages - 1}
						class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white/[0.04] text-text-muted transition-colors hover:bg-white/[0.08] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-25"
					>
						<svg width="12" height="12" viewBox="0 0 12 12" fill="none"
							><path
								d="M4 2l4 4-4 4"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								stroke-linejoin="round"
							/></svg
						>
					</button>
					<button
						onclick={() => (page = totalPages - 1)}
						disabled={page >= totalPages - 1}
						class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white/[0.04] text-text-muted transition-colors hover:bg-white/[0.08] hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-25"
					>
						<svg width="12" height="12" viewBox="0 0 12 12" fill="none"
							><path
								d="M1 2l4 4-4 4"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								stroke-linejoin="round"
							/><path
								d="M5 2l4 4-4 4"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linecap="round"
								stroke-linejoin="round"
							/></svg
						>
					</button>
				</div>
			</div>
		{/if}

		{#if hoveredItem}
			{@const item = hoveredItem}
			<div
				use:portal
				style="position: fixed; left: {tooltipPos.x}px; top: {tooltipPos.y}px; z-index: var(--z-tooltip); pointer-events: none; max-width: 320px;"
			>
				<ItemTooltip {item} />
			</div>
		{/if}
		{#if hoveredIngredient}
			{@const ingredient = hoveredIngredient}
			{@const color = TIER_COLORS[ingredient.tier]}
			{@const statsEntries = Object.entries(ingredient.ids)}
			{@const posMods = Object.entries(ingredient.posMods).filter(([, v]) => v !== 0)}
			{@const itemMods = [
				ingredient.itemIDs.dura !== 0 && ['Durability', ingredient.itemIDs.dura],
				ingredient.itemIDs.strReq !== 0 && ['Str Req', ingredient.itemIDs.strReq],
				ingredient.itemIDs.dexReq !== 0 && ['Dex Req', ingredient.itemIDs.dexReq],
				ingredient.itemIDs.intReq !== 0 && ['Int Req', ingredient.itemIDs.intReq],
				ingredient.itemIDs.defReq !== 0 && ['Def Req', ingredient.itemIDs.defReq],
				ingredient.itemIDs.agiReq !== 0 && ['Agi Req', ingredient.itemIDs.agiReq],
				ingredient.consumableIDs.dura !== 0 && ['Durability', ingredient.consumableIDs.dura],
				ingredient.consumableIDs.charges !== 0 && ['Charges', ingredient.consumableIDs.charges]
			].filter(Boolean) as [string, number][]}
			<div
				use:portal
				style="position: fixed; left: {tooltipPos.x}px; top: {tooltipPos.y}px; z-index: var(--z-tooltip); pointer-events: none; max-width: 320px;"
			>
				<div
					class="w-64 rounded-lg p-3 font-mono text-xs leading-relaxed"
					style="background: var(--tooltip-bg); border: 1px solid {color}44; box-shadow: 0 0 20px {color}22;"
				>
					<div class="mb-0.5 font-bold" style="color: {color};">
						[{TIER_LABELS[ingredient.tier]}] {ingredient.displayName}
					</div>
					<div class="mb-2 text-text-muted">
						{TIER_NAMES[ingredient.tier]} &middot; Lv. {ingredient.level}
					</div>
					<div class="mb-2 text-[10px] text-text-muted">{ingredient.skills.join(', ')}</div>

					{#if statsEntries.length > 0}
						<div class="mb-2 space-y-0.5">
							{#each statsEntries as [key, range] (key)}
								{@const label = INGRED_STAT_LABELS[key] || key}
								{@const val =
									range.minimum === range.maximum
										? fmtVal(range.minimum)
										: `${fmtVal(range.minimum)} to ${fmtVal(range.maximum)}`}
								<div class="flex justify-between gap-6">
									<span class="text-text-muted">{label}</span>
									<span class="text-text-primary">{val}</span>
								</div>
							{/each}
						</div>
					{/if}

					{#if itemMods.length > 0}
						<div class="mb-2 space-y-0.5">
							{#each itemMods as [label, val] (label)}
								<div class="flex justify-between gap-6">
									<span class="text-text-muted">{label}</span>
									<span style="color: {val >= 0 ? 'var(--color-success)' : 'var(--color-error)'};"
										>{fmtVal(val)}</span
									>
								</div>
							{/each}
						</div>
					{/if}

					{#if posMods.length > 0}
						<div class="space-y-0.5">
							<div class="mb-1 text-[10px] tracking-wide text-text-dim uppercase">Position</div>
							{#each posMods as [key, val] (key)}
								<div class="flex justify-between gap-6">
									<span class="text-text-muted">{POS_MOD_LABELS[key] ?? key}</span>
									<span style="color: {val >= 0 ? 'var(--color-success)' : 'var(--color-error)'};"
										>{fmtVal(val)}%</span
									>
								</div>
							{/each}
						</div>
					{/if}
				</div>
			</div>
		{/if}

		{#if statFocused && statSuggestions.length > 0 && statDropdownPos}
			<div
				use:portal
				bind:this={statDropdownEl}
				use:clickOutside={() => (statFocused = false)}
				style="position: fixed; top: {statDropdownPos.top}px; left: {statDropdownPos.left}px; z-index: var(--z-dropdown); width: 224px;"
				class="max-h-52 overflow-y-auto rounded-lg border border-border bg-bg-deep shadow-xl"
			>
				{#each statSuggestions as s (s.value)}
					<button
						type="button"
						onmousedown={() => handleStatAdd(s.value)}
						class="w-full cursor-pointer px-3 py-1.5 text-left text-xs text-text-secondary transition-colors hover:bg-white/[0.06]"
					>
						{s.label}
					</button>
				{/each}
			</div>
		{/if}
		{#if ingStatFocused && ingStatSuggestions.length > 0 && ingStatDropdownPos}
			<div
				use:portal
				bind:this={ingStatDropdownEl}
				use:clickOutside={() => (ingStatFocused = false)}
				style="position: fixed; top: {ingStatDropdownPos.top}px; left: {ingStatDropdownPos.left}px; z-index: var(--z-dropdown); width: 224px;"
				class="max-h-52 overflow-y-auto rounded-lg border border-border bg-bg-deep shadow-xl"
			>
				{#each ingStatSuggestions as s (s.value)}
					<button
						type="button"
						onmousedown={() => handleIngStatAdd(s.value)}
						class="w-full cursor-pointer px-3 py-1.5 text-left text-xs text-text-secondary transition-colors hover:bg-white/[0.06]"
					>
						{s.label}
					</button>
				{/each}
			</div>
		{/if}
	</div>
{/if}
